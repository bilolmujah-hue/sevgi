@echo off
setlocal EnableExtensions
cd /d "%~dp0" || exit /b 1
set "PYTHONUTF8=1"
set "UV_CONCURRENT_INSTALLS=1"
set "UV_CONCURRENT_BUILDS=1"
set "npm_config_jobs=1"
where uv >nul 2>&1
if errorlevel 1 goto :python
if not exist ".venv\Scripts\python.exe" uv venv --no-python-downloads --python 3.12 .venv
if not exist ".venv\Scripts\python.exe" goto :err
uv pip install --python .venv\Scripts\python.exe -r requirements.txt httpx || goto :err
goto :web
:python
if not exist ".venv\Scripts\python.exe" python -m venv .venv
if not exist ".venv\Scripts\python.exe" goto :err
.venv\Scripts\python.exe -m pip install -r requirements.txt httpx || goto :err
:web
call npm.cmd --prefix game install --no-audit --no-fund --no-save || goto :err
call npm.cmd --prefix tests install --no-audit --no-fund --no-save --package-lock=false playwright-core@1.66.1 || goto :err
echo Tayyor. START_GAME.bat bilan o'yinni oching.
pause
exit /b 0
:err
echo Xatolik. Yuqoridagi xabarni tekshiring.
pause
exit /b 1
