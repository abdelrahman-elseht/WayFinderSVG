@echo off
rem Builds the production app and starts it at http://localhost:3001 (the kiosk mode).
rem Rebuilds every time so pulled code and changed settings are included.
cd /d "%~dp0"
if not exist ".tools\node\node.exe" (echo Run setup.cmd first. & pause & exit /b 1)
set "PATH=%~dp0.tools\node;%PATH%"
call npm.cmd run build || (echo Build failed. Read the message above. & pause & exit /b 1)
call npm.cmd start -- -p 3001 %*
