@echo off
setlocal EnableExtensions
cd /d "%~dp0" || exit /b 1
set "RAYON_NUM_THREADS=1"
set "UV_THREADPOOL_SIZE=1"
set "VITE_LOCAL_LOW="
set "VITE_DEV_LOGIN="
set "VITE_API_URL="
if /i "%~1"=="low" goto :local
if not exist "game\node_modules\n8ao" goto :local
call npm.cmd --prefix game run build
exit /b %errorlevel%
:local
node game\scripts\build-low.mjs
exit /b %errorlevel%
