@echo off
setlocal EnableExtensions
cd /d "%~dp0"
rem Build APK ban debug bang Gradle (dung JDK di kem Android Studio). Nhat ky: build-apk.log
rem APK: app\build\outputs\apk\debug\app-debug.apk (cai thang len dien thoai duoc)
rem Dang co may ao / dien thoai ket noi (adb) thi tu cai va mo app.
set "LOG=%~dp0build-apk.log"
if exist "%ProgramFiles%\Android\Android Studio\jbr\bin\java.exe" set "JAVA_HOME=%ProgramFiles%\Android\Android Studio\jbr"
if not exist "local.properties" if exist "%LOCALAPPDATA%\Android\Sdk" (
  > local.properties echo sdk.dir=%LOCALAPPDATA:\=\\%\\Android\\Sdk
)
echo [%date% %time%] START > "%LOG%"
call gradlew.bat assembleDebug --console=plain >> "%LOG%" 2>&1
if errorlevel 1 (
  echo [%date% %time%] BUILD FAILED >> "%LOG%"
  exit /b 1
)
echo [%date% %time%] BUILD OK: app\build\outputs\apk\debug\app-debug.apk >> "%LOG%"
set "ADB=%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe"
if exist "%ADB%" (
  "%ADB%" get-state >nul 2>&1 && (
    "%ADB%" install -r "app\build\outputs\apk\debug\app-debug.apk" >> "%LOG%" 2>&1
    "%ADB%" shell am start -n com.hanoigo.app/.MainActivity >> "%LOG%" 2>&1
  )
)
rem Chay luon unit test (ket qua trong run-tests.log), khong chan viec cai APK
call "%~dp0run-tests.bat"
if errorlevel 1 (echo [%date% %time%] UNIT TESTS FAILED - xem run-tests.log >> "%LOG%") else (echo [%date% %time%] UNIT TESTS OK >> "%LOG%")
exit /b 0
