using System.Security.Cryptography;
using System.Text;
using Gearvn.Core.Constants;
using Gearvn.Core.DTOs.Auth;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Core.Validation;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace Gearvn.Infrastructure.Services.Auth;

public class AuthService : IAuthService
{
    private const string PurposePasswordReset = "PASSWORD_RESET";
    private const string PurposeEmailVerification = "EMAIL_VERIFICATION";
    private readonly AppDbContext _db;
    private readonly IJwtTokenService _jwtTokenService;
    private readonly IGoogleTokenValidator _googleTokenValidator;
    private readonly IEmailSender _emailSender;
    private readonly IConfiguration _configuration;

    public AuthService(
        AppDbContext db,
        IJwtTokenService jwtTokenService,
        IGoogleTokenValidator googleTokenValidator,
        IEmailSender emailSender,
        IConfiguration configuration)
    {
        _db = db;
        _jwtTokenService = jwtTokenService;
        _googleTokenValidator = googleTokenValidator;
        _emailSender = emailSender;
        _configuration = configuration;
    }

    public async Task<AuthOperationResult<AuthResponse>> RegisterAsync(
        RegisterRequest request,
        ClientSessionContext? ctx = null,
        CancellationToken ct = default)
    {
        var normalizedEmail = NormalizeEmail(request.Email);
        var fullName = request.FullName.Trim();

        if (string.IsNullOrWhiteSpace(normalizedEmail) || string.IsNullOrWhiteSpace(fullName))
        {
            return AuthOperationResult<AuthResponse>.Failure(400, "Thông tin đăng ký không hợp lệ.", "INVALID_INPUT");
        }

        if (!IsStrongPassword(request.Password))
        {
            return AuthOperationResult<AuthResponse>.Failure(
                400,
                "Mật khẩu phải có tối thiểu 8 ký tự, bao gồm ít nhất 1 chữ cái và 1 chữ số.",
                "WEAK_PASSWORD");
        }

        var exists = await _db.Users.AnyAsync(u => u.Email == normalizedEmail, ct);
        if (exists)
        {
            return AuthOperationResult<AuthResponse>.Failure(409, "Email này đã được đăng ký.", "EMAIL_ALREADY_EXISTS");
        }

        var now = DateTime.UtcNow;
        var user = new User
        {
            Id = Guid.CreateVersion7(),
            Email = normalizedEmail,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password),
            FullName = fullName,
            Phone = string.IsNullOrWhiteSpace(request.Phone) ? null : request.Phone.Trim(),
            Role = RoleNames.Customer,
            EmailVerified = false,
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.Users.Add(user);
        var authResp = CreateSessionAndBuildResponse(user, [], ctx, now);
        await _db.SaveChangesAsync(ct);

        await SendVerificationTokenAsync(user, ct);
        return AuthOperationResult<AuthResponse>.Success(201, authResp);
    }

    public async Task<AuthOperationResult<AuthResponse>> LoginAsync(
        LoginRequest request,
        ClientSessionContext? ctx = null,
        CancellationToken ct = default)
    {
        var normalizedEmail = NormalizeEmail(request.Email);
        var user = await _db.Users
            .Include(u => u.Addresses)
            .SingleOrDefaultAsync(u => u.Email == normalizedEmail, ct);

        if (user is null ||
            string.IsNullOrWhiteSpace(user.PasswordHash) ||
            !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
        {
            return AuthOperationResult<AuthResponse>.Failure(401, "Email hoặc mật khẩu không chính xác.", "INVALID_CREDENTIALS");
        }

        if (user.IsLocked)
        {
            return AuthOperationResult<AuthResponse>.Failure(403, "Tài khoản của bạn đang tạm khóa. Vui lòng liên hệ hỗ trợ.", "ACCOUNT_LOCKED");
        }

        if (user.MfaEnabled && !string.IsNullOrWhiteSpace(user.MfaSecretKey))
        {
            var totpOk = TotpHelper.VerifyCode(user.MfaSecretKey, request.TotpCode);
            var recoveryOk = false;
            if (!totpOk && !string.IsNullOrWhiteSpace(request.RecoveryCode) && !string.IsNullOrWhiteSpace(user.MfaRecoveryCodesJson))
            {
                var hashes = System.Text.Json.JsonSerializer.Deserialize<List<string>>(user.MfaRecoveryCodesJson) ?? [];
                var candidateHash = HashToken(request.RecoveryCode.Trim().ToUpperInvariant());
                if (hashes.Remove(candidateHash))
                {
                    user.MfaRecoveryCodesJson = System.Text.Json.JsonSerializer.Serialize(hashes);
                    recoveryOk = true;
                }
            }

            if (!totpOk && !recoveryOk)
            {
                return AuthOperationResult<AuthResponse>.Failure(
                    403,
                    "Tài khoản quản trị đã bật MFA. Vui lòng nhập mã xác thực 6 số hoặc mã khôi phục hợp lệ.",
                    "MFA_REQUIRED");
            }
        }

        var authResp = CreateSessionAndBuildResponse(user, user.Addresses, ctx, DateTime.UtcNow);
        await _db.SaveChangesAsync(ct);
        return AuthOperationResult<AuthResponse>.Success(200, authResp);
    }

    public async Task<AuthOperationResult<AuthResponse>> GoogleLoginAsync(
        GoogleLoginRequest request,
        ClientSessionContext? ctx = null,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.IdToken))
        {
            return AuthOperationResult<AuthResponse>.Failure(401, "Google idToken không hợp lệ.", "GOOGLE_TOKEN_INVALID");
        }

