@echo off
setlocal EnableExtensions
rem Tai du lieu so nha that cua Ha Noi tu OpenStreetMap -> backend\data\osm-addresses.json (mat vai phut).
rem Ket qua o update-addresses.log. Backend tu nap lai file moi, khong can khoi dong lai.
cd /d "%~dp0backend"
call npx ts-node --transpile-only scripts/update-addresses.ts > "%~dp0update-addresses.log" 2>&1
exit /b %errorlevel%
