namespace Gearvn.Core.Interfaces;

public sealed record EmailSendResult(bool Sent, bool IsSandbox, string? ErrorMessage = null);

public sealed record SandboxEmailMessage(
    string ToEmail,
    string Subject,
    string Body,
    string? ActionToken,
    DateTime SentAtUtc);

public interface ISandboxEmailStore
{
    void Record(SandboxEmailMessage message);
    IReadOnlyList<SandboxEmailMessage> GetRecent(string? toEmail = null);
    void Clear();
}

public interface IEmailSender
{
    Task<EmailSendResult> SendAsync(
        string toEmail,
        string subject,
        string body,
        string? sandboxActionToken = null,
        CancellationToken ct = default);
}
