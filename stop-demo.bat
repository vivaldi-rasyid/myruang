@echo off
rem Klik dua kali untuk mematikan backend, dasbor admin, dan database MyRuang.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0run-demo.ps1" -Stop
echo.
pause
