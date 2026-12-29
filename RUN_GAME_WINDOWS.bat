@echo off
title Santa 2027 - 3D Winter Village
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8000
  node server.js
  exit /b
)
where py >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8000
  py -m http.server 8000
  exit /b
)
where python >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8000
  python -m http.server 8000
  exit /b
)
echo Node.js yoki Python topilmadi. Iltimos Node.js yoki Python 3 o'rnating.
pause
