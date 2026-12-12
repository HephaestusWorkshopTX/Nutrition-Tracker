@echo off
setlocal EnableExtensions
REM Nutrition Tracker - run ./deploy.sh inside WSL (Docker Desktop + Ubuntu).
REM Usage: deploy-from-windows.bat [--skip-test] [--skip-git] [-m "message"] ...
REM For a double-click updater (git pull + deploy + pause), use update-from-windows.bat.
REM See docs/WINDOWS-TROUBLESHOOTING.md and docs/SETUP-WINDOWS-WSL.md

where wsl.exe >nul 2>&1
if errorlevel 1 (
  echo ERROR: wsl.exe not found. Install WSL2 + Ubuntu - docs/SETUP-WINDOWS-WSL.md
  exit /b 1
)

set "SCRIPT_WIN_DIR=%~dp0"
set "WSLENV=SCRIPT_WIN_DIR/p"

REM deploy.sh runs wsl-preflight automatically when executed under WSL.
wsl.exe bash -lc "IFS=$'\n'; cd -- $SCRIPT_WIN_DIR || exit 1; unset IFS; export NVM_DIR=${NVM_DIR:-$HOME/.nvm}; [[ -s $NVM_DIR/nvm.sh ]] && . $NVM_DIR/nvm.sh; IFS=$'\n'; exec bash ./deploy.sh $@" -- %*
exit /b %ERRORLEVEL%
