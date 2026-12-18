using System.Collections.Concurrent;
using System.Net;
using System.Net.Mail;
using Gearvn.Core.Interfaces;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Gearvn.Infrastructure.Services.Auth;

public class InMemorySandboxEmailStore : ISandboxEmailStore
{
    private readonly ConcurrentQueue<SandboxEmailMessage> _messages = new();

    public void Record(SandboxEmailMessage message)
    {
        _messages.Enqueue(message);
        while (_messages.Count > 200 && _messages.TryDequeue(out _)) { }
    }

    public IReadOnlyList<SandboxEmailMessage> GetRecent(string? toEmail = null)
    {
        var all = _messages.ToArray().Reverse();
        if (string.IsNullOrWhiteSpace(toEmail))
        {
            return all.ToList();
        }
        return all.Where(m => string.Equals(m.ToEmail, toEmail.Trim(), StringComparison.OrdinalIgnoreCase)).ToList();
    }

    public void Clear()
    {
        while (_messages.TryDequeue(out _)) { }
    }
}

public class EmailSenderService : IEmailSender
{
    private readonly IConfiguration _configuration;
    private readonly ISandboxEmailStore _sandboxStore;
    private readonly ILogger<EmailSenderService> _logger;
    private readonly string? _environmentName;

    public EmailSenderService(
        IConfiguration configuration,
        ISandboxEmailStore sandboxStore,
        ILogger<EmailSenderService> logger,
        string? environmentName = null)
    {
        _configuration = configuration;
        _sandboxStore = sandboxStore;
        _logger = logger;
        _environmentName = environmentName;
    }

    private bool IsSandboxAllowed()
    {
        if (bool.TryParse(_configuration["Email:EnableSandbox"], out var explicitSandbox))
        {
            return explicitSandbox;
        }
        var envName = !string.IsNullOrWhiteSpace(_environmentName)
            ? _environmentName
            : _configuration["ASPNETCORE_ENVIRONMENT"]
              ?? _configuration["DOTNET_ENVIRONMENT"]
              ?? Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT")
              ?? Environment.GetEnvironmentVariable("DOTNET_ENVIRONMENT")
              ?? "Production";
        return string.Equals(envName, "Development", StringComparison.OrdinalIgnoreCase)
            || string.Equals(envName, "Testing", StringComparison.OrdinalIgnoreCase);
    }

    public async Task<EmailSendResult> SendAsync(
        string toEmail,
        string subject,
        string body,
        string? sandboxActionToken = null,
        CancellationToken ct = default)
    {
        var host = _configuration["Email:SmtpHost"]?.Trim();
        var from = _configuration["Email:FromAddress"]?.Trim() ?? "no-reply@gearvn-atelier.local";

        if (string.IsNullOrWhiteSpace(host))
        {
            if (IsSandboxAllowed())
            {
                _sandboxStore.Record(new SandboxEmailMessage(toEmail, subject, body, sandboxActionToken, DateTime.UtcNow));
                _logger.LogInformation("[EmailSandbox] Recorded email to {Recipient} | Subject: {Subject}", toEmail, subject);
                return new EmailSendResult(Sent: true, IsSandbox: true);
            }

            _logger.LogWarning("Email:SmtpHost is not configured in Production. Email to {Recipient} was NOT sent.", toEmail);
            return new EmailSendResult(Sent: false, IsSandbox: false, "Chưa cấu hình máy chủ email (SMTP) trên môi trường Production.");
        }

        try
        {
            var port = int.TryParse(_configuration["Email:SmtpPort"], out var p) ? p : 587;
            var username = _configuration["Email:SmtpUsername"];
            var password = _configuration["Email:SmtpPassword"];
            var useSsl = !bool.TryParse(_configuration["Email:EnableSsl"], out var ssl) || ssl;

            using var client = new SmtpClient(host, port)
            {
                EnableSsl = useSsl,
                Timeout = 10_000
            };
            if (!string.IsNullOrWhiteSpace(username))
            {
                client.Credentials = new NetworkCredential(username, password ?? string.Empty);
            }

            using var message = new MailMessage(from, toEmail, subject, body) { IsBodyHtml = false };
            await client.SendMailAsync(message, ct);
            return new EmailSendResult(Sent: true, IsSandbox: false);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "SMTP delivery failed for recipient {Recipient}", toEmail);
            return new EmailSendResult(Sent: false, IsSandbox: false, "Không thể gửi email lúc này.");
        }
    }
}
