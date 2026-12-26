@echo off
setlocal
title Khoji preview
cd /d "%~dp0"
if not exist "tools\start.cjs" goto unpacked
set "NODE="
for /f "delims=" %%I in ('where node 2^>nul') do if not defined NODE set "NODE=%%I"
if not defined NODE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE goto nonode
"%NODE%" "tools\start.cjs"
if errorlevel 1 goto failed
timeout /t 4 >nul
exit /b 0

:unpacked
echo.
echo  Some files are missing. Right-click the ZIP file, choose "Extract All",
echo  then open the START file in the new folder.
echo.
pause
exit /b 1

:nonode
echo.
echo  Khoji needs Node.js, a free program, and it was not found on this computer.
echo  Get the LTS version from https://nodejs.org, install it, then open
echo  the START file again.
echo.
pause
exit /b 1

:failed
echo.
echo  The preview did not start. The reason is shown above.
echo  More detail is in the log files in the "private" folder.
echo.
pause
exit /b 1
