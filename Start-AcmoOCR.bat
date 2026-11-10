@echo off
title AcmoOCR Server with Ollama Support
color 0A
echo ===================================================
echo           AcmoOCR - Smart Bengali & English OCR
echo           with Ollama AI Vision Integration
echo ===================================================
echo.
echo Starting local web server on http://localhost:5000...
start http://localhost:5000
node server.js
pause
