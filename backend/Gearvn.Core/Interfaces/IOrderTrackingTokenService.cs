namespace Gearvn.Core.Interfaces;

public interface IOrderTrackingTokenService
{
    (string Token, DateTime ExpiresAtUtc) GenerateToken(string orderCode);
    (bool IsValid, bool IsExpired) ValidateToken(string? token, string expectedOrderCode);
}
