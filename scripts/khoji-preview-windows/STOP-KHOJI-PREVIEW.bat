@echo off
setlocal
title Khoji preview
cd /d "%~dp0"
set "NODE="
for /f "delims=" %%I in ('where node 2^>nul') do if not defined NODE set "NODE=%%I"
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE goto nonode
"%NODE%" "tools\stop.cjs"
timeout /t 4 >nul
exit /b 0

:nonode
echo  Node.js was not found, so the preview cannot be running.
pause
exit /b 1
