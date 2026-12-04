using Gearvn.Core.Constants;
using Gearvn.Core.DTOs.Auth;
using Gearvn.Core.Entities;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Gearvn.Infrastructure.Services.Auth;

public class AuthService : IAuthService
{
    private readonly AppDbContext _db;
    private readonly IJwtTokenService _jwtTokenService;
    private readonly IGoogleTokenValidator _googleTokenValidator;

    public AuthService(
        AppDbContext db,
        IJwtTokenService jwtTokenService,
        IGoogleTokenValidator googleTokenValidator)
    {
        _db = db;
        _jwtTokenService = jwtTokenService;
        _googleTokenValidator = googleTokenValidator;
    }

    public async Task<AuthOperationResult<AuthResponse>> RegisterAsync(RegisterRequest request, CancellationToken ct = default)
    {
        var normalizedEmail = NormalizeEmail(request.Email);
        var fullName = request.FullName.Trim();

        if (string.IsNullOrWhiteSpace(normalizedEmail) || string.IsNullOrWhiteSpace(fullName) || request.Password.Length < 8)
        {
            return AuthOperationResult<AuthResponse>.Failure(400, "Thông tin đăng ký không hợp lệ.");
        }

        var exists = await _db.Users.AnyAsync(u => u.Email == normalizedEmail, ct);
        if (exists)
        {
            return AuthOperationResult<AuthResponse>.Failure(409, "Email này đã được đăng ký.");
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
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.Users.Add(user);
        await _db.SaveChangesAsync(ct);

        return AuthOperationResult<AuthResponse>.Success(201, BuildAuthResponse(user, []));
    }

    public async Task<AuthOperationResult<AuthResponse>> LoginAsync(LoginRequest request, CancellationToken ct = default)
    {
        var normalizedEmail = NormalizeEmail(request.Email);
        var user = await _db.Users
            .Include(u => u.Addresses)
            .SingleOrDefaultAsync(u => u.Email == normalizedEmail, ct);

        if (user is null ||
            string.IsNullOrWhiteSpace(user.PasswordHash) ||
            !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
        {
            return AuthOperationResult<AuthResponse>.Failure(401, "Email hoặc mật khẩu không chính xác.");
        }

        return AuthOperationResult<AuthResponse>.Success(200, BuildAuthResponse(user, user.Addresses));
    }

    public async Task<AuthOperationResult<AuthResponse>> GoogleLoginAsync(GoogleLoginRequest request, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(request.IdToken))
        {
            return AuthOperationResult<AuthResponse>.Failure(401, "Google idToken không hợp lệ.");
        }

        GoogleUserPayload payload;
        try
        {
            payload = await _googleTokenValidator.ValidateAsync(request.IdToken, ct);
        }
        catch (Exception)
        {
            return AuthOperationResult<AuthResponse>.Failure(401, "Xác thực Google thất bại hoặc token đã hết hạn.");
        }

        if (!payload.EmailVerified ||
            string.IsNullOrWhiteSpace(payload.Subject) ||
            string.IsNullOrWhiteSpace(payload.Email))
        {
            return AuthOperationResult<AuthResponse>.Failure(401, "Tài khoản Google chưa xác minh email.");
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
            if (string.IsNullOrWhiteSpace(user.GoogleSub))
            {
                user.GoogleSub = payload.Subject;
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
            await _db.SaveChangesAsync(ct);

            return AuthOperationResult<AuthResponse>.Success(200, BuildAuthResponse(user, user.Addresses));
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
            CreatedAt = now,
            UpdatedAt = now
        };

        _db.Users.Add(user);
        await _db.SaveChangesAsync(ct);

        return AuthOperationResult<AuthResponse>.Success(200, BuildAuthResponse(user, []));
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

    public async Task<AddressDto> CreateAddressAsync(Guid userId, CreateAddressRequest request, CancellationToken ct = default)
    {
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
            ReceiverName = request.ReceiverName.Trim(),
            Phone = request.Phone.Trim(),
            ProvinceCity = request.ProvinceCity.Trim(),
            District = request.District.Trim(),
            Ward = request.Ward.Trim(),
            StreetDetail = request.StreetDetail.Trim(),
            IsDefault = shouldBeDefault,
            CreatedAt = DateTime.UtcNow
        };

        _db.Addresses.Add(address);
        await _db.SaveChangesAsync(ct);

        return MapAddress(address);
    }

    public async Task<AddressDto?> UpdateAddressAsync(
        Guid userId,
        Guid addressId,
        UpdateAddressRequest request,
        CancellationToken ct = default)
    {
        var address = await _db.Addresses
            .SingleOrDefaultAsync(a => a.Id == addressId && a.UserId == userId, ct);

        if (address is null)
        {
            return null;
        }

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

        address.ReceiverName = request.ReceiverName.Trim();
        address.Phone = request.Phone.Trim();
        address.ProvinceCity = request.ProvinceCity.Trim();
        address.District = request.District.Trim();
        address.Ward = request.Ward.Trim();
        address.StreetDetail = request.StreetDetail.Trim();
        address.IsDefault = request.IsDefault;

        await _db.SaveChangesAsync(ct);
        return MapAddress(address);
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

    private AuthResponse BuildAuthResponse(User user, IEnumerable<Address> addresses)
    {
        var token = _jwtTokenService.GenerateToken(user);
        return new AuthResponse
        {
            AccessToken = token.AccessToken,
            ExpiresAtUtc = token.ExpiresAtUtc,
            User = MapUserProfile(user, addresses)
        };
    }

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
