
@echo off
title CRIPTON AI
cd /d "%~dp0"

echo.
echo  ====================================
echo          CRIPTON AI SYSTEM
echo  ====================================
echo.

echo Checking Ollama...

where ollama >nul 2>nul
if errorlevel 1 (
    echo Ollama was not found.
    pause
    exit /b 1
)

start "" ollama serve

timeout /t 3 /nobreak >nul

echo Starting CRIPTON...

start "" http://127.0.0.1:5000

py app.py

pause
