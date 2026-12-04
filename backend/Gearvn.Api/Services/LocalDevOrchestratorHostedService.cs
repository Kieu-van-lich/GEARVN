using System.Diagnostics;
using System.Net.Sockets;

namespace Gearvn.Api.Services;

public sealed class LocalDevOrchestratorHostedService : IHostedService, IDisposable
{
    private readonly IHostEnvironment _env;
    private readonly IConfiguration _config;
    private readonly ILogger<LocalDevOrchestratorHostedService> _logger;
    private readonly WindowsProcessJob _job = new();
    private readonly List<Process> _spawnedProcesses = [];
    private readonly object _procLock = new();
    private CancellationTokenSource? _cts;
    private Task? _orchestrationTask;
    private bool _disposed;

    public LocalDevOrchestratorHostedService(
        IHostEnvironment env,
        IConfiguration config,
        ILogger<LocalDevOrchestratorHostedService> logger)
    {
        _env = env;
        _config = config;
        _logger = logger;
    }

    public Task StartAsync(CancellationToken cancellationToken)
    {
        var repoRoot = FindRepoRoot(_env.ContentRootPath);
        if (repoRoot is null)
        {
            _logger.LogWarning(
                "[LocalDev] Khong tim thay thu muc goc chua frontend/ va ai-service/ tu {Root}. Bo qua auto-launch.",
                _env.ContentRootPath);
            return Task.CompletedTask;
        }

        _cts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        _orchestrationTask = Task.Run(() => RunOrchestrationAsync(repoRoot, _cts.Token), _cts.Token);
        return Task.CompletedTask;
    }

    public async Task StopAsync(CancellationToken cancellationToken)
    {
        try
        {
            _cts?.Cancel();
            if (_orchestrationTask is not null)
            {
                await _orchestrationTask.WaitAsync(TimeSpan.FromSeconds(3), cancellationToken).ConfigureAwait(false);
            }
        }
        catch
        {
            // Expected during cancellation
        }
        finally
        {
            CleanupChildren();
        }
    }

    public void Dispose()
    {
        if (_disposed)
        {
            return;
        }

        _disposed = true;
        _cts?.Cancel();
        _cts?.Dispose();
        CleanupChildren();
    }

    private async Task RunOrchestrationAsync(string repoRoot, CancellationToken ct)
    {
        var section = _config.GetSection("LocalDevLauncher");
        var autoStartAi = section.GetValue("AutoStartAiService", true);
        var autoStartFrontend = section.GetValue("AutoStartFrontend", true);
        var autoOpenBrowser = section.GetValue("AutoOpenBrowser", true);
        var frontendUrl = section.GetValue<string>("FrontendUrl")?.Trim() is { Length: > 0 } configuredUrl
            ? configuredUrl.TrimEnd('/')
            : "http://localhost:3000";
        var aiPort = section.GetValue("AiServicePort", 7860);

        if (autoStartAi)
        {
            await EnsureAiServiceStartedAsync(repoRoot, aiPort, ct).ConfigureAwait(false);
        }

        var frontendPort = Uri.TryCreate(frontendUrl, UriKind.Absolute, out var feUri) && feUri.Port > 0
            ? feUri.Port
            : 3000;

        if (autoStartFrontend)
        {
            await EnsureFrontendStartedAsync(repoRoot, frontendUrl, frontendPort, ct).ConfigureAwait(false);
        }

        if (autoOpenBrowser && !ct.IsCancellationRequested)
        {
            await WaitAndOpenBrowserAsync(frontendUrl, ct).ConfigureAwait(false);
        }
    }

    private async Task EnsureAiServiceStartedAsync(string repoRoot, int port, CancellationToken ct)
    {
        if (await IsHttpOkAsync($"http://127.0.0.1:{port}/health", TimeSpan.FromMilliseconds(1500), ct).ConfigureAwait(false))
        {
            _logger.LogInformation("[AI-Service] Cong {Port} da san sang, tai su dung tien trinh hien tai.", port);
            return;
        }

        var aiDir = Path.Combine(repoRoot, "ai-service");
        var venvPython = Path.Combine(aiDir, ".venv", "Scripts", "python.exe");
        var pythonExe = File.Exists(venvPython) ? venvPython : "python";

        var psi = new ProcessStartInfo
        {
            FileName = pythonExe,
            Arguments = $"-m uvicorn app.main:app --host 127.0.0.1 --port {port}",
            WorkingDirectory = aiDir,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };

        if (SpawnAttachedProcess(psi, "AI-Service"))
        {
            _logger.LogInformation("[AI-Service] Dang khoi dong uvicorn tren 127.0.0.1:{Port}...", port);
        }
    }

