@echo off
title OwnFrame - stop
cd /d "%~dp0"
echo.
echo  Stopping the dashboard...
docker compose stop
echo  Stopping the picture engine...
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\engine.ps1 stop
echo.
echo  DONE. OwnFrame is off.
echo.
pause
