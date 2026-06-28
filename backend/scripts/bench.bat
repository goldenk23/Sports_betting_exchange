@echo off
REM ============================================================
REM  Benchmark launcher: free port 3001, then run the COMPILED
REM  build with quiet logging. Run via: npm run start:bench
REM  Mirrors dev.bat's port-freeing so a stale/duplicate server
REM  never blocks the port (no more EADDRINUSE).
REM  NOTE: runs dist\ — build first with `npm run build`.
REM ============================================================

set PORT=3001

REM  Kill whatever is LISTENING on PORT (same trick as dev.bat).
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%PORT% " ^| findstr LISTENING') do (
  echo Freeing port %PORT% ^(killing PID %%a^)...
  taskkill /F /PID %%a >nul 2>&1
)

REM  Benchmark-mode env: quiet logs, no per-query DB logging.
set LOG_LEVEL=warn
set DATABASE_LOGGING=false

node dist\api_main.js