        GoogleUserPayload payload;
        try
        {
            payload = await _googleTokenValidator.ValidateAsync(request.IdToken, ct);
        }
        catch (Exception)
        {
            return AuthOperationResult<AuthResponse>.Failure(401, "Xác thực Google thất bại hoặc token đã hết hạn.", "GOOGLE_TOKEN_INVALID");
        }

        if (!payload.EmailVerified ||
            string.IsNullOrWhiteSpace(payload.Subject) ||
            string.IsNullOrWhiteSpace(payload.Email))
        {
            return AuthOperationResult<AuthResponse>.Failure(401, "Tài khoản Google chưa xác minh email.", "GOOGLE_EMAIL_UNVERIFIED");
        }

        var normalizedEmail = NormalizeEmail(payload.Email);
        var now = DateTime.UtcNow;

        var user = await _db.Users
            .Include(u => u.Addresses)
            .SingleOrDefaultAsync(u => u.GoogleSub == payload.Subject, ct);

        if (user is null)
        {
            user = await _db.Users
                .Include(u => u.Addresses)
                .SingleOrDefaultAsync(u => u.Email == normalizedEmail, ct);
        }

        if (user is not null)
        {
            if (user.IsLocked)
            {
                return AuthOperationResult<AuthResponse>.Failure(403, "Tài khoản của bạn đang tạm khóa. Vui lòng liên hệ hỗ trợ.", "ACCOUNT_LOCKED");
            }

            if (string.IsNullOrWhiteSpace(user.GoogleSub))
            {
                user.GoogleSub = payload.Subject;
            }
            if (!user.EmailVerified)
            {
                user.EmailVerified = true;
                user.EmailVerifiedAt = now;
            }
            if (!string.IsNullOrWhiteSpace(payload.AvatarUrl))
            {
                user.AvatarUrl = payload.AvatarUrl;
            }
            if (string.IsNullOrWhiteSpace(user.FullName) && !string.IsNullOrWhiteSpace(payload.FullName))
            {
                user.FullName = payload.FullName.Trim();
            }
            user.UpdatedAt = now;

            var resp = CreateSessionAndBuildResponse(user, user.Addresses, ctx, now);
            await _db.SaveChangesAsync(ct);
            return AuthOperationResult<AuthResponse>.Success(200, resp);
        }

        user = new User
        {
            Id = Guid.CreateVersion7(),
            Email = normalizedEmail,
            PasswordHash = null,
            GoogleSub = payload.Subject,
            FullName = string.IsNullOrWhiteSpace(payload.FullName) ? normalizedEmail : payload.FullName.Trim(),
            AvatarUrl = payload.AvatarUrl,
            Role = RoleNames.Customer,
            EmailVerified = true,
            EmailVerifiedAt = now,
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.Users.Add(user);
        var createdResp = CreateSessionAndBuildResponse(user, [], ctx, now);
        await _db.SaveChangesAsync(ct);
        return AuthOperationResult<AuthResponse>.Success(200, createdResp);
    }

