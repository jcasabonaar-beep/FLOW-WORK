@echo off
chcp 65001 >nul
title Salvora Studio (no cierres esta ventana)
cd /d "%~dp0"
set SALVORA_LOOP=1
node tools\prep-chrome.js >nul
if not defined SALVORA_RESTART start "" /min cmd /c "timeout /t 4 >nul & start "" http://localhost:4100"
:loop
node server.js
if %errorlevel%==75 (
  echo.
  echo   Reiniciando para aplicar la actualizacion...
  goto loop
)
pause
