@echo off
setlocal enabledelayedexpansion
title AcmoOCR Installer Builder
color 0B
echo ===================================================
echo          AcmoOCR - Building Windows EXE Files
echo ===================================================
echo.

set CSC=C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe

if not exist "%CSC%" (
    echo [ERROR] csc.exe not found at %CSC%
    exit /b 1
)

echo [1/3] Compiling AcmoOCR.exe (Standalone Windows Desktop Launcher)...
"%CSC%" /target:winexe /optimize+ /platform:anycpu /win32icon:app.ico /out:AcmoOCR.exe build_installer\Launcher.cs build_installer\AssemblyInfo.cs
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] AcmoOCR.exe build failed!
    exit /b 1
)

echo [2/3] Compiling Uninstall.exe into build_installer folder...
"%CSC%" /target:winexe /optimize+ /platform:anycpu /win32icon:app.ico /out:build_installer\Uninstall.exe build_installer\Uninstall.cs build_installer\AssemblyInfo.cs
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Uninstall.exe build failed!
    exit /b 1
)

echo [3/3] Compiling AcmoOCR-Setup.exe (Self-Extracting Setup Wizard)...
"%CSC%" /target:winexe /optimize+ /platform:anycpu /win32icon:app.ico ^
    /out:AcmoOCR-Setup.exe ^
    /resource:AcmoOCR.exe,AcmoOCR.exe ^
    /resource:server.js,server.js ^
    /resource:index.html,index.html ^
    /resource:style.css,style.css ^
    /resource:app.js,app.js ^
    /resource:easyocr_worker.py,easyocr_worker.py ^
    /resource:app.ico,app.ico ^
    /resource:Icon.png,Icon.png ^
    /resource:Start-AcmoOCR.bat,Start-AcmoOCR.bat ^
    /resource:build_installer\Uninstall.exe,Uninstall.exe ^
    /resource:README.md,README.md ^
    /resource:LICENSE,LICENSE ^
    build_installer\Installer.cs ^
    build_installer\AssemblyInfo.cs

if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] AcmoOCR-Setup.exe build failed!
    exit /b 1
)

echo.
echo ===================================================
echo  [SUCCESS] All files built successfully!
echo   - AcmoOCR.exe        (Standalone Desktop Launcher)
echo   - AcmoOCR-Setup.exe  (Windows Installer Wizard)
echo ===================================================
