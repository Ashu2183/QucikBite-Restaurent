@echo off
cd /d "%~dp0"
set "runtime="
if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\selected-framework" set /p runtime=<"%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\selected-framework"
if exist "%runtime%\dependencies\python\python.exe" (
  "%runtime%\dependencies\python\python.exe" server.py
) else (
  where py >nul 2>nul && (py -3 server.py) || (python server.py)
)
pause