    public async Task<AuthOperationResult<AuthResponse>> RefreshTokenAsync(
        string refreshToken,
        ClientSessionContext? ctx = null,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(refreshToken))
        {
            return AuthOperationResult<AuthResponse>.Failure(401, "Thiếu refresh token.", "INVALID_REFRESH_TOKEN");
        }

        var now = DateTime.UtcNow;
        var hash = HashToken(refreshToken.Trim());

        var session = await _db.UserSessions
            .Include(s => s.User)
                .ThenInclude(u => u.Addresses)
            .FirstOrDefaultAsync(s => s.RefreshTokenHash == hash, ct);

        if (session is null)
        {
            // Reuse detection: if an already-rotated token is presented, revoke the entire session
            var reusedSession = await _db.UserSessions
                .FirstOrDefaultAsync(s => s.PreviousTokenHash == hash, ct);
            if (reusedSession is not null && reusedSession.RevokedAt is null)
            {
                reusedSession.RevokedAt = now;
                reusedSession.RevokedReason = "TOKEN_REUSE_DETECTED";
                await _db.SaveChangesAsync(ct);
                return AuthOperationResult<AuthResponse>.Failure(401, "Phát hiện dùng lại phiên đăng nhập cũ. Vui lòng đăng nhập lại.", "TOKEN_REUSE_DETECTED");
            }

            return AuthOperationResult<AuthResponse>.Failure(401, "Refresh token không hợp lệ.", "INVALID_REFRESH_TOKEN");
        }

        if (session.RevokedAt.HasValue || session.ExpiresAt <= now)
        {
            return AuthOperationResult<AuthResponse>.Failure(401, "Phiên đăng nhập đã hết hạn hoặc bị thu hồi.", "SESSION_EXPIRED");
        }

        if (session.User.IsLocked)
        {
            return AuthOperationResult<AuthResponse>.Failure(403, "Tài khoản đang tạm khóa.", "ACCOUNT_LOCKED");
        }

        // Rotate refresh token
        var nextRefreshRaw = GenerateSecureToken();
        var nextRefreshExpiry = now.AddDays(GetRefreshTokenExpiryDays());

        session.PreviousTokenHash = session.RefreshTokenHash;
        session.RefreshTokenHash = HashToken(nextRefreshRaw);
        session.LastActiveAt = now;
        session.ExpiresAt = nextRefreshExpiry;
        if (!string.IsNullOrWhiteSpace(ctx?.DeviceName)) session.DeviceName = ctx.DeviceName;
        if (!string.IsNullOrWhiteSpace(ctx?.Browser)) session.Browser = ctx.Browser;
        if (!string.IsNullOrWhiteSpace(ctx?.IpAddress)) session.IpAddress = ctx.IpAddress;

        await _db.SaveChangesAsync(ct);

