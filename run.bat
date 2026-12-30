@echo off
rem Double-click to start PagerLite and open the dashboard.
cd /d "%~dp0"

docker info >nul 2>&1
if errorlevel 1 (
    echo Docker is not running. Start Docker Desktop, wait until it says "running", then try again.
    pause
    exit /b 1
)

if not exist .env copy .env.example .env >nul

echo Starting PagerLite. The first time takes a few minutes...
docker compose up -d --build --wait
if errorlevel 1 (
    echo Something did not start. The messages above say what.
    pause
    exit /b 1
)

start http://localhost:4100
echo.
echo PagerLite is running at http://localhost:4100
echo Press any key to stop it.
pause >nul
docker compose stop
