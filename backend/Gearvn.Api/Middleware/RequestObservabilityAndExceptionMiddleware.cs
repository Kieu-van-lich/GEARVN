using System.Diagnostics;
using System.Text.Json;
using Gearvn.Core.DTOs.Common;

namespace Gearvn.Api.Middleware;

public class RequestObservabilityAndExceptionMiddleware
{
    public const string CorrelationHeader = "X-Correlation-ID";
    private readonly RequestDelegate _next;
    private readonly ILogger<RequestObservabilityAndExceptionMiddleware> _logger;

    public RequestObservabilityAndExceptionMiddleware(
        RequestDelegate next,
        ILogger<RequestObservabilityAndExceptionMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        var correlationId = context.Request.Headers.TryGetValue(CorrelationHeader, out var incoming)
            && !string.IsNullOrWhiteSpace(incoming.FirstOrDefault())
            && incoming.FirstOrDefault()!.Length <= 64
            ? incoming.FirstOrDefault()!.Trim()
            : Guid.NewGuid().ToString("N");

        context.Items[CorrelationHeader] = correlationId;
        context.Response.OnStarting(() =>
        {
            context.Response.Headers[CorrelationHeader] = correlationId;
            return Task.CompletedTask;
        });

        var sw = Stopwatch.StartNew();
        try
        {
            await _next(context);
            sw.Stop();

            _logger.LogInformation(
                "HTTP {Method} {Path} responded {StatusCode} in {ElapsedMs}ms | CorrelationId={CorrelationId}",
                context.Request.Method,
                context.Request.Path.Value,
                context.Response.StatusCode,
                sw.ElapsedMilliseconds,
                correlationId);
        }
        catch (OperationCanceledException) when (context.RequestAborted.IsCancellationRequested)
        {
            sw.Stop();
            _logger.LogInformation(
                "HTTP {Method} {Path} aborted by client after {ElapsedMs}ms | CorrelationId={CorrelationId}",
                context.Request.Method,
                context.Request.Path.Value,
                sw.ElapsedMilliseconds,
                correlationId);
        }
        catch (Exception ex)
        {
            sw.Stop();
            _logger.LogError(
                ex,
                "Unhandled exception on {Method} {Path} after {ElapsedMs}ms | CorrelationId={CorrelationId}",
                context.Request.Method,
                context.Request.Path.Value,
                sw.ElapsedMilliseconds,
                correlationId);

            if (!context.Response.HasStarted)
            {
                context.Response.Clear();
                context.Response.StatusCode = StatusCodes.Status500InternalServerError;
                context.Response.ContentType = "application/json; charset=utf-8";
                context.Response.Headers[CorrelationHeader] = correlationId;

                var payload = new ApiErrorResponse
                {
                    Error = "Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau hoặc cung cấp mã tra cứu lỗi.",
                    ErrorCode = "INTERNAL_SERVER_ERROR",
                    CorrelationId = correlationId
                };

                await context.Response.WriteAsync(JsonSerializer.Serialize(payload, new JsonSerializerOptions(JsonSerializerDefaults.Web)));
            }
        }
    }
}
