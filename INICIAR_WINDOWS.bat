@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Instala Node.js 20 o superior desde https://nodejs.org/ y vuelve a abrir este archivo.
  pause
  exit /b 1
)
echo Iniciando Leyva ^& Cie...
echo Abre http://localhost:3000/admin.html en tu navegador.
node server.js
pause
