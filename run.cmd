@echo off
rem Starts the app in development mode at http://localhost:3001 using .tools\node from setup.cmd.
rem Extra arguments go to Next.js, for example: run.cmd -p 3002
cd /d "%~dp0"
if not exist ".tools\node\node.exe" (echo Run setup.cmd first. & pause & exit /b 1)
set "PATH=%~dp0.tools\node;%PATH%"
call npm.cmd run dev -- -p 3001 %*
