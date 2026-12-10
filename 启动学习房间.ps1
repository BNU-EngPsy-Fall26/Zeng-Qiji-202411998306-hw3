param([string]$PythonPath = $env:SHIN_PYTHON)
$ErrorActionPreference = 'Stop'
$Workspace = $PSScriptRoot
if (-not $PythonPath) { $PythonPath = Join-Path $env:LOCALAPPDATA 'Programs/Python/Python310/python.exe' }
if (-not (Test-Path -LiteralPath $PythonPath)) { throw 'Python 3.10 not found. Pass -PythonPath with the Python 3.10 executable.' }
$Version = & $PythonPath -c 'import sys; print(sys.version.split()[0])'
if (-not $Version.StartsWith('3.10.')) { throw 'The installed voice runtime requires Python 3.10.' }
$Logs = Join-Path $Workspace 'work/voice/edit/logs'
New-Item -ItemType Directory -Force -Path $Logs | Out-Null
function Read-VoiceHealth {
    try { return Invoke-RestMethod -Uri 'http://127.0.0.1:8766/health' -TimeoutSec 2 } catch { return $null }
}
$Health = Read-VoiceHealth
if ($Health -and $Health.voice -ne 'shin-reference-v1') { throw 'Port 8766 belongs to another service. No process was stopped.' }
if (-not $Health) {
    $VoiceScript = Join-Path $Workspace 'voice/server.py'
    $RunTag = Get-Date -Format 'yyyyMMdd-HHmmss'
    Start-Process -FilePath $PythonPath -ArgumentList @('-u', ('"{0}"' -f $VoiceScript)) -WorkingDirectory $Workspace -WindowStyle Hidden -RedirectStandardOutput (Join-Path $Logs ($RunTag + '-voice.out.log')) -RedirectStandardError (Join-Path $Logs ($RunTag + '-voice.err.log')) | Out-Null
}
$WebReady = $false
try {
    $Page = Invoke-WebRequest -Uri 'http://127.0.0.1:8765/' -TimeoutSec 2 -UseBasicParsing
    if ($Page.Content -notmatch 'voice-sample') { throw 'Port 8765 belongs to another service.' }
    $WebReady = $true
} catch {
    if ($_.Exception.Message -like '*belongs to another service*') { throw }
}
if (-not $WebReady) {
    $WebRoot = Join-Path $Workspace 'prototype'
    $RunTag = Get-Date -Format 'yyyyMMdd-HHmmss'
    Start-Process -FilePath $PythonPath -ArgumentList @('-m', 'http.server', '8765', '--bind', '127.0.0.1', '--directory', ('"{0}"' -f $WebRoot)) -WorkingDirectory $Workspace -WindowStyle Hidden -RedirectStandardOutput (Join-Path $Logs ($RunTag + '-web.out.log')) -RedirectStandardError (Join-Path $Logs ($RunTag + '-web.err.log')) | Out-Null
}
Write-Host 'Loading local voice model...'
$Deadline = (Get-Date).AddSeconds(90)
do {
    $Health = Read-VoiceHealth
    if ($Health -and $Health.error) { throw ('Voice startup failed: ' + $Health.error) }
    if ($Health -and $Health.ready) { break }
    Start-Sleep -Milliseconds 500
} while ((Get-Date) -lt $Deadline)
if (-not $Health -or -not $Health.ready) { throw ('Voice model is not ready. Check logs: ' + $Logs) }
Write-Host 'Study room is ready: http://127.0.0.1:8765/'
Write-Host 'First-time speech generation takes time. Repeated sentences use the local cache.'
