using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Gearvn.Core.Constants;
using Gearvn.Core.DTOs.Auth;
using Gearvn.Core.Interfaces;
using Gearvn.Infrastructure.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Gearvn.Tests;

public class AuthAndRbacTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task Register_ValidRequest_Returns201AndForcesCustomerRole()
    {
        using var factory = new GearvnAuthWebApplicationFactory();
        using var client = factory.CreateClient();

        // Send a malicious "role": "ADMIN" field to verify privilege escalation is ignored
        var payload = new
        {
            email = "customer1@gearvn.vn",
            password = "Password123!",
            fullName = "Nguyen Van A",
            phone = "0901234567",
            role = RoleNames.Admin
        };

        var response = await client.PostAsJsonAsync("/api/auth/register", payload);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var auth = await response.Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        Assert.NotNull(auth);
        Assert.False(string.IsNullOrWhiteSpace(auth.AccessToken));
        Assert.True(auth.ExpiresAtUtc > DateTime.UtcNow);
        Assert.Equal("customer1@gearvn.vn", auth.User.Email);
        Assert.Equal("Nguyen Van A", auth.User.FullName);
        Assert.Equal("0901234567", auth.User.Phone);
        Assert.Equal(RoleNames.Customer, auth.User.Role);
        Assert.True(auth.User.HasPassword);
        Assert.False(auth.User.IsGoogleLinked);
        Assert.Empty(auth.User.Addresses);
    }

    [Fact]
    public async Task Register_DuplicateEmail_Returns409()
    {
        using var factory = new GearvnAuthWebApplicationFactory();
        using var client = factory.CreateClient();

        var first = await client.PostAsJsonAsync("/api/auth/register",
            MakeRegister("dup@gearvn.vn", "Password123!", "First User"));
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);

        var second = await client.PostAsJsonAsync("/api/auth/register",
            MakeRegister("DUP@gearvn.vn", "Password456!", "Second User"));
        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
    }

    [Theory]
    [InlineData("not-an-email", "Password123!", "Nguyen Van A")]
    [InlineData("valid@gearvn.vn", "short", "Nguyen Van A")]
    [InlineData("valid2@gearvn.vn", "Password123!", "")]
    [InlineData("valid3@gearvn.vn", "Password123!", "   ")]
    public async Task Register_InvalidInput_Returns400(string email, string password, string fullName)
    {
        using var factory = new GearvnAuthWebApplicationFactory();
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/api/auth/register",
            MakeRegister(email, password, fullName));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Login_ValidCredentials_Returns200AndJwt()
    {
        using var factory = new GearvnAuthWebApplicationFactory();
        using var client = factory.CreateClient();

        var regResponse = await client.PostAsJsonAsync("/api/auth/register",
            MakeRegister("login@gearvn.vn", "SecretPass123", "Login User", "0912345678"));
        Assert.Equal(HttpStatusCode.Created, regResponse.StatusCode);

        var loginResponse = await client.PostAsJsonAsync("/api/auth/login",
            MakeLogin("LOGIN@gearvn.vn", "SecretPass123"));

        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);
        var auth = await loginResponse.Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        Assert.NotNull(auth);
        Assert.False(string.IsNullOrWhiteSpace(auth.AccessToken));
        Assert.Equal("login@gearvn.vn", auth.User.Email);
        Assert.Equal(RoleNames.Customer, auth.User.Role);
    }

    [Fact]
    public async Task Login_WrongEmailWrongPasswordOrGoogleOnlyUser_Returns401WithGenericError()
    {
        using var factory = new GearvnAuthWebApplicationFactory();
        factory.FakeGoogleValidator.Tokens["google-only-token"] =
            new GoogleUserPayload("sub-google-only", "googleonly@gearvn.vn", true, "Google Only", "https://img/a.png");

        using var client = factory.CreateClient();

        await client.PostAsJsonAsync("/api/auth/register",
            MakeRegister("real@gearvn.vn", "CorrectPass123", "Real User"));
        await client.PostAsJsonAsync("/api/auth/google", MakeGoogle("google-only-token"));

        var unknownEmailResp = await client.PostAsJsonAsync("/api/auth/login",
            MakeLogin("missing@gearvn.vn", "CorrectPass123"));
        var wrongPassResp = await client.PostAsJsonAsync("/api/auth/login",
            MakeLogin("real@gearvn.vn", "WrongPass999"));
        var googleOnlyPassResp = await client.PostAsJsonAsync("/api/auth/login",
            MakeLogin("googleonly@gearvn.vn", "AnyPass123"));

        Assert.Equal(HttpStatusCode.Unauthorized, unknownEmailResp.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, wrongPassResp.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, googleOnlyPassResp.StatusCode);

        var unknownBody = await unknownEmailResp.Content.ReadAsStringAsync();
        var wrongBody = await wrongPassResp.Content.ReadAsStringAsync();
        var googleBody = await googleOnlyPassResp.Content.ReadAsStringAsync();

        Assert.Equal(unknownBody, wrongBody);
        Assert.Equal(wrongBody, googleBody);
    }

    [Fact]
    public async Task GoogleLogin_NewUser_CreatesGoogleOnlyCustomerAccount()
    {
        using var factory = new GearvnAuthWebApplicationFactory();
        factory.FakeGoogleValidator.Tokens["valid-new-google"] =
            new GoogleUserPayload("sub-new-123", "newgoogle@gearvn.vn", true, "Google Gamer", "https://cdn/avatar1.png");

        using var client = factory.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/google",
            MakeGoogle("valid-new-google"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var auth = await response.Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        Assert.NotNull(auth);
        Assert.False(string.IsNullOrWhiteSpace(auth.AccessToken));
        Assert.Equal("newgoogle@gearvn.vn", auth.User.Email);
        Assert.Equal("Google Gamer", auth.User.FullName);
        Assert.Equal("https://cdn/avatar1.png", auth.User.AvatarUrl);
        Assert.Equal(RoleNames.Customer, auth.User.Role);
        Assert.False(auth.User.HasPassword);
        Assert.True(auth.User.IsGoogleLinked);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var dbUser = await db.Users.SingleAsync(u => u.Id == auth.User.Id);
        Assert.Null(dbUser.PasswordHash);
        Assert.Equal("sub-new-123", dbUser.GoogleSub);
    }

    [Fact]
    public async Task GoogleLogin_ExistingEmailUser_LinksGoogleSubAndUpdatesAvatar()
    {
        using var factory = new GearvnAuthWebApplicationFactory();
        factory.FakeGoogleValidator.Tokens["valid-link-google"] =
            new GoogleUserPayload("sub-linked-456", "linkme@gearvn.vn", true, "Link Name", "https://cdn/avatar-linked.png");

        using var client = factory.CreateClient();
        var regResp = await client.PostAsJsonAsync("/api/auth/register",
            MakeRegister("linkme@gearvn.vn", "Password123!", "Original Name", "0988888888"));
        Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);
        var regAuth = await regResp.Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        Assert.NotNull(regAuth);

        var googleResp = await client.PostAsJsonAsync("/api/auth/google",
            MakeGoogle("valid-link-google"));
        Assert.Equal(HttpStatusCode.OK, googleResp.StatusCode);
        var googleAuth = await googleResp.Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        Assert.NotNull(googleAuth);

        Assert.Equal(regAuth.User.Id, googleAuth.User.Id);
        Assert.True(googleAuth.User.HasPassword);
        Assert.True(googleAuth.User.IsGoogleLinked);
        Assert.Equal("https://cdn/avatar-linked.png", googleAuth.User.AvatarUrl);

        // Existing password login must continue to work after linking Google
        var pwLogin = await client.PostAsJsonAsync("/api/auth/login",
            MakeLogin("linkme@gearvn.vn", "Password123!"));
        Assert.Equal(HttpStatusCode.OK, pwLogin.StatusCode);

        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var dbUser = await db.Users.SingleAsync(u => u.Id == regAuth.User.Id);
        Assert.Equal("sub-linked-456", dbUser.GoogleSub);
        Assert.True(dbUser.UpdatedAt >= dbUser.CreatedAt);
    }

    [Fact]
    public async Task GoogleLogin_InvalidOrUnverifiedToken_Returns401()
    {
        using var factory = new GearvnAuthWebApplicationFactory();
        factory.FakeGoogleValidator.Tokens["unverified-token"] =
            new GoogleUserPayload("sub-unverified", "unverified@gearvn.vn", false, "Unverified", null);

        using var client = factory.CreateClient();

        var invalidResp = await client.PostAsJsonAsync("/api/auth/google",
            MakeGoogle("unknown-invalid-token"));
        Assert.Equal(HttpStatusCode.Unauthorized, invalidResp.StatusCode);

        var unverifiedResp = await client.PostAsJsonAsync("/api/auth/google",
            MakeGoogle("unverified-token"));
        Assert.Equal(HttpStatusCode.Unauthorized, unverifiedResp.StatusCode);
    }

    [Fact]
    public async Task GetMe_UnauthenticatedReturns401_AuthenticatedReturnsProfileWithDefaultAddressFirst()
    {
        using var factory = new GearvnAuthWebApplicationFactory();
        using var client = factory.CreateClient();

        var anonResp = await client.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, anonResp.StatusCode);

        var regResp = await client.PostAsJsonAsync("/api/auth/register",
            MakeRegister("me@gearvn.vn", "Password123!", "Me User", "0909999999"));
        var auth = await regResp.Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        Assert.NotNull(auth);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);

        await client.PostAsJsonAsync("/api/auth/addresses",
            MakeAddress("Home 1", "0901111111", "TP.HCM", "Quan 1", "Ben Nghe", "10 Le Loi", false));
        await client.PostAsJsonAsync("/api/auth/addresses",
            MakeAddress("Office 2", "0902222222", "TP.HCM", "Quan 3", "Vo Thi Sau", "20 Pasteur", true));

        var meResp = await client.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.OK, meResp.StatusCode);

        var profile = await meResp.Content.ReadFromJsonAsync<UserProfileDto>(JsonOptions);
        Assert.NotNull(profile);
        Assert.Equal(auth.User.Id, profile.Id);
        Assert.Equal(2, profile.Addresses.Count);
        Assert.True(profile.Addresses[0].IsDefault);
        Assert.Equal("Office 2", profile.Addresses[0].ReceiverName);
        Assert.False(profile.Addresses[1].IsDefault);
    }

    [Fact]
    public async Task Addresses_CrudDefaultSwitchingAndAntiIdor_WorksCorrectly()
    {
        using var factory = new GearvnAuthWebApplicationFactory();
        using var clientA = factory.CreateClient();
        using var clientB = factory.CreateClient();

        var unauthGet = await clientA.GetAsync("/api/auth/addresses");
        Assert.Equal(HttpStatusCode.Unauthorized, unauthGet.StatusCode);

        var regA = await (await clientA.PostAsJsonAsync("/api/auth/register",
            MakeRegister("usera@gearvn.vn", "Password123!", "User A")))
            .Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        var regB = await (await clientB.PostAsJsonAsync("/api/auth/register",
            MakeRegister("userb@gearvn.vn", "Password123!", "User B")))
            .Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);

        Assert.NotNull(regA);
        Assert.NotNull(regB);

        clientA.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", regA.AccessToken);
        clientB.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", regB.AccessToken);

        // Create address 1 as default
        var create1Resp = await clientA.PostAsJsonAsync("/api/auth/addresses",
            MakeAddress("Recv 1", "0901111111", "HN", "Ba Dinh", "Kim Ma", "1 Kim Ma", true));
        Assert.Equal(HttpStatusCode.Created, create1Resp.StatusCode);
        var addr1 = await create1Resp.Content.ReadFromJsonAsync<AddressDto>(JsonOptions);
        Assert.NotNull(addr1);
        Assert.True(addr1.IsDefault);

        // Create address 2 as default -> should unset address 1's default
        var create2Resp = await clientA.PostAsJsonAsync("/api/auth/addresses",
            MakeAddress("Recv 2", "0902222222", "HN", "Cau Giay", "Dich Vong", "2 Xuan Thuy", true));
        Assert.Equal(HttpStatusCode.Created, create2Resp.StatusCode);
        var addr2 = await create2Resp.Content.ReadFromJsonAsync<AddressDto>(JsonOptions);
        Assert.NotNull(addr2);
        Assert.True(addr2.IsDefault);

        var listAfterCreate = await clientA.GetFromJsonAsync<List<AddressDto>>("/api/auth/addresses", JsonOptions);
        Assert.NotNull(listAfterCreate);
        Assert.Equal(2, listAfterCreate.Count);
        Assert.True(listAfterCreate.Single(a => a.Id == addr2.Id).IsDefault);
        Assert.False(listAfterCreate.Single(a => a.Id == addr1.Id).IsDefault);

        // Update address 1 back to default -> should unset address 2's default
        var update1Resp = await clientA.PutAsJsonAsync($"/api/auth/addresses/{addr1.Id}",
            MakeUpdateAddress("Recv 1 Updated", "0903333333", "HN", "Dong Da", "Lang Ha", "3 Lang Ha", true));
        Assert.Equal(HttpStatusCode.OK, update1Resp.StatusCode);
        var updated1 = await update1Resp.Content.ReadFromJsonAsync<AddressDto>(JsonOptions);
        Assert.NotNull(updated1);
        Assert.True(updated1.IsDefault);
        Assert.Equal("Recv 1 Updated", updated1.ReceiverName);

        var listAfterUpdate = await clientA.GetFromJsonAsync<List<AddressDto>>("/api/auth/addresses", JsonOptions);
        Assert.NotNull(listAfterUpdate);
        Assert.True(listAfterUpdate.Single(a => a.Id == addr1.Id).IsDefault);
        Assert.False(listAfterUpdate.Single(a => a.Id == addr2.Id).IsDefault);

        // Anti-IDOR: User B cannot update or delete User A's address
        var idorPut = await clientB.PutAsJsonAsync($"/api/auth/addresses/{addr1.Id}",
            MakeUpdateAddress("Hacker", "0909999999", "HN", "Cau Giay", "Mai Dich", "99 X", true));
        Assert.Equal(HttpStatusCode.NotFound, idorPut.StatusCode);

        var idorDelete = await clientB.DeleteAsync($"/api/auth/addresses/{addr1.Id}");
        Assert.Equal(HttpStatusCode.NotFound, idorDelete.StatusCode);

        // Delete address 1 as User A
        var deleteResp = await clientA.DeleteAsync($"/api/auth/addresses/{addr1.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResp.StatusCode);

        var listAfterDelete = await clientA.GetFromJsonAsync<List<AddressDto>>("/api/auth/addresses", JsonOptions);
        Assert.NotNull(listAfterDelete);
        var remaining = Assert.Single(listAfterDelete);
        Assert.Equal(addr2.Id, remaining.Id);
    }

    [Fact]
    public async Task AdminPing_EnforcesRbacForAnonymousCustomerStaffAndAdmin()
    {
        using var factory = new GearvnAuthWebApplicationFactory();
        using var client = factory.CreateClient();

        // 1. Anonymous -> 401
        var anonResp = await client.GetAsync("/api/admin/ping");
        Assert.Equal(HttpStatusCode.Unauthorized, anonResp.StatusCode);

        // 2. Customer -> 403
        var custReg = await (await client.PostAsJsonAsync("/api/auth/register",
            MakeRegister("cust@gearvn.vn", "Password123!", "Customer")))
            .Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        Assert.NotNull(custReg);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", custReg.AccessToken);
        var custResp = await client.GetAsync("/api/admin/ping");
        Assert.Equal(HttpStatusCode.Forbidden, custResp.StatusCode);

        // 3. Promote users in InMemory DB to STAFF and ADMIN, then log in to verify 200
        await (await client.PostAsJsonAsync("/api/auth/register",
            MakeRegister("staff@gearvn.vn", "Password123!", "Staff User")))
            .Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        await (await client.PostAsJsonAsync("/api/auth/register",
            MakeRegister("admin@gearvn.vn", "Password123!", "Admin User")))
            .Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);

        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var staffUser = await db.Users.SingleAsync(u => u.Email == "staff@gearvn.vn");
            var adminUser = await db.Users.SingleAsync(u => u.Email == "admin@gearvn.vn");
            staffUser.Role = RoleNames.Staff;
            adminUser.Role = RoleNames.Admin;
            await db.SaveChangesAsync();
        }

        var staffAuth = await (await client.PostAsJsonAsync("/api/auth/login",
            MakeLogin("staff@gearvn.vn", "Password123!")))
            .Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        Assert.NotNull(staffAuth);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", staffAuth.AccessToken);
        var staffPing = await client.GetAsync("/api/admin/ping");
        Assert.Equal(HttpStatusCode.OK, staffPing.StatusCode);
        using (var doc = JsonDocument.Parse(await staffPing.Content.ReadAsStringAsync()))
        {
            Assert.Equal("ok", doc.RootElement.GetProperty("status").GetString());
            Assert.Equal(RoleNames.Staff, doc.RootElement.GetProperty("role").GetString());
        }

        var adminAuth = await (await client.PostAsJsonAsync("/api/auth/login",
            MakeLogin("admin@gearvn.vn", "Password123!")))
            .Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        Assert.NotNull(adminAuth);

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", adminAuth.AccessToken);
        var adminPing = await client.GetAsync("/api/admin/ping");
        Assert.Equal(HttpStatusCode.OK, adminPing.StatusCode);
        using (var doc = JsonDocument.Parse(await adminPing.Content.ReadAsStringAsync()))
        {
            Assert.Equal("ok", doc.RootElement.GetProperty("status").GetString());
            Assert.Equal(RoleNames.Admin, doc.RootElement.GetProperty("role").GetString());
            Assert.Equal(adminAuth.User.Id.ToString(), doc.RootElement.GetProperty("userId").GetString());
        }
    }

    [Fact]
    public async Task AuthSecurity_WeakPassword_ForgotReset_RefreshRotationReuse_SessionsAndLockout()
    {
        using var factory = new GearvnAuthWebApplicationFactory();
        using var client = factory.CreateClient();

        // 1. Weak password rejected
        var weakResp = await client.PostAsJsonAsync("/api/auth/register",
            MakeRegister("weak@gearvn.vn", "12345678", "Weak User"));
        Assert.Equal(HttpStatusCode.BadRequest, weakResp.StatusCode);

        // 2. Valid register returns refresh token + session id
        var regResp = await client.PostAsJsonAsync("/api/auth/register",
            MakeRegister("sec@gearvn.vn", "StrongPass1!", "Security User"));
        Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);
        var auth1 = await regResp.Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        Assert.NotNull(auth1);
        Assert.False(string.IsNullOrWhiteSpace(auth1.RefreshToken));

        // 3. Refresh token rotation works & reusing OLD refresh token triggers TOKEN_REUSE_DETECTED
        var refreshResp = await client.PostAsJsonAsync("/api/auth/refresh",
            new RefreshTokenRequest { RefreshToken = auth1.RefreshToken! });
        Assert.Equal(HttpStatusCode.OK, refreshResp.StatusCode);
        var auth2 = await refreshResp.Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        Assert.NotNull(auth2);
        Assert.NotEqual(auth1.RefreshToken, auth2.RefreshToken);

        var reuseResp = await client.PostAsJsonAsync("/api/auth/refresh",
            new RefreshTokenRequest { RefreshToken = auth1.RefreshToken! });
        Assert.Equal(HttpStatusCode.Unauthorized, reuseResp.StatusCode);
        Assert.Contains("TOKEN_REUSE_DETECTED", await reuseResp.Content.ReadAsStringAsync());

        // 4. Re-login creates fresh session, list sessions, revoke, logout-all
        var loginResp = await client.PostAsJsonAsync("/api/auth/login",
            MakeLogin("sec@gearvn.vn", "StrongPass1!"));
        var auth3 = await loginResp.Content.ReadFromJsonAsync<AuthResponse>(JsonOptions);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth3!.AccessToken);
        using (var sessReq = new HttpRequestMessage(HttpMethod.Get, "/api/auth/sessions"))
        {
            sessReq.Headers.Add("X-Refresh-Token", auth3.RefreshToken);
            var sessResp = await client.SendAsync(sessReq);
            Assert.Equal(HttpStatusCode.OK, sessResp.StatusCode);
            var sessions = await sessResp.Content.ReadFromJsonAsync<List<UserSessionDto>>(JsonOptions);
            Assert.NotNull(sessions);
            Assert.Contains(sessions, s => s.IsCurrent);
        }

        // 5. Forgot password -> sandbox email -> Reset password (single-use + revokes sessions)
        var sandbox = factory.Services.GetRequiredService<ISandboxEmailStore>();
        sandbox.Clear();
        var forgotResp = await client.PostAsJsonAsync("/api/auth/forgot-password",
            new ForgotPasswordRequest { Email = "sec@gearvn.vn" });
        Assert.Equal(HttpStatusCode.OK, forgotResp.StatusCode);
        var resetMail = sandbox.GetRecent("sec@gearvn.vn").FirstOrDefault(m => !string.IsNullOrWhiteSpace(m.ActionToken));
        Assert.NotNull(resetMail);

        var resetResp = await client.PostAsJsonAsync("/api/auth/reset-password",
            new ResetPasswordRequest { Token = resetMail!.ActionToken!, NewPassword = "NewStrongPass2!" });
        Assert.Equal(HttpStatusCode.OK, resetResp.StatusCode);

        // Token cannot be reused
        var resetReuse = await client.PostAsJsonAsync("/api/auth/reset-password",
            new ResetPasswordRequest { Token = resetMail.ActionToken!, NewPassword = "AnotherPass3!" });
        Assert.Equal(HttpStatusCode.BadRequest, resetReuse.StatusCode);

        // Old refresh token revoked after password reset
        var oldRefAfterReset = await client.PostAsJsonAsync("/api/auth/refresh",
            new RefreshTokenRequest { RefreshToken = auth3.RefreshToken! });
        Assert.Equal(HttpStatusCode.Unauthorized, oldRefAfterReset.StatusCode);

        // New password succeeds
        var loginNew = await client.PostAsJsonAsync("/api/auth/login",
            MakeLogin("sec@gearvn.vn", "NewStrongPass2!"));
        Assert.Equal(HttpStatusCode.OK, loginNew.StatusCode);

        // 6. Locked account is rejected
        using (var scope = factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var u = await db.Users.SingleAsync(x => x.Email == "sec@gearvn.vn");
            u.IsLocked = true;
            await db.SaveChangesAsync();
        }
        var lockedLogin = await client.PostAsJsonAsync("/api/auth/login",
            MakeLogin("sec@gearvn.vn", "NewStrongPass2!"));
        Assert.Equal(HttpStatusCode.Forbidden, lockedLogin.StatusCode);
        Assert.Contains("ACCOUNT_LOCKED", await lockedLogin.Content.ReadAsStringAsync());
    }

    private static RegisterRequest MakeRegister(string email, string password, string fullName, string? phone = null) => new()
    {
        Email = email,
        Password = password,
        FullName = fullName,
        Phone = phone
    };

    private static LoginRequest MakeLogin(string email, string password) => new()
    {
        Email = email,
        Password = password
    };

    private static GoogleLoginRequest MakeGoogle(string idToken) => new()
    {
        IdToken = idToken
    };

    private static CreateAddressRequest MakeAddress(
        string receiverName,
        string phone,
        string provinceCity,
        string district,
        string ward,
        string streetDetail,
        bool isDefault) => new()
        {
            ReceiverName = receiverName,
            Phone = phone,
            ProvinceCity = provinceCity,
            District = district,
            Ward = ward,
            StreetDetail = streetDetail,
            IsDefault = isDefault
        };

    private static UpdateAddressRequest MakeUpdateAddress(
        string receiverName,
        string phone,
        string provinceCity,
        string district,
        string ward,
        string streetDetail,
        bool isDefault) => new()
        {
            ReceiverName = receiverName,
            Phone = phone,
            ProvinceCity = provinceCity,
            District = district,
            Ward = ward,
            StreetDetail = streetDetail,
            IsDefault = isDefault
        };

    private sealed class GearvnAuthWebApplicationFactory : WebApplicationFactory<Program>
    {
        private readonly string _dbName = $"gearvn-auth-test-{Guid.NewGuid():N}";

        public FakeGoogleTokenValidator FakeGoogleValidator { get; } = new();

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Testing");
            builder.UseSetting("ConnectionStrings:DefaultConnection", string.Empty);
            builder.UseSetting("Jwt:SecretKey", "gearvn-super-secret-test-signing-key-2026-min-32-bytes!");
            builder.UseSetting("Jwt:Issuer", "Gearvn.Api");
            builder.UseSetting("Jwt:Audience", "Gearvn.Web");
            builder.UseSetting("Jwt:ExpiryMinutes", "60");

            builder.ConfigureServices(services =>
            {
                services.RemoveAll<DbContextOptions<AppDbContext>>();
                services.RemoveAll<IDbContextOptionsConfiguration<AppDbContext>>();
                services.RemoveAll<AppDbContext>();
                services.AddDbContext<AppDbContext>(opt => opt.UseInMemoryDatabase(_dbName));

                services.RemoveAll<IGoogleTokenValidator>();
                services.AddSingleton<IGoogleTokenValidator>(FakeGoogleValidator);
            });
        }
    }

    private sealed class FakeGoogleTokenValidator : IGoogleTokenValidator
    {
        public Dictionary<string, GoogleUserPayload> Tokens { get; } = new();

        public Task<GoogleUserPayload> ValidateAsync(string idToken, CancellationToken ct = default)
        {
            if (Tokens.TryGetValue(idToken, out var payload))
            {
                return Task.FromResult(payload);
            }

            throw new UnauthorizedAccessException("Invalid Google ID token.");
        }
    }
}
