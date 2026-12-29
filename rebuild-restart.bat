@echo off
setlocal
title Pip Studio - rebuild and restart
cd /d "%~dp0"

echo.
echo  [1/4] Checking Docker...
docker info >nul 2>&1
if not errorlevel 1 goto build
echo        Docker is not running. Starting Docker Desktop, please wait...
docker desktop start --detach >nul 2>&1
set /a tries=0
:waitdocker
ping -n 4 127.0.0.1 >nul
docker info >nul 2>&1
if not errorlevel 1 goto build
set /a tries+=1
if %tries% lss 40 goto waitdocker
echo.
echo  PROBLEM: Docker did not start. Open Docker Desktop, then run this again.
goto failed

:build
echo  [2/4] Building... (the current version keeps running)
docker compose build --quiet
if errorlevel 1 (
  echo.
  echo  PROBLEM: The build failed. Your current version was not changed.
  goto failed
)

echo  [3/4] Restarting...
docker compose up -d --force-recreate
if errorlevel 1 (
  echo.
  echo  PROBLEM: The restart failed. The message above says why.
  goto failed
)

echo  [4/4] Waiting for the dashboard...
set /a tries=0
:waitapp
curl -sf -m 2 http://localhost:8500/api/hello >nul 2>&1
if not errorlevel 1 goto ready
ping -n 2 127.0.0.1 >nul
set /a tries+=1
if %tries% lss 30 goto waitapp
echo.
echo  PROBLEM: The dashboard did not answer. Its last messages:
docker compose logs --no-log-prefix --tail 15
goto failed

:ready
echo.
echo  DONE. Pip Studio is running at http://localhost:8500
curl -s -m 3 -o nul http://127.0.0.1:8188/queue
if errorlevel 1 echo  NOTE: ComfyUI is not open. Jobs will wait in line until you start it.
echo.
pause
exit /b 0

:failed
echo.
pause
exit /b 1
