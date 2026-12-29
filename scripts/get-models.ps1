# Downloads the model files in config/models.json that are not here yet. -List only shows them. -Yes does not ask.
param([switch]$List, [switch]$Yes)
. (Join-Path $PSScriptRoot 'paths.ps1')
if (-not (Test-Path $modelsFolder)) { Write-Host "  PROBLEM: The ComfyUI model folder was not found: $modelsFolder"; exit 1 }
$all = (Get-Content (Join-Path $root 'config\models.json') -Raw -Encoding UTF8 | ConvertFrom-Json).PSObject.Properties
$todo = @(); $bytes = 0; $locked = @()
# Some makers ask you to accept their terms first. A Hugging Face token in .env then opens those files.
$token = if (Test-Path $envFile) { Get-Content $envFile | ForEach-Object { if ($_ -match '^\s*HF_TOKEN\s*=\s*(\S+)') { $Matches[1] } } | Select-Object -First 1 }
$sign = if ($token) { @('-H', "Authorization: Bearer $token") } else { @() }
foreach ($p in $all) {
  $m = $p.Value; $to = Join-Path $modelsFolder (Join-Path $m.folder $m.file)
  if (Test-Path $to) { continue }
  if (-not $m.url) { Write-Host "  $($m.file): no download address in config/models.json. Add it yourself to $($m.folder)."; continue }
  # Hugging Face tells the size and checksum of each file before it is downloaded.
  $head = (& curl.exe -sIL -m 60 @sign $m.url) -join "`n"
  if ($head -match '(?im)^HTTP/\S+ 40[13]') { $locked += $m; continue }
  $size = if ($head -match '(?im)^x-linked-size:\s*(\d+)') { [long]$Matches[1] } else { 0 }
  $sum = if ($head -match '(?im)^x-linked-etag:\s*"?([0-9a-f]{64})') { $Matches[1] } else { $null }
  $todo += [pscustomobject]@{ To = $to; Url = $m.url; File = $m.file; Size = $size; Sum = $sum }; $bytes += $size
}
if ($locked) {
  Write-Host "`n  These need a free Hugging Face account, because their maker asks you to accept the terms first:"
  $locked | ForEach-Object { Write-Host "    $($_.file)`n      $(($_.url -split '/resolve/')[0])" }
  Write-Host '  Sign in, open each page and accept. Then make a "read" token at https://huggingface.co/settings/tokens,'
  Write-Host "  add the line HF_TOKEN=your-token to .env, and run get-models.bat again.`n"
}
if (-not $todo) { if (-not $locked) { Write-Host '  All model files are here.' }; exit 0 }
Write-Host "  Missing: $($todo.Count) files, about $([math]::Round($bytes / 1e9)) GB"
$todo | ForEach-Object { Write-Host ("    {0,6:N1} GB  {1}" -f ($_.Size / 1e9), $_.File) }
if ($List) { exit 0 }
$free = (Get-PSDrive ([IO.Path]::GetPathRoot($modelsFolder).Substring(0, 1))).Free
if ($free -lt $bytes + 10e9) { Write-Host "  PROBLEM: Only $([math]::Round($free / 1e9)) GB is free on this drive."; exit 1 }
if (-not $Yes -and (Read-Host '  Download them now? You can stop and carry on later. (y/n)') -notmatch '^y') { exit 0 }
$bad = 0
foreach ($t in $todo) {
  Write-Host "`n  Getting $($t.File)"
  New-Item -ItemType Directory -Force (Split-Path $t.To) | Out-Null
  $part = "$($t.To).part"   # ComfyUI never sees a half-finished file
  $have = if (Test-Path $part) { (Get-Item $part).Length } else { 0 }
  if (-not $t.Size -or $have -lt $t.Size) {
    & curl.exe -L --fail --retry 20 --retry-all-errors --retry-delay 5 @sign -C - -o $part $t.Url
    if ($LASTEXITCODE -ne 0) { Write-Host "  PROBLEM: This one did not finish. Run this again to carry on."; $bad++; continue }
  }
  if ($t.Sum -and (Get-FileHash $part -Algorithm SHA256).Hash -ne $t.Sum) { Remove-Item $part; Write-Host '  PROBLEM: The file arrived damaged and was removed. Run this again.'; $bad++; continue }
  Move-Item $part $t.To
}
if ($bad) { exit 1 }
Write-Host "`n  DONE.$(if ($locked) { ' The files listed at the top still need your Hugging Face token.' } else { ' All model files are here.' })"
