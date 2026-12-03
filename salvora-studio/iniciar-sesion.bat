@echo off
chcp 65001 >nul
title Salvora Studio - Iniciar sesion
cd /d "%~dp0"
echo.
echo  Se abre un Chrome por avatar (Emily, Loretta...). En cada uno inicia sesion TU en:
echo    1. Google Flow (la cuenta de Google de Flow)
echo    2. Instagram de ese avatar
echo    3. Facebook de ese avatar
echo  Solo hace falta la primera vez (o si se cierra la sesion).
echo.
node tools\open-chromes.js
pause
