@echo off
setlocal enabledelayedexpansion

set "WORKSPACE_ROOT=%~dp0..\.."
pushd "%WORKSPACE_ROOT%"
set "WORKSPACE_ROOT=%CD%"
popd
set "ELECTRON_DIR=%WORKSPACE_ROOT%\centronis-local"

echo ============================================
echo   Centronis Server - Build (Windows)
echo ============================================
echo.

:: 1. Build frontend
echo [1/3] Building frontend...
cd /d "%WORKSPACE_ROOT%\school-frontend-v2"
if errorlevel 1 (
    echo ERROR: No se encontro school-frontend-v2
    exit /b 1
)
call npm ci
if errorlevel 1 (
    echo ERROR: npm ci fallo en frontend
    exit /b 1
)
call npm run build
if errorlevel 1 (
    echo ERROR: Build de frontend fallo
    exit /b 1
)
echo   Frontend built successfully.
echo.

:: 2. Install backend production dependencies
echo [2/3] Preparing backend (production deps only)...
cd /d "%WORKSPACE_ROOT%\school-api"
if exist node_modules (
    rmdir /s /q node_modules
)
call npm ci --omit=dev
if errorlevel 1 (
    echo ERROR: npm ci fallo en backend
    exit /b 1
)
echo   Backend dependencies installed.
echo.

:: 3. Install Electron deps and package
echo [3/3] Packaging application...
cd /d "%ELECTRON_DIR%"
call npm ci
if errorlevel 1 (
    echo ERROR: npm ci fallo en electron
    exit /b 1
)

set "TARGET=%~1"
if "%TARGET%"=="" set "TARGET=--win"

if "%TARGET%"=="--win" (
    call npx electron-builder --win
) else if "%TARGET%"=="--linux" (
    call npx electron-builder --linux
) else if "%TARGET%"=="--all" (
    call npx electron-builder --linux --win
) else (
    call npx electron-builder --win
)

if errorlevel 1 (
    echo ERROR: electron-builder fallo
    exit /b 1
)

echo.
echo ============================================
echo   Build complete!
echo ============================================
echo.
echo Installers:
dir /b "%ELECTRON_DIR%\release\*.exe" 2>nul
dir /b "%ELECTRON_DIR%\release\*.AppImage" 2>nul
dir /b "%ELECTRON_DIR%\release\*.deb" 2>nul
echo.

:: Restore school-api dev deps for development
echo Restoring school-api dev dependencies...
cd /d "%WORKSPACE_ROOT%\school-api"
call npm install
echo Done.

endlocal
