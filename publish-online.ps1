# =====================================================================
#  publish-online.ps1
#  يشغّل سيرفر اللعبة + نفق Cloudflare، ثم يحدّث servers.json بالرابط
#  الجديد ويرفعه على GitHub تلقائياً (أي زائر للموقع يدخل أونلاين مباشرة).
#  التشغيل:  powershell -ExecutionPolicy Bypass -File publish-online.ps1
# =====================================================================
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

$cloudflared = Join-Path $env:USERPROFILE 'tools\cloudflared.exe'
if (-not (Test-Path $cloudflared)) {
  Write-Host 'Cloudflared not found - downloading...'
  New-Item -ItemType Directory -Force -Path (Join-Path $env:USERPROFILE 'tools') | Out-Null
  Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile $cloudflared
}

Write-Host 'Starting game server on :8787 ...'
$listening = Get-NetTCPConnection -LocalPort 8787 -State Listen -ErrorAction SilentlyContinue
if (-not $listening) {
  $server = Start-Process node -ArgumentList 'server.js' -WorkingDirectory (Join-Path $root 'server') -PassThru -WindowStyle Hidden
} else {
  Write-Host 'Game server is already running on :8787 - reusing it.'
}

$log = Join-Path $env:TEMP 'cloudflared-sara.log'
Remove-Item $log -ErrorAction SilentlyContinue
Write-Host 'Starting Cloudflare tunnel ...'
$tunnel = Start-Process $cloudflared -ArgumentList 'tunnel', '--url', 'http://localhost:8787' -PassThru -RedirectStandardError $log -WindowStyle Hidden

$url = $null
for ($i = 0; $i -lt 40 -and -not $url; $i++) {
  Start-Sleep -Seconds 1
  if (Test-Path $log) {
    $m = Select-String -Path $log -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' -AllMatches -ErrorAction SilentlyContinue |
      ForEach-Object { $_.Matches.Value } | Select-Object -First 1
    if ($m) { $url = $m }
  }
}
if (-not $url) {
  Write-Host 'Could not detect the tunnel URL. Check the log:' $log
  exit 1
}
Write-Host ''
Write-Host '================ PUBLIC URL ================'
Write-Host $url
Write-Host '============================================'
Write-Host ''

# تحديث servers.json
$serversFile = Join-Path $root 'servers.json'
$servers = @()
if (Test-Path $serversFile) {
  try { $servers = @(Get-Content $serversFile -Raw | ConvertFrom-Json) } catch { $servers = @() }
}
$wsUrl = ($url -replace '^https', 'wss') + '/ws'
$entry = [pscustomobject]@{ name = 'السيرفر العام'; url = $wsUrl; status = ($url + '/status') }
$local = $servers | Where-Object { $_.name -like 'سيرفر جهازي*' }
$list = @($entry) + @($local)
$list | ConvertTo-Json -Depth 4 | Set-Content $serversFile -Encoding UTF8

# رفع التحديث
Write-Host 'Publishing the new URL to GitHub ...'
git add servers.json
git -c user.name="Sara Bot" -c user.email="sara@users.noreply.github.com" commit -m "chore: update public tunnel url" | Out-Null
git push | Out-Null
Write-Host 'Done! Anyone opening the site will join online automatically.'
Write-Host 'Keep this window open while players are connected (Ctrl+C to stop).'

Wait-Process -Id $tunnel.Id
