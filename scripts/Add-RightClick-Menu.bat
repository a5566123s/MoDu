@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Add-RightClick-Menu.ps1"
if errorlevel 1 pause
endlocal
