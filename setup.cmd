@echo off
rem First-time setup: downloads Node.js into .tools\node, installs packages, prepares maps.
rem Needs only Git and an internet connection. See README.md "Set up on a new computer".
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\setup\setup.ps1"
if errorlevel 1 (echo. & echo Setup failed. Read the message above, then run setup.cmd again. & pause & exit /b 1)
pause
