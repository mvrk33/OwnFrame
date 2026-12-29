@echo off
title OwnFrame - install
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install.ps1 %*
if errorlevel 1 goto end
if /i "%~1"=="-Check" goto end
call start-ownframe.bat
exit /b
:end
echo.
pause
