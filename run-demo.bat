@echo off
rem Klik dua kali untuk menjalankan MyRuang (demo). Opsi: run-demo.bat -Reset | -NoReset | -NoBrowser
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0run-demo.ps1" %*
echo.
pause
