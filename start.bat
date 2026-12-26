@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "LOCALPY=.puzzle-venv\Scripts\python.exe"
if exist "%LOCALPY%" (
    call :ready %LOCALPY%
    if not errorlevel 1 goto run
)
call :ready python
if not errorlevel 1 goto run
call :ready py -3
if not errorlevel 1 goto run

echo Preparing a private Python environment for Puzzle Locator...
if exist ".puzzle-venv" goto install
python -c "import sys; sys.exit(sys.version_info < (3,11))" >nul 2>&1
if not errorlevel 1 (
    python -m venv .puzzle-venv || goto failed
) else (
    py -3 -c "import sys; sys.exit(sys.version_info < (3,11))" >nul 2>&1 || goto failed
    py -3 -m venv .puzzle-venv || goto failed
)
:install
%LOCALPY% -m pip install -r requirements.txt || goto failed
call :ready %LOCALPY%
if errorlevel 1 goto failed

:run
%RUNTIME% -m puzzle_locator --open %*
if errorlevel 1 goto failed
popd
exit /b 0

:ready
set "RUNTIME=%*"
%RUNTIME% -c "import sys, cv2, numpy, PIL; assert sys.version_info >= (3,11); cv2.SIFT_create()" >nul 2>&1
exit /b %errorlevel%

:failed
echo Could not start Puzzle Locator. Check Python 3.11+ and the installation log above.
pause
popd
exit /b 1
