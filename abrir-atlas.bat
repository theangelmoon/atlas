@echo off
cd /d "%~dp0"
set "PATH=%ProgramFiles%\nodejs;%LOCALAPPDATA%\Programs\nodejs;%PATH%"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js nao foi encontrado. Instale em https://nodejs.org e tente novamente.
  pause
  exit /b 1
)

echo Iniciando o Atlas...
echo Nao feche esta janela preta enquanto estiver usando o Atlas.
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:5173"
call npm.cmd run dev
pause