        var jwt = _jwtTokenService.GenerateToken(session.User);
        return AuthOperationResult<AuthResponse>.Success(200, new AuthResponse
        {
            AccessToken = jwt.AccessToken,
            ExpiresAtUtc = jwt.ExpiresAtUtc,
            RefreshToken = nextRefreshRaw,
            RefreshExpiresAtUtc = nextRefreshExpiry,
            SessionId = session.Id,
            User = MapUserProfile(session.User, session.User.Addresses)
        });
    }

    public async Task<AuthOperationResult<bool>> LogoutAsync(string? refreshToken, Guid? userId, CancellationToken ct = default)
    {
        if (!string.IsNullOrWhiteSpace(refreshToken))
        {
            var hash = HashToken(refreshToken.Trim());
            var session = await _db.UserSessions.FirstOrDefaultAsync(s => s.RefreshTokenHash == hash, ct);
            if (session is not null && session.RevokedAt is null)
            {
                session.RevokedAt = DateTime.UtcNow;
                session.RevokedReason = "USER_LOGOUT";
                await _db.SaveChangesAsync(ct);
            }
        }
        return AuthOperationResult<bool>.Success(200, true);
    }

    public async Task<AuthOperationResult<bool>> LogoutAllSessionsAsync(Guid userId, CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        var activeSessions = await _db.UserSessions
            .Where(s => s.UserId == userId && s.RevokedAt == null)
            .ToListAsync(ct);

        foreach (var s in activeSessions)
        {
            s.RevokedAt = now;
            s.RevokedReason = "LOGOUT_ALL_DEVICES";
        }
        await _db.SaveChangesAsync(ct);
        return AuthOperationResult<bool>.Success(200, true);
    }

    public async Task<IReadOnlyList<UserSessionDto>> GetSessionsAsync(
        Guid userId,
        string? currentRefreshToken,
        CancellationToken ct = default)
    {
        var now = DateTime.UtcNow;
        var currentHash = string.IsNullOrWhiteSpace(currentRefreshToken) ? null : HashToken(currentRefreshToken.Trim());

        var sessions = await _db.UserSessions
            .AsNoTracking()
            .Where(s => s.UserId == userId && s.RevokedAt == null && s.ExpiresAt > now)
            .OrderByDescending(s => s.LastActiveAt)
            .ToListAsync(ct);

        return sessions.Select(s => new UserSessionDto
        {
            Id = s.Id,
            DeviceName = s.DeviceName,
            Browser = s.Browser,
            IpAddress = s.IpAddress,
            CreatedAt = s.CreatedAt,
            LastActiveAt = s.LastActiveAt,
            ExpiresAt = s.ExpiresAt,
            IsCurrent = currentHash is not null && s.RefreshTokenHash == currentHash
        }).ToList();
    }

    public async Task<bool> RevokeSessionAsync(Guid userId, Guid sessionId, CancellationToken ct = default)
    {
        var session = await _db.UserSessions
            .FirstOrDefaultAsync(s => s.Id == sessionId && s.UserId == userId, ct);
        if (session is null || session.RevokedAt.HasValue)
        {
            return false;
        }

        session.RevokedAt = DateTime.UtcNow;
        session.RevokedReason = "REVOKED_BY_USER";
        await _db.SaveChangesAsync(ct);
        return true;
    }

    public async Task<AuthOperationResult<string>> ForgotPasswordAsync(string email, CancellationToken ct = default)
    {
        const string genericMsg = "Nếu email tồn tại trong hệ thống, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu.";
        var normalizedEmail = NormalizeEmail(email);
        if (string.IsNullOrWhiteSpace(normalizedEmail))
        {
            return AuthOperationResult<string>.Success(200, genericMsg);
        }

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == normalizedEmail, ct);
        if (user is null || user.IsLocked)
        {
            return AuthOperationResult<string>.Success(200, genericMsg);
        }

        var now = DateTime.UtcNow;
        var rawToken = GenerateSecureToken();
        var tokenHash = HashToken(rawToken);

        _db.AuthTokens.Add(new AuthToken
        {
            UserId = user.Id,
            Purpose = PurposePasswordReset,
            TokenHash = tokenHash,
            ExpiresAt = now.AddMinutes(30),
            CreatedAt = now
        });
        await _db.SaveChangesAsync(ct);

        var resetBaseUrl = _configuration["Email:PasswordResetBaseUrl"]?.TrimEnd('/') ?? "http://localhost:3000/account";
        var body = $"Xin chào {user.FullName},\n\nMã đặt lại mật khẩu GEARVN Atelier của bạn (hiệu lực 30 phút): {rawToken}\nLiên kết tham khảo: {resetBaseUrl}?resetToken={rawToken}\n\nNếu bạn không yêu cầu thao tác này, hãy bỏ qua email này.";
        await _emailSender.SendAsync(user.Email, "GEARVN Atelier — Đặt lại mật khẩu", body, rawToken, ct);

        return AuthOperationResult<string>.Success(200, genericMsg);
    }

    public async Task<AuthOperationResult<string>> ResetPasswordAsync(string token, string newPassword, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(token))
        {
            return AuthOperationResult<string>.Failure(400, "Mã đặt lại mật khẩu không hợp lệ.", "INVALID_TOKEN");
        }

        if (!IsStrongPassword(newPassword))
        {
            return AuthOperationResult<string>.Failure(
                400,
                "Mật khẩu mới phải có tối thiểu 8 ký tự, bao gồm ít nhất 1 chữ cái và 1 chữ số.",
                "WEAK_PASSWORD");
        }

        var now = DateTime.UtcNow;
        var hash = HashToken(token.Trim());
        var authToken = await _db.AuthTokens
            .Include(t => t.User)
            .FirstOrDefaultAsync(t => t.TokenHash == hash && t.Purpose == PurposePasswordReset, ct);

        if (authToken is null)
        {
            return AuthOperationResult<string>.Failure(400, "Mã đặt lại mật khẩu không hợp lệ.", "INVALID_TOKEN");
        }
        if (authToken.UsedAt.HasValue)
        {
            return AuthOperationResult<string>.Failure(400, "Mã đặt lại mật khẩu đã được sử dụng.", "TOKEN_ALREADY_USED");
        }
        if (authToken.ExpiresAt <= now)
        {
            return AuthOperationResult<string>.Failure(400, "Mã đặt lại mật khẩu đã hết hạn.", "TOKEN_EXPIRED");
        }

        authToken.UsedAt = now;
        authToken.User.PasswordHash = BCrypt.Net.BCrypt.HashPassword(newPassword);
        authToken.User.UpdatedAt = now;

        // Revoke all active sessions after password reset
        var activeSessions = await _db.UserSessions
            .Where(s => s.UserId == authToken.UserId && s.RevokedAt == null)
            .ToListAsync(ct);
        foreach (var s in activeSessions)
        {
            s.RevokedAt = now;
            s.RevokedReason = "PASSWORD_RESET";
        }

        await _db.SaveChangesAsync(ct);
        return AuthOperationResult<string>.Success(200, "Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.");
    }

    public async Task<AuthOperationResult<string>> VerifyEmailAsync(string token, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(token))
        {
            return AuthOperationResult<string>.Failure(400, "Mã xác thực email không hợp lệ.", "INVALID_TOKEN");
        }

        var now = DateTime.UtcNow;
        var hash = HashToken(token.Trim());
        var authToken = await _db.AuthTokens
            .Include(t => t.User)
            .FirstOrDefaultAsync(t => t.TokenHash == hash && t.Purpose == PurposeEmailVerification, ct);

        if (authToken is null || authToken.UsedAt.HasValue || authToken.ExpiresAt <= now)
        {
            return AuthOperationResult<string>.Failure(400, "Mã xác thực email không hợp lệ hoặc đã hết hạn.", "TOKEN_EXPIRED");
        }

        authToken.UsedAt = now;
        authToken.User.EmailVerified = true;
        authToken.User.EmailVerifiedAt = now;
        authToken.User.UpdatedAt = now;
        await _db.SaveChangesAsync(ct);

        return AuthOperationResult<string>.Success(200, "Xác thực email thành công.");
    }

    public async Task<AuthOperationResult<string>> ResendVerificationEmailAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (user is null)
        {
            return AuthOperationResult<string>.Failure(404, "Không tìm thấy tài khoản.", "USER_NOT_FOUND");
        }
        if (user.EmailVerified)
        {
            return AuthOperationResult<string>.Success(200, "Email của bạn đã được xác thực.");
        }

        var result = await SendVerificationTokenAsync(user, ct);
        if (!result.Sent)
        {
            return AuthOperationResult<string>.Failure(503, result.ErrorMessage ?? "Chưa thể gửi email xác thực lúc này.", "EMAIL_UNAVAILABLE");
        }

        return AuthOperationResult<string>.Success(
            200,
            result.IsSandbox
                ? "Đã tạo mã xác thực email trong hộp thư sandbox cục bộ."
                : "Đã gửi lại email xác thực. Vui lòng kiểm tra hộp thư của bạn.");
    }

    public async Task<UserProfileDto?> GetProfileAsync(Guid userId, CancellationToken ct = default)
    {
        var user = await _db.Users
            .AsNoTracking()
            .Include(u => u.Addresses)
            .SingleOrDefaultAsync(u => u.Id == userId, ct);

        return user is null ? null : MapUserProfile(user, user.Addresses);
    }

    public async Task<IReadOnlyList<AddressDto>> GetAddressesAsync(Guid userId, CancellationToken ct = default)
    {
        return await _db.Addresses
            .AsNoTracking()
            .Where(a => a.UserId == userId)
            .OrderByDescending(a => a.IsDefault)
            .ThenByDescending(a => a.CreatedAt)
            .Select(a => MapAddress(a))
            .ToListAsync(ct);
    }

    public async Task<AuthOperationResult<AddressDto>> CreateAddressAsync(Guid userId, CreateAddressRequest request, CancellationToken ct = default)
    {
        var validation = VietnamAddressValidator.Validate(
            request.ReceiverName,
            request.Phone,
            request.ProvinceCity,
            request.District,
            request.Ward,
            request.StreetDetail);

        if (!validation.IsValid || validation.Normalized is null)
        {
            return AuthOperationResult<AddressDto>.Failure(
                400,
                validation.SummaryError ?? "Thông tin địa chỉ giao hàng chưa hợp lệ.",
                "INVALID_SHIPPING_ADDRESS",
                validation.FieldErrors);
        }

        var normalized = validation.Normalized;
        var existingAddresses = await _db.Addresses
            .Where(a => a.UserId == userId)
            .ToListAsync(ct);

        var shouldBeDefault = request.IsDefault || existingAddresses.Count == 0;
        if (shouldBeDefault)
        {
            foreach (var addr in existingAddresses.Where(a => a.IsDefault))
            {
                addr.IsDefault = false;
            }
        }

        var address = new Address
        {
            Id = Guid.CreateVersion7(),
            UserId = userId,
            ReceiverName = normalized.ReceiverName,
            Phone = normalized.Phone,
            ProvinceCity = normalized.ProvinceCity,
            District = normalized.District,
            Ward = normalized.Ward,
            StreetDetail = normalized.StreetDetail,
            IsDefault = shouldBeDefault,
            CreatedAt = DateTime.UtcNow
        };

        _db.Addresses.Add(address);
        await _db.SaveChangesAsync(ct);

        return AuthOperationResult<AddressDto>.Success(201, MapAddress(address));
    }

    public async Task<AuthOperationResult<AddressDto>> UpdateAddressAsync(
        Guid userId,
        Guid addressId,
        UpdateAddressRequest request,
        CancellationToken ct = default)
    {
        var address = await _db.Addresses
            .SingleOrDefaultAsync(a => a.Id == addressId && a.UserId == userId, ct);

        if (address is null)
        {
            return AuthOperationResult<AddressDto>.Failure(404, "Không tìm thấy địa chỉ.", "ADDRESS_NOT_FOUND");
        }

        var validation = VietnamAddressValidator.Validate(
            request.ReceiverName,
            request.Phone,
            request.ProvinceCity,
            request.District,
            request.Ward,
            request.StreetDetail);

        if (!validation.IsValid || validation.Normalized is null)
        {
            return AuthOperationResult<AddressDto>.Failure(
                400,
                validation.SummaryError ?? "Thông tin địa chỉ giao hàng chưa hợp lệ.",
                "INVALID_SHIPPING_ADDRESS",
                validation.FieldErrors);
        }

        var normalized = validation.Normalized;
        if (request.IsDefault && !address.IsDefault)
        {
            var otherDefaults = await _db.Addresses
                .Where(a => a.UserId == userId && a.Id != addressId && a.IsDefault)
                .ToListAsync(ct);

            foreach (var other in otherDefaults)
            {
                other.IsDefault = false;
            }
        }

        address.ReceiverName = normalized.ReceiverName;
        address.Phone = normalized.Phone;
        address.ProvinceCity = normalized.ProvinceCity;
        address.District = normalized.District;
        address.Ward = normalized.Ward;
        address.StreetDetail = normalized.StreetDetail;
        address.IsDefault = request.IsDefault;

        await _db.SaveChangesAsync(ct);
        return AuthOperationResult<AddressDto>.Success(200, MapAddress(address));
    }

    public async Task<bool> DeleteAddressAsync(Guid userId, Guid addressId, CancellationToken ct = default)
    {
        var address = await _db.Addresses
            .SingleOrDefaultAsync(a => a.Id == addressId && a.UserId == userId, ct);

        if (address is null)
        {
            return false;
        }

        var wasDefault = address.IsDefault;
        _db.Addresses.Remove(address);

        if (wasDefault)
        {
            var fallback = await _db.Addresses
                .Where(a => a.UserId == userId && a.Id != addressId)
                .OrderByDescending(a => a.CreatedAt)
                .FirstOrDefaultAsync(ct);

            if (fallback is not null)
            {
                fallback.IsDefault = true;
            }
        }

        await _db.SaveChangesAsync(ct);
        return true;
    }

    private AuthResponse CreateSessionAndBuildResponse(
        User user,
        IEnumerable<Address> addresses,
        ClientSessionContext? ctx,
        DateTime now)
    {
        var jwt = _jwtTokenService.GenerateToken(user);
        var refreshRaw = GenerateSecureToken();
        var refreshExpires = now.AddDays(GetRefreshTokenExpiryDays());
        var session = new UserSession
        {
            Id = Guid.CreateVersion7(),
            UserId = user.Id,
            RefreshTokenHash = HashToken(refreshRaw),
            DeviceName = string.IsNullOrWhiteSpace(ctx?.DeviceName) ? "Web Browser" : ctx.DeviceName.Trim()[..Math.Min(150, ctx.DeviceName.Trim().Length)],
            Browser = string.IsNullOrWhiteSpace(ctx?.Browser) ? null : ctx.Browser.Trim()[..Math.Min(100, ctx.Browser.Trim().Length)],
            IpAddress = string.IsNullOrWhiteSpace(ctx?.IpAddress) ? null : ctx.IpAddress.Trim()[..Math.Min(64, ctx.IpAddress.Trim().Length)],
            CreatedAt = now,
            LastActiveAt = now,
            ExpiresAt = refreshExpires
        };
        _db.UserSessions.Add(session);

        return new AuthResponse
        {
            AccessToken = jwt.AccessToken,
            ExpiresAtUtc = jwt.ExpiresAtUtc,
            RefreshToken = refreshRaw,
            RefreshExpiresAtUtc = refreshExpires,
            SessionId = session.Id,
            User = MapUserProfile(user, addresses)
        };
    }

    private async Task<EmailSendResult> SendVerificationTokenAsync(User user, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var rawToken = GenerateSecureToken();
        _db.AuthTokens.Add(new AuthToken
        {
            UserId = user.Id,
            Purpose = PurposeEmailVerification,
            TokenHash = HashToken(rawToken),
            ExpiresAt = now.AddHours(24),
            CreatedAt = now
        });
        await _db.SaveChangesAsync(ct);

        var body = $"Xin chào {user.FullName},\n\nMã xác thực email GEARVN Atelier của bạn (hiệu lực 24 giờ): {rawToken}";
        return await _emailSender.SendAsync(user.Email, "GEARVN Atelier — Xác thực email tài khoản", body, rawToken, ct);
    }

    private int GetRefreshTokenExpiryDays() =>
        int.TryParse(_configuration["Jwt:RefreshExpiryDays"], out var d) && d > 0 ? Math.Clamp(d, 1, 90) : 14;

    private static bool IsStrongPassword(string? password) =>
        !string.IsNullOrEmpty(password) &&
        password.Length >= 8 &&
        password.Any(char.IsLetter) &&
        password.Any(char.IsDigit);

    private static string GenerateSecureToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(32);
        return Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }

    private static string HashToken(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));

    private static UserProfileDto MapUserProfile(User user, IEnumerable<Address> addresses)
    {
        return new UserProfileDto
        {
            Id = user.Id,
            Email = user.Email,
            FullName = user.FullName,
            Phone = user.Phone,
            Role = user.Role,
            AvatarUrl = user.AvatarUrl,
            HasPassword = !string.IsNullOrWhiteSpace(user.PasswordHash),
            IsGoogleLinked = !string.IsNullOrWhiteSpace(user.GoogleSub),
            EmailVerified = user.EmailVerified,
            CreatedAt = user.CreatedAt,
            Addresses = addresses
                .OrderByDescending(a => a.IsDefault)
                .ThenByDescending(a => a.CreatedAt)
                .Select(MapAddress)
                .ToList()
        };
    }

    private static AddressDto MapAddress(Address address)
    {
        return new AddressDto
        {
            Id = address.Id,
            ReceiverName = address.ReceiverName,
            Phone = address.Phone,
            ProvinceCity = address.ProvinceCity,
            District = address.District,
            Ward = address.Ward,
            StreetDetail = address.StreetDetail,
            IsDefault = address.IsDefault,
            CreatedAt = address.CreatedAt
        };
    }

    private static string NormalizeEmail(string email) => email.Trim().ToLowerInvariant();
}