    private async Task EnsureFrontendStartedAsync(string repoRoot, string frontendUrl, int port, CancellationToken ct)
    {
        if (await IsPortOpenAsync("127.0.0.1", port, ct).ConfigureAwait(false) ||
            await IsHttpOkAsync(frontendUrl, TimeSpan.FromMilliseconds(1200), ct).ConfigureAwait(false))
        {
            _logger.LogInformation("[Frontend] Cong {Port} da lang nghe, tai su dung server hien tai.", port);
            return;
        }

        var frontendDir = Path.Combine(repoRoot, "frontend");
        var isWindows = OperatingSystem.IsWindows();
        var psi = new ProcessStartInfo
        {
            FileName = isWindows ? "cmd.exe" : "npm",
            Arguments = isWindows
                ? $"/c npm.cmd run dev -- --port {port}"
                : $"run dev -- --port {port}",
            WorkingDirectory = frontendDir,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        psi.Environment["NEXT_PUBLIC_API_URL"] = "http://localhost:5015";

        if (SpawnAttachedProcess(psi, "Frontend"))
        {
            _logger.LogInformation("[Frontend] Dang khoi dong Next.js dev server tai {Url}...", frontendUrl);
        }
    }

    private async Task WaitAndOpenBrowserAsync(string frontendUrl, CancellationToken ct)
    {
        using var client = new HttpClient { Timeout = TimeSpan.FromSeconds(2) };
        var deadline = DateTime.UtcNow.AddSeconds(45);

        while (DateTime.UtcNow < deadline && !ct.IsCancellationRequested)
        {
            try
            {
                using var resp = await client.GetAsync(frontendUrl, ct).ConfigureAwait(false);
                if ((int)resp.StatusCode < 500)
                {
                    _logger.LogInformation("[LocalDev] Da san sang! Mo trinh duyet tai {Url}", frontendUrl);
                    Process.Start(new ProcessStartInfo(frontendUrl) { UseShellExecute = true });
                    return;
                }
            }
            catch
            {
                // Still warming up
            }

            try
            {
                await Task.Delay(500, ct).ConfigureAwait(false);
            }
            catch (OperationCanceledException)
            {
                return;
            }
        }

        _logger.LogWarning("[LocalDev] Het thoi gian cho Frontend tai {Url} de tu mo trinh duyet.", frontendUrl);
    }

    private bool SpawnAttachedProcess(ProcessStartInfo psi, string logPrefix)
    {
        try
        {
            var proc = new Process { StartInfo = psi, EnableRaisingEvents = true };
            proc.OutputDataReceived += (_, e) =>
            {
                if (!string.IsNullOrWhiteSpace(e.Data))
                {
                    _logger.LogInformation("[{Prefix}] {Line}", logPrefix, e.Data);
                }
            };
            proc.ErrorDataReceived += (_, e) =>
            {
                if (!string.IsNullOrWhiteSpace(e.Data))
                {
                    _logger.LogInformation("[{Prefix}] {Line}", logPrefix, e.Data);
                }
            };

            if (!proc.Start())
            {
                proc.Dispose();
                return false;
            }

            proc.BeginOutputReadLine();
            proc.BeginErrorReadLine();
            _job.TryAssignProcess(proc);

            lock (_procLock)
            {
                _spawnedProcesses.Add(proc);
            }
            return true;
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "[{Prefix}] Khong the khoi chay tien trinh con.", logPrefix);
            return false;
        }
    }

    private void CleanupChildren()
    {
        lock (_procLock)
        {
            foreach (var proc in _spawnedProcesses)
            {
                try
                {
                    if (!proc.HasExited)
                    {
                        proc.Kill(entireProcessTree: true);
                    }
                }
                catch
                {
                    // Ignore already exited processes
                }
                finally
                {
                    proc.Dispose();
                }
            }
            _spawnedProcesses.Clear();
        }

        _job.Dispose();
    }

    private static string? FindRepoRoot(string startPath)
    {
        var current = new DirectoryInfo(startPath);
        while (current is not null)
        {
            if (Directory.Exists(Path.Combine(current.FullName, "frontend")) &&
                Directory.Exists(Path.Combine(current.FullName, "ai-service")))
            {
                return current.FullName;
            }
            current = current.Parent;
        }
        return null;
    }

    private static async Task<bool> IsHttpOkAsync(string url, TimeSpan timeout, CancellationToken ct)
    {
        try
        {
            using var client = new HttpClient { Timeout = timeout };
            using var resp = await client.GetAsync(url, ct).ConfigureAwait(false);
            return resp.IsSuccessStatusCode;
        }
        catch
        {
            return false;
        }
    }

    private static async Task<bool> IsPortOpenAsync(string host, int port, CancellationToken ct)
    {
        try
        {
            using var tcp = new TcpClient();
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeoutCts.CancelAfter(TimeSpan.FromMilliseconds(400));
            await tcp.ConnectAsync(host, port, timeoutCts.Token).ConfigureAwait(false);
            return tcp.Connected;
        }
        catch
        {
            return false;
        }
    }
}
