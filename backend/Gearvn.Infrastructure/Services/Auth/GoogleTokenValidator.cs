using Gearvn.Core.Interfaces;
using Google.Apis.Auth;
using Microsoft.Extensions.Configuration;

namespace Gearvn.Infrastructure.Services.Auth;

public class GoogleTokenValidator : IGoogleTokenValidator
{
    private readonly IConfiguration _configuration;

    public GoogleTokenValidator(IConfiguration configuration)
    {
        _configuration = configuration;
    }

    public async Task<GoogleUserPayload> ValidateAsync(string idToken, CancellationToken ct = default)
    {
        ct.ThrowIfCancellationRequested();

        var clientId = _configuration["Google:ClientId"];
        var settings = new GoogleJsonWebSignature.ValidationSettings();
        if (!string.IsNullOrWhiteSpace(clientId))
        {
            settings.Audience = [clientId];
        }

        var payload = await GoogleJsonWebSignature.ValidateAsync(idToken, settings);
        return new GoogleUserPayload(
            Subject: payload.Subject,
            Email: payload.Email ?? string.Empty,
            EmailVerified: payload.EmailVerified,
            FullName: string.IsNullOrWhiteSpace(payload.Name) ? (payload.Email ?? string.Empty) : payload.Name,
            AvatarUrl: payload.Picture);
    }
}
