@echo off
REM Double-click to start the LOCAL LearnSikhi preview (synthetic data, no production access).
cd /d "%~dp0"
node scripts\preview\start.cjs %*
echo.
echo Preview stopped. Press any key to close.
pause ^>nul
