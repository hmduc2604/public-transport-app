@echo off
setlocal EnableExtensions
cd /d "%~dp0"
rem Chay bo test API (can backend dang chay). Ket qua o api-test.log
rem Khi dung SQL Server trong Docker (pta-sql):
rem   truoc khi test: tao 2 tai khoan thu cho phan test xoa nguoi dung - database\98_test_users.sql
rem   sau khi test  : don du lieu thu (tram / tuyen BUS-TEST, tai khoan thu) - database\99_cleanup_test_data.sql
set "HAS_SQL="
for /f %%i in ('docker ps -q -f name^=pta-sql 2^>nul') do set "HAS_SQL=1"
type nul > api-test.log
if defined HAS_SQL call :runsql 98_test_users
node api-test.js >> api-test.log 2>&1
set "TEST_EXIT=%errorlevel%"
if defined HAS_SQL call :runsql 99_cleanup_test_data
exit /b %TEST_EXIT%

:runsql
docker cp "%~dp0database\%~1.sql" pta-sql:/tmp/%~1.sql >nul 2>&1
docker exec pta-sql /opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "Pta@Strong2026" -C -f 65001 -b -i /tmp/%~1.sql >> api-test.log 2>&1
exit /b 0
