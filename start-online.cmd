@echo off
title Sara Online Server
cd /d %~dp0

echo Starting game server...
start "Sara Game Server" cmd /c "cd server && if not exist node_modules (call npm install) && node server.js"

timeout /t 2 >nul

echo.
echo Opening public tunnel via Cloudflare (no account needed)...
echo Share the https://....trycloudflare.com link that appears below.
echo.
if not exist "%USERPROFILE%\tools\cloudflared.exe" (
  echo cloudflared not found. Downloading...
  if not exist "%USERPROFILE%\tools" mkdir "%USERPROFILE%\tools"
  powershell -Command "Invoke-WebRequest -Uri 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile '%USERPROFILE%\tools\cloudflared.exe'"
)

"%USERPROFILE%\tools\cloudflared.exe" tunnel --url http://localhost:8787
