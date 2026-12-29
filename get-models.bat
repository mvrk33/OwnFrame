@echo off
title Pip Studio - get model files
cd /d "%~dp0"
echo.
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\get-models.ps1
echo.
pause
