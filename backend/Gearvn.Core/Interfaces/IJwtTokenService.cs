using Gearvn.Core.Entities;

namespace Gearvn.Core.Interfaces;

public record JwtTokenResult(string AccessToken, DateTime ExpiresAtUtc);

public interface IJwtTokenService
{
    JwtTokenResult GenerateToken(User user);
}
