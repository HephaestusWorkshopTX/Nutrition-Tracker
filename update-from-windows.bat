@echo off
setlocal EnableExtensions
title Nutrition Tracker - Update & Restart

REM Optional: if your Nutrition-Tracker folder is in a custom WSL path, set it below.
REM Example: set "NUTRITION_REPO_WSL=/mnt/c/Users/example/Documents/GitHub/Nutrition-Tracker"
set "NUTRITION_REPO_WSL="

echo ========================================
echo   Nutrition Tracker - Update ^& Restart
echo ========================================
echo.

where wsl.exe >nul 2>&1
if errorlevel 1 (
  echo ERROR: WSL is not installed or not on PATH.
  echo See docs\SETUP-WINDOWS-WSL.md for setup instructions.
  echo.
  pause
  exit /b 1
)

set "SCRIPT_WIN_DIR=%~dp0"
set "WSLENV=SCRIPT_WIN_DIR/p:NUTRITION_REPO_WSL/u"

wsl.exe bash -lc "set -e; IFS=$'\n'; is_repo() { [[ -n $1 && -f $1/deploy.sh && -f $1/docker-compose.yml ]]; }; has_live_data() { [[ -f $1/data/.household-established.json || -f $1/data/nutrition.sqlite ]]; }; find_repo() { for d in $NUTRITION_REPO_WSL $SCRIPT_WIN_DIR; do is_repo $d && printf '%s' $d && return 0; done; local docker_dir; docker_dir=$(docker inspect --format '{{index .Config.Labels `com.docker.compose.project.working_dir`}}' nutrition-tracker 2>/dev/null || true); is_repo $docker_dir && printf '%s' $docker_dir && return 0; local candidates=(); for d in $HOME/Nutrition-Tracker $HOME/Apps/Nutrition-Tracker /mnt/c/Users/*/Documents/GitHub/Nutrition-Tracker /mnt/c/Users/*/Documents/GitHub/*/Nutrition-Tracker /mnt/c/Users/*/Apps/Nutrition-Tracker /mnt/c/Users/*/Documents/Nutrition-Tracker /mnt/c/Users/*/Nutrition-Tracker $(find $HOME /mnt/c/Users/*/Documents /mnt/c/Users/*/Desktop /mnt/c/Users/*/Apps -maxdepth 4 -type d -name Nutrition-Tracker 2>/dev/null || true); do is_repo $d && candidates+=($d); done; for d in ${candidates[@]}; do has_live_data $d && printf '%s' $d && return 0; done; for d in ${candidates[@]}; do printf '%s' $d && return 0; done; return 1; }; REPO=$(find_repo) || { echo 'ERROR: Could not find your Nutrition-Tracker folder.'; echo 'Put this file inside your Nutrition-Tracker folder, or set NUTRITION_REPO_WSL at the top of this file.'; exit 1; }; echo 'Found Nutrition Tracker at:' $REPO; cd -- $REPO; unset IFS; export NVM_DIR=${NVM_DIR:-$HOME/.nvm}; if [[ -s $NVM_DIR/nvm.sh ]]; then . $NVM_DIR/nvm.sh; fi; echo ''; echo '[1/2] Downloading latest updates (git pull)...'; git pull --ff-only; echo ''; echo '[2/2] Running tests, rebuilding, and restarting Nutrition Tracker...'; bash ./deploy.sh --skip-git"
set "EXIT_CODE=%ERRORLEVEL%"

echo.
if "%EXIT_CODE%"=="0" (
  echo ========================================
  echo   UPDATE COMPLETE!
  echo   You can close this window now.
  echo ========================================
) else (
  echo ========================================
  echo   UPDATE FAILED ^(exit code %EXIT_CODE%^)
  echo   Make sure Docker Desktop is running,
  echo   or screenshot this window for help.
  echo ========================================
)
echo.
pause
exit /b %EXIT_CODE%
