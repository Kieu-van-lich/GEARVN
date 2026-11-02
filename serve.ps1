param(
  [int]$Port = 8899,
  [string]$Root = $PSScriptRoot,
  [switch]$OpenBrowser
)

$listener = $null
for ($tryPort = $Port; $tryPort -lt ($Port + 20); $tryPort++) {
  try {
    $endpoint = New-Object System.Net.IPEndPoint([System.Net.IPAddress]::Loopback, $tryPort)
    $candidateListener = New-Object System.Net.Sockets.TcpListener($endpoint)
    $candidateListener.Start()
    $listener = $candidateListener
    $Port = $tryPort
    break
  } catch {
    continue
  }
}

if (-not $listener) {
  Write-Error "Could not bind to a free local port."
  exit 1
}

$url = "http://127.0.0.1:$Port/"
Write-Host "SONANCE ARC-01 Three.js Storefront running at $url" -ForegroundColor Cyan
Write-Host "Press Ctrl+C to stop the server." -ForegroundColor DarkGray

if ($OpenBrowser) {
  Start-Process $url
}

$mimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".jpg"  = "image/jpeg"
  ".jpeg" = "image/jpeg"
  ".png"  = "image/png"
  ".svg"  = "image/svg+xml"
  ".ico"  = "image/x-icon"
}

try {
  while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
      $stream = $client.GetStream()
      $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII, $false, 1024, $true)
      $requestLine = $reader.ReadLine()

      while ($true) {
        $headerLine = $reader.ReadLine()
        if ([string]::IsNullOrEmpty($headerLine)) { break }
      }

      if (-not [string]::IsNullOrEmpty($requestLine)) {
        $parts = $requestLine.Split(' ')
        $rawPath = if ($parts.Length -ge 2) { $parts[1].Split('?')[0] } else { "/" }
        $relPath = [System.Uri]::UnescapeDataString($rawPath).TrimStart('/')
        if ([string]::IsNullOrWhiteSpace($relPath)) { $relPath = "index.html" }

        $fullRoot = [System.IO.Path]::GetFullPath($Root)
        $candidate = [System.IO.Path]::GetFullPath((Join-Path $fullRoot ($relPath -replace '/', '\')))

        if (-not $candidate.StartsWith($fullRoot, [System.StringComparison]::OrdinalIgnoreCase)) {
          $candidate = Join-Path $fullRoot "index.html"
        }
        if (-not (Test-Path $candidate -PathType Leaf)) {
          if ([string]::IsNullOrEmpty([System.IO.Path]::GetExtension($candidate))) {
            $candidate = Join-Path $fullRoot "index.html"
          }
        }

        if (Test-Path $candidate -PathType Leaf) {
          $ext = [System.IO.Path]::GetExtension($candidate).ToLowerInvariant()
          $contentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }
          $body = [System.IO.File]::ReadAllBytes($candidate)
          $headerText = "HTTP/1.1 200 OK`r`nContent-Type: $contentType`r`nContent-Length: $($body.Length)`r`nConnection: close`r`nCache-Control: no-cache`r`n`r`n"
          $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($headerText)
          $stream.Write($headerBytes, 0, $headerBytes.Length)
          $stream.Write($body, 0, $body.Length)
        } else {
          $notFound = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
          $headerText = "HTTP/1.1 404 Not Found`r`nContent-Type: text/plain`r`nContent-Length: $($notFound.Length)`r`nConnection: close`r`n`r`n"
          $headerBytes = [System.Text.Encoding]::ASCII.GetBytes($headerText)
          $stream.Write($headerBytes, 0, $headerBytes.Length)
          $stream.Write($notFound, 0, $notFound.Length)
        }
      }
    } catch {
      # Ignore transient client disconnects
    } finally {
      $client.Close()
    }
  }
} finally {
  $listener.Stop()
}
