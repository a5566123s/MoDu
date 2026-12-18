@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0Add-RightClick-Menu.ps1" -Quiet
if not exist "%~dp0README.md" (
    echo README.md not found.
    pause
    exit /b 1
)
rundll32.exe shell32.dll,OpenAs_RunDLL "%~dp0README.md"
endlocal
