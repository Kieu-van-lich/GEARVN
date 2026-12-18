using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Gearvn.Core.Interfaces;
using Microsoft.Extensions.Configuration;

namespace Gearvn.Infrastructure.Services.Commerce;

public class OrderTrackingTokenService : IOrderTrackingTokenService
{
    private const string PurposeValue = "order-tracking";
    private readonly byte[] _signingKey;
    private readonly int _expiryHours;

    public OrderTrackingTokenService(IConfiguration configuration)
    {
        var configured = configuration["OrderTracking:SecretKey"];
        if (string.IsNullOrWhiteSpace(configured))
        {
            var jwtKey = configuration["Jwt:SecretKey"] ?? "dev-only-gearvn-order-tracking-fallback-key-2026!";
            _signingKey = SHA256.HashData(Encoding.UTF8.GetBytes($"gearvn-tracking:{jwtKey}"));
        }
        else
        {
            _signingKey = SHA256.HashData(Encoding.UTF8.GetBytes(configured.Trim()));
        }

        _expiryHours = int.TryParse(configuration["OrderTracking:TokenExpiryHours"], out var parsed) && parsed > 0
            ? Math.Clamp(parsed, 1, 24 * 365)
            : 168; // 7 days default
    }

    public (string Token, DateTime ExpiresAtUtc) GenerateToken(string orderCode)
    {
        var normalized = orderCode.Trim().ToUpperInvariant();
        var expiresAt = DateTime.UtcNow.AddHours(_expiryHours);
        var payload = new TrackingPayload(normalized, PurposeValue, new DateTimeOffset(expiresAt).ToUnixTimeSeconds());
        var payloadBytes = JsonSerializer.SerializeToUtf8Bytes(payload);
        var payloadB64 = Base64UrlEncode(payloadBytes);

        var sigBytes = ComputeHmac(payloadB64);
        var sigB64 = Base64UrlEncode(sigBytes);
        return ($"{payloadB64}.{sigB64}", expiresAt);
    }

    public (bool IsValid, bool IsExpired) ValidateToken(string? token, string expectedOrderCode)
    {
        if (string.IsNullOrWhiteSpace(token) || string.IsNullOrWhiteSpace(expectedOrderCode))
        {
            return (false, false);
        }

        var parts = token.Trim().Split('.');
        if (parts.Length != 2)
        {
            return (false, false);
        }

        var payloadB64 = parts[0];
        var sigB64 = parts[1];

        byte[] providedSig;
        try
        {
            providedSig = Base64UrlDecode(sigB64);
        }
        catch
        {
            return (false, false);
        }

        var expectedSig = ComputeHmac(payloadB64);
        if (!CryptographicOperations.FixedTimeEquals(providedSig, expectedSig))
        {
            return (false, false);
        }

        TrackingPayload? payload;
        try
        {
            var payloadBytes = Base64UrlDecode(payloadB64);
            payload = JsonSerializer.Deserialize<TrackingPayload>(payloadBytes);
        }
        catch
        {
            return (false, false);
        }

        if (payload is null ||
            !string.Equals(payload.P, PurposeValue, StringComparison.Ordinal) ||
            !string.Equals(payload.O, expectedOrderCode.Trim(), StringComparison.OrdinalIgnoreCase))
        {
            return (false, false);
        }

        var nowUnix = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        if (payload.Exp <= nowUnix)
        {
            return (false, true);
        }

        return (true, false);
    }

    private byte[] ComputeHmac(string payloadB64)
    {
        using var hmac = new HMACSHA256(_signingKey);
        return hmac.ComputeHash(Encoding.UTF8.GetBytes(payloadB64));
    }

    private static string Base64UrlEncode(byte[] input) =>
        Convert.ToBase64String(input).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] Base64UrlDecode(string input)
    {
        var padded = input.Replace('-', '+').Replace('_', '/');
        switch (padded.Length % 4)
        {
            case 2: padded += "=="; break;
            case 3: padded += "="; break;
        }
        return Convert.FromBase64String(padded);
    }

    private sealed record TrackingPayload(string O, string P, long Exp);
}
