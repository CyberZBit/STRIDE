@echo off
cd /d "%~dp0"
node scripts\preview\build.cjs
if errorlevel 1 (
  pause
  exit /b 1
)
start "" "%~dp0dist\STRIDE.html"
