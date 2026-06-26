@echo off
REM ============================================================
REM  Dev launcher: free port 3001, then start the server.
REM  Run via: npm run start:dev
REM  Kills any process LISTENING on PORT so our server always
REM  wins the port (no more EADDRINUSE from zombie processes).
REM ============================================================

set PORT=3001

REM  findstr ":%PORT% " has a trailing space so it matches the exact
REM  port column only (avoids matching e.g. :30010 or :13001).
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%PORT% " ^| findstr LISTENING') do (
  echo Freeing port %PORT% ^(killing PID %%a^)...
  taskkill /F /PID %%a >nul 2>&1
)

nodemon --watch src --ext ts --exec "ts-node src/api_main.ts"
