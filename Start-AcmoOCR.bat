@echo off
setlocal enabledelayedexpansion
title AcmoOCR Server with Ollama Support
color 0A
echo ===================================================
echo           AcmoOCR - Smart Bengali ^& English OCR
echo           with Ollama AI Vision Integration
echo ===================================================
echo.

:: Free port 5000 if already occupied by an old instance
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr :5000 ^| findstr LISTENING') do (
    echo [INFO] Closing old server on port 5000 (PID: %%a)...
    taskkill /F /PID %%a >nul 2>&1
    timeout /t 1 /nobreak >nul
)

echo Starting local web server on http://localhost:5000...
start http://localhost:5000
node server.js
pause
