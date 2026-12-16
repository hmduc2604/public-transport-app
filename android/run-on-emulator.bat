@echo off
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"
rem Mo may ao Android (AVD dau tien trong Android Studio) neu chua co thiet bi nao,
rem dat vi tri GPS gia lap o Ho Hoan Kiem, roi cai + mo app HanoiGo. Nhat ky: run-on-emulator.log
set "SDK=%LOCALAPPDATA%\Android\Sdk"
set "ADB=%SDK%\platform-tools\adb.exe"
set "LOG=%~dp0run-on-emulator.log"
echo [%date% %time%] START > "%LOG%"
if not exist "%ADB%" (echo Khong thay Android SDK: %SDK% >> "%LOG%" & exit /b 1)
"%ADB%" get-state >nul 2>&1
if errorlevel 1 (
  set "AVD="
  for %%f in ("%USERPROFILE%\.android\avd\*.ini") do if not defined AVD set "AVD=%%~nf"
  if not defined AVD (echo Chua co may ao: tao trong Android Studio - Device Manager >> "%LOG%" & exit /b 1)
  echo Mo may ao !AVD! >> "%LOG%"
  start "Android Emulator" "%SDK%\emulator\emulator.exe" -avd !AVD!
)
"%ADB%" wait-for-device
:waitboot
set "BOOT="
for /f "usebackq delims=" %%b in (`"%ADB%" shell getprop sys.boot_completed 2^>nul`) do set "BOOT=%%b"
if not "!BOOT!"=="1" (
  ping -n 4 127.0.0.1 >nul
  goto waitboot
)
echo [%time%] May ao da khoi dong >> "%LOG%"
rem Vi tri gia lap: Ho Hoan Kiem (kinh do truoc, vi do sau)
"%ADB%" emu geo fix 105.8522 21.0287 >> "%LOG%" 2>&1
if not exist "app\build\outputs\apk\debug\app-debug.apk" call build-apk.bat
"%ADB%" install -r "app\build\outputs\apk\debug\app-debug.apk" >> "%LOG%" 2>&1
"%ADB%" shell am start -n com.hanoigo.app/.MainActivity >> "%LOG%" 2>&1
echo [%time%] DONE >> "%LOG%"
exit /b 0
