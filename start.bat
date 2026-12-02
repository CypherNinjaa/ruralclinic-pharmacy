@echo off
title RuralClinic Pharmacy
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org then run this again.
  start "" https://nodejs.org
  pause
  exit /b 1
)

node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=5)?0:1)"
if errorlevel 1 (
  echo Node.js 22.5 or newer is required. Update it from https://nodejs.org
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installing packages, first run only...
  call npm install
  if errorlevel 1 ( pause & exit /b 1 )
)

echo Starting... the app opens in your browser. Close this window to stop it.
call npm start
pause
