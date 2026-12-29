# Sets up Pip Studio on a new computer. Safe to run again: it only does what is still missing. -Check changes nothing.
param([switch]$Check)
. (Join-Path $PSScriptRoot 'paths.ps1')
$waiting = $false
function Confirm-Step($question) { (Read-Host "        $question (y/n)") -match '^y' }
function Install-App($name, $id, $here) {
  if (& $here) { Write-Host "        $name is installed."; return }
  if ($Check) { Write-Host "        $name is MISSING."; $script:waiting = $true; return }
  if (Confirm-Step "$name is missing. Install it now?") { winget install --id $id -e --accept-source-agreements --accept-package-agreements }
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  if (-not (& $here)) { Write-Host "        $name is not ready yet."; $script:waiting = $true }
}

Write-Host "`n  [1/4] Graphics card"
$gpu = try { (& nvidia-smi --query-gpu=name,memory.total --format=csv,noheader) 2>$null } catch { $null }
if ($gpu) { Write-Host "        $gpu" } else { Write-Host '        No NVIDIA card was found. Pip Studio needs one with at least 8 GB.' }

Write-Host "`n  [2/4] Programs"
Install-App 'Docker Desktop' 'Docker.DockerDesktop' { [bool](Get-Command docker -ErrorAction SilentlyContinue) }
Install-App 'ComfyUI' 'Comfy.ComfyUI-Desktop' { Test-Path $py }
if ($waiting) {
  Write-Host "`n  Almost there:"
  Write-Host '   - Docker Desktop: restart the computer if it asks, then open it once and accept its terms.'
  Write-Host '   - ComfyUI: open it once, choose NVIDIA, let it finish setting up, then close it.'
  Write-Host "     If you chose another folder, put COMFY_FOLDER=that folder in the .env file."
  Write-Host '   Then run install.bat again.'
  exit 1
}

Write-Host "`n  [3/4] Settings"
if (Test-Path $envFile) { Write-Host '        .env is here.' }
elseif ($Check) { Write-Host '        .env is MISSING. It will be made from .env.example.' }
else { Copy-Item "$envFile.example" $envFile; Write-Host '        Made .env. Only this computer can open Pip Studio until you change PIP_BIND in it.' }

Write-Host "`n  [4/4] Model files"
& (Join-Path $PSScriptRoot 'get-models.ps1') -List:$Check
if ($Check) { exit 0 }
Write-Host "`n  DONE. Starting Pip Studio. Next time, use start-pip-studio.bat."
