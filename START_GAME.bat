@echo off
setlocal EnableExtensions
title Typathon Launcher
cd /d "%~dp0"
set "RUNTIME=%LOCALAPPDATA%\Typathon\node"

call :node_ok
if not errorlevel 1 goto launch
set "PATH=%RUNTIME%;%PATH%"
call :node_ok
if not errorlevel 1 goto launch
powershell -NoProfile -ExecutionPolicy Bypass -File "scripts\install-node.ps1"
call :node_ok
if not errorlevel 1 goto launch
echo Could not set up Node.js. Check your internet connection and run this again.
pause
exit /b 1

:node_ok
where node >nul 2>nul || exit /b 1
where npm >nul 2>nul || exit /b 1
node scripts\check-node.cjs
exit /b %errorlevel%

:launch
rem Keep this on one line: an update may replace this file while the game runs.
node scripts\launch.mjs || pause & exit /b
