@echo off
title OwnFrame - set up the Telugu voice
cd /d "%~dp0"
echo.
echo  This sets up the free Telugu voice, Maya 2. It downloads about 8 GB.
echo.
pause
wsl -d Ubuntu -- true >nul 2>&1
if errorlevel 1 (
  echo  Ubuntu is missing. Installing it now. If it asks, choose a name and password, then type exit.
  wsl --install -d Ubuntu
  echo  If Windows asks for a restart, restart and run this file again.
)
for /f "delims=" %%p in ('wsl -d Ubuntu -- wslpath -a "%cd:\=/%/voice/setup.sh"') do wsl -d Ubuntu -- bash "%%p"
if errorlevel 1 (echo  PROBLEM: That did not finish. Run this file again.) else (echo  DONE. Now run start-ownframe.bat.)
echo.
pause
