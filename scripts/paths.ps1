# Where ComfyUI lives. Set COMFY_FOLDER in .env if yours is somewhere else.
$root = Split-Path $PSScriptRoot -Parent
$base = Join-Path $env:LOCALAPPDATA 'Comfy-Desktop'
$envFile = Join-Path $root '.env'
if (Test-Path $envFile) { foreach ($l in Get-Content $envFile) { if ($l -match '^\s*COMFY_FOLDER\s*=\s*(.+?)\s*$') { $base = $Matches[1].Trim('"') } } }
$app = Join-Path $base 'ComfyUI-Installs\ComfyUI'
$shared = Join-Path $base 'ComfyUI-Shared'
$modelsFolder = Join-Path $shared 'models'
$py = Join-Path $app 'ComfyUI\.venv\Scripts\python.exe'
