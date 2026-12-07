@echo off
setlocal EnableExtensions
cd /d "%~dp0"
rem Chay unit test cho phan logic (JVM, khong can may ao). Nhat ky: run-tests.log
rem Bao cao chi tiet: app\build\reports\tests\testDebugUnitTest\index.html
set "LOG=%~dp0run-tests.log"
if exist "%ProgramFiles%\Android\Android Studio\jbr\bin\java.exe" set "JAVA_HOME=%ProgramFiles%\Android\Android Studio\jbr"
if not exist "local.properties" if exist "%LOCALAPPDATA%\Android\Sdk" (
  > local.properties echo sdk.dir=%LOCALAPPDATA:\=\\%\\Android\\Sdk
)
echo [%date% %time%] START > "%LOG%"
call gradlew.bat testDebugUnitTest --console=plain >> "%LOG%" 2>&1
set "RC=%errorlevel%"
powershell -NoProfile -Command "$t=0;$f=0;$s=0; Get-ChildItem 'app\build\test-results\testDebugUnitTest\*.xml' -ErrorAction SilentlyContinue | ForEach-Object { [xml]$x = Get-Content $_.FullName -Encoding UTF8; $t += [int]$x.testsuite.tests; $f += [int]$x.testsuite.failures + [int]$x.testsuite.errors; $s += [int]$x.testsuite.skipped; 'SUITE ' + $x.testsuite.name + ': ' + $x.testsuite.tests + ' tests, ' + ([int]$x.testsuite.failures + [int]$x.testsuite.errors) + ' failed' }; 'TESTS: ' + $t + ', FAILED: ' + $f + ', SKIPPED: ' + $s" >> "%LOG%" 2>&1
if not "%RC%"=="0" (
  echo [%date% %time%] TESTS FAILED >> "%LOG%"
  exit /b 1
)
echo [%date% %time%] TESTS OK >> "%LOG%"
exit /b 0
