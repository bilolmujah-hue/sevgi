@echo off
setlocal EnableExtensions
cd /d "%~dp0" || exit /b 1
set "PYTHONUTF8=1"
set "PY=python"
if exist ".venv\Scripts\python.exe" set "PY=.venv\Scripts\python.exe"
set "RESULT=0"
%PY% -m unittest discover -s tests -v || set "RESULT=1"
call BUILD.bat low || exit /b 1
set "GAME_DIST=game/dist-dev"
set "FOOD_ONLY="
set "SHOP_ONLY="
set "STAIRS_ONLY="
set "VIEW_ONLY="
set "LIFT_ONLY="
node tests\sim\a6.mjs || set "RESULT=1"
exit /b %RESULT%
