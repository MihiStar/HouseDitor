@echo off
rem Opens HouseDitor in your browser through a small web server that only this PC can reach (port 8780).
title HouseDitor
cd /d "%~dp0"

rem Is it already running?
powershell -NoProfile -Command "try { $c = New-Object Net.Sockets.TcpClient('127.0.0.1', 8780); $c.Close(); exit 0 } catch { exit 1 }"
if %errorlevel%==0 goto open

where python >nul 2>nul
if errorlevel 1 (
  echo Python was not found, so the page opens directly from disk. Saved houses are then kept separately.
  start "" "%~dp0index.html"
  timeout /t 5 >nul
  exit /b
)
start "HouseDitor server (close this window to stop it)" /min python -m http.server 8780 --bind 127.0.0.1
timeout /t 2 /nobreak >nul

:open
start "" "http://127.0.0.1:8780/"
exit /b
