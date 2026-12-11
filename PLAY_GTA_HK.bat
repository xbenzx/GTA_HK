@echo off
cd /d "%~dp0"
echo Starting GTA Hong Kong Island WebGL server on http://localhost:8085/ ...
start "" powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-server.ps1" -Port 8085
timeout /t 2 /nobreak >nul
start "" "http://localhost:8085/"
