@echo off
setlocal
cd /d "%~dp0"
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 22 or 24 from https://nodejs.org/ and try again.
  pause
  exit /b 1
)
echo Keep this window open. Open the address below in your browser.
node.exe play.mjs
pause
