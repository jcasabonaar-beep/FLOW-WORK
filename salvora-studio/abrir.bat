@echo off
chcp 65001 >nul
title Salvora Studio (no cierres esta ventana)
cd /d "%~dp0"
node tools\prep-chrome.js >nul
start "" /min cmd /c "timeout /t 4 >nul & start "" http://localhost:4100"
node server.js
pause
