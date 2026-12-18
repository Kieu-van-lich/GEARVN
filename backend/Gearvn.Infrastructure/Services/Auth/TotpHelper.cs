using System.Security.Cryptography;
using System.Text;

namespace Gearvn.Infrastructure.Services.Auth;

/// <summary>
/// Minimal RFC 6238 TOTP (HMAC-SHA1, 6 digits, 30-second step) implementation without external packages.
/// </summary>
public static class TotpHelper
{
    private const string Base32Alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

    public static string GenerateBase32Secret(int byteLength = 20)
    {
        var bytes = RandomNumberGenerator.GetBytes(byteLength);
        return Base32Encode(bytes);
    }

    public static string BuildOtpAuthUri(string issuer, string accountEmail, string base32Secret)
    {
        var label = Uri.EscapeDataString($"{issuer}:{accountEmail}");
        return $"otpauth://totp/{label}?secret={Uri.EscapeDataString(base32Secret)}&issuer={Uri.EscapeDataString(issuer)}&digits=6&period=30";
    }

    public static bool VerifyCode(string base32Secret, string? code, DateTime? utcNow = null, int allowedStepDrift = 1)
    {
        if (string.IsNullOrWhiteSpace(base32Secret) || string.IsNullOrWhiteSpace(code))
            return false;

        var trimmed = code.Trim().Replace(" ", "");
        if (trimmed.Length != 6 || !trimmed.All(char.IsDigit))
            return false;

        var secretBytes = Base32Decode(base32Secret);
        if (secretBytes.Length == 0)
            return false;

        var unixSeconds = new DateTimeOffset(utcNow ?? DateTime.UtcNow).ToUnixTimeSeconds();
        var currentStep = unixSeconds / 30;

        for (var drift = -allowedStepDrift; drift <= allowedStepDrift; drift++)
        {
            var candidate = ComputeCode(secretBytes, currentStep + drift);
            if (CryptographicOperations.FixedTimeEquals(
                Encoding.ASCII.GetBytes(candidate),
                Encoding.ASCII.GetBytes(trimmed)))
            {
                return true;
            }
        }
        return false;
    }

    public static string ComputeCurrentCodeForTest(string base32Secret, DateTime? utcNow = null)
    {
        var secretBytes = Base32Decode(base32Secret);
        var unixSeconds = new DateTimeOffset(utcNow ?? DateTime.UtcNow).ToUnixTimeSeconds();
        return ComputeCode(secretBytes, unixSeconds / 30);
    }

    public static List<string> GenerateRecoveryCodes(int count = 6)
    {
        var list = new List<string>(count);
        for (var i = 0; i < count; i++)
        {
            var raw = Convert.ToHexString(RandomNumberGenerator.GetBytes(5)).ToUpperInvariant();
            list.Add($"{raw[..5]}-{raw[5..]}");
        }
        return list;
    }

    private static string ComputeCode(byte[] secret, long step)
    {
        var counterBytes = BitConverter.GetBytes(step);
        if (BitConverter.IsLittleEndian)
            Array.Reverse(counterBytes);

        using var hmac = new HMACSHA1(secret);
        var hash = hmac.ComputeHash(counterBytes);
        var offset = hash[^1] & 0x0F;
        var binary = ((hash[offset] & 0x7F) << 24)
            | ((hash[offset + 1] & 0xFF) << 16)
            | ((hash[offset + 2] & 0xFF) << 8)
            | (hash[offset + 3] & 0xFF);
        var otp = binary % 1_000_000;
        return otp.ToString("D6");
    }

    private static string Base32Encode(byte[] data)
    {
        var sb = new StringBuilder((data.Length * 8 + 4) / 5);
        int buffer = data[0], next = 1, bitsLeft = 8;
        while (bitsLeft > 0 || next < data.Length)
        {
            if (bitsLeft < 5)
            {
                if (next < data.Length)
                {
                    buffer <<= 8;
                    buffer |= data[next++] & 0xFF;
                    bitsLeft += 8;
                }
                else
                {
                    int pad = 5 - bitsLeft;
                    buffer <<= pad;
                    bitsLeft += pad;
                }
            }
            int index = 0x1F & (buffer >> (bitsLeft - 5));
            bitsLeft -= 5;
            sb.Append(Base32Alphabet[index]);
        }
        return sb.ToString();
    }

    private static byte[] Base32Decode(string input)
    {
        var clean = input.Trim().Replace("=", "").Replace(" ", "").ToUpperInvariant();
        var outBytes = new List<byte>();
        int buffer = 0, bitsLeft = 0;
        foreach (var ch in clean)
        {
            var val = Base32Alphabet.IndexOf(ch);
            if (val < 0) return [];
            buffer = (buffer << 5) | val;
            bitsLeft += 5;
            if (bitsLeft >= 8)
            {
                outBytes.Add((byte)((buffer >> (bitsLeft - 8)) & 0xFF));
                bitsLeft -= 8;
            }
        }
        return outBytes.ToArray();
    }
}
