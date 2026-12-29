# Runs ComfyUI's engine without its window. Used by the start and stop files.
param([ValidateSet('start','stop')][string]$Do = 'start')
. (Join-Path $PSScriptRoot 'paths.ps1')
$logs = Join-Path $root 'logs'; New-Item -ItemType Directory -Force $logs | Out-Null
$pidFile = Join-Path $logs 'engine.pid'
function Test-Engine { try { $null = Invoke-RestMethod 'http://127.0.0.1:8188/queue' -TimeoutSec 3; $true } catch { $false } }

if ($Do -eq 'start') {
  if (Test-Engine) { Write-Host '       The engine is already running.'; exit 0 }
  if (-not (Test-Path $py)) { Write-Host "       PROBLEM: ComfyUI was not found in $app"; exit 1 }
  $yaml = Join-Path $logs 'model-folders.yaml'
  $folders = Get-ChildItem (Join-Path $shared 'models') -Directory | ForEach-Object { "  '$($_.Name)': '$($_.Name)/'" }
  $text = "pip_studio:`n  base_path: '$($shared)\models'`n  is_default: true`n" + ($folders -join "`n") + "`n"
  [IO.File]::WriteAllText($yaml, $text)   # plain UTF-8, no marker at the start
  $a = '-s ComfyUI\main.py --listen 127.0.0.1 --port 8188 --disable-auto-launch --extra-model-paths-config "{0}" --input-directory "{1}\input" --output-directory "{1}\output"' -f $yaml, $shared
  $p = Start-Process $py -ArgumentList $a -WorkingDirectory $app -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logs 'engine.log') -RedirectStandardError (Join-Path $logs 'engine-errors.log')
  $p.Id | Set-Content $pidFile
  foreach ($i in 1..90) {
    if (Test-Engine) { Write-Host '       The engine is ready.'; exit 0 }
    if ($p.HasExited) { break }
    Start-Sleep 1
  }
  Write-Host '       PROBLEM: The engine did not start. Its last messages:'
  Get-Content (Join-Path $logs 'engine-errors.log') -Tail 12 -ErrorAction SilentlyContinue
  exit 1
}

# stop: only the engine started by the start file, never Comfy Desktop
$id = Get-Content $pidFile -ErrorAction SilentlyContinue
$proc = if ($id) { Get-CimInstance Win32_Process -Filter "ProcessId=$id" -ErrorAction SilentlyContinue }
if ($proc -and $proc.CommandLine -like '*model-folders.yaml*') { taskkill /PID $id /T /F | Out-Null; Write-Host '       The engine is stopped.' }
else { Write-Host '       The hidden engine was not running.' }
Remove-Item $pidFile -ErrorAction SilentlyContinue
exit 0
