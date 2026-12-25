@echo off
setlocal EnableExtensions
cd /d "%~dp0" || exit /b 1
call BUILD.bat low || goto :err
echo O'yinni yopish uchun bu oynada Ctrl+C bosing.
node game\scripts\local.mjs || goto :err
exit /b 0
:err
echo Xatolik. INSTALL.bat va README_UZ.md ni tekshiring.
pause
exit /b 1
