@echo off
cd /d "%~dp0"
call npx webpack > "%~dp0build.log" 2>&1
echo BUILD_EXIT=%ERRORLEVEL% >> "%~dp0build.log"
