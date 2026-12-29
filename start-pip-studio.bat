@echo off
setlocal
title Pip Studio - start
cd /d "%~dp0"
echo.
echo  [1/3] Starting the picture engine (hidden)...
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\engine.ps1 start
if errorlevel 1 goto failed

echo  [2/3] Checking Docker...
docker info >nul 2>&1
if not errorlevel 1 goto app
echo        Starting Docker Desktop, please wait...
docker desktop start --detach >nul 2>&1
set /a tries=0
:waitdocker
ping -n 4 127.0.0.1 >nul
docker info >nul 2>&1
if not errorlevel 1 goto app
set /a tries+=1
if %tries% lss 40 goto waitdocker
echo        PROBLEM: Docker did not start. Open Docker Desktop, then run this again.
goto failed

:app
echo  [3/3] Starting the dashboard...
docker compose up -d
if errorlevel 1 goto failed
set /a tries=0
:waitapp
curl -sf -m 2 http://localhost:8500/api/hello >nul 2>&1
if not errorlevel 1 goto ready
ping -n 2 127.0.0.1 >nul
set /a tries+=1
if %tries% lss 30 goto waitapp
echo        PROBLEM: The dashboard did not answer. Its last messages:
docker compose logs --no-log-prefix --tail 15
goto failed

:ready
echo.
echo  DONE. Pip Studio is running at http://localhost:8500
echo  You can close this window. Use stop-pip-studio.bat to free up memory.
echo.
pause
exit /b 0

:failed
echo.
pause
exit /b 1
