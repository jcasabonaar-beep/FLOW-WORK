@echo off
chcp 65001 >nul
title Salvora Studio
cd /d "%~dp0"
node tools\prep-chrome.js
timeout /t 1 >nul
start "" http://localhost:4100
node server.js
pause
