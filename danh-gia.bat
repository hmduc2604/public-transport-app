@echo off
setlocal EnableExtensions
cd /d "%~dp0"
rem ==========================================================================
rem  DANH GIA HE THONG (can backend dang chay - run-all.bat):
rem   1. Cau hinh may do        -> danh-gia-ketqua\cau-hinh-may.log
rem   2. Thoi gian phan hoi API -> danh-gia-ketqua\perf-test.log       (perf-test.js)
rem   3. Truy xuat RAG          -> danh-gia-ketqua\eval-rag.log        (backend\scripts\eval-rag.ts)
rem   4. Tro ly AI              -> danh-gia-ketqua\eval-assistant.log  (eval-assistant.js, goi Gemini)
rem  Tien trinh: danh-gia-ketqua\tien-trinh.log
rem ==========================================================================
set "OUT=%~dp0danh-gia-ketqua"
if not exist "%OUT%" mkdir "%OUT%"
set "P=%OUT%\tien-trinh.log"
echo [%date% %time%] BAT DAU > "%P%"

echo [%date% %time%] 1/4 cau hinh may >> "%P%"
set "C=%OUT%\cau-hinh-may.log"
echo === CPU === > "%C%"
powershell -NoProfile -Command "Get-CimInstance Win32_Processor | Format-List Name,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed" >> "%C%" 2>&1
echo === MAY, RAM === >> "%C%"
powershell -NoProfile -Command "$c=Get-CimInstance Win32_ComputerSystem; 'May: ' + $c.Manufacturer + ' ' + $c.Model; 'RAM (GB): ' + [math]::Round($c.TotalPhysicalMemory/1GB,1)" >> "%C%" 2>&1
powershell -NoProfile -Command "Get-CimInstance Win32_PhysicalMemory | Format-Table Manufacturer,Capacity,Speed,ConfiguredClockSpeed -AutoSize" >> "%C%" 2>&1
echo === O CUNG === >> "%C%"
powershell -NoProfile -Command "Get-PhysicalDisk | Format-Table FriendlyName,MediaType,BusType,Size -AutoSize" >> "%C%" 2>&1
echo === HE DIEU HANH === >> "%C%"
powershell -NoProfile -Command "$o=Get-CimInstance Win32_OperatingSystem; $o.Caption + ' ' + $o.Version + ' (build ' + $o.BuildNumber + ')'" >> "%C%" 2>&1
echo === DOCKER === >> "%C%"
docker version --format "Docker Engine {{.Server.Version}}" >> "%C%" 2>&1
docker info --format "Docker: {{.NCPU}} CPU, RAM {{.MemTotal}} byte, {{.OperatingSystem}}, kernel {{.KernelVersion}}" >> "%C%" 2>&1
docker ps --format "{{.Names}} | {{.Image}} | {{.Status}}" >> "%C%" 2>&1
echo === NODE === >> "%C%"
node -v >> "%C%" 2>&1

echo [%date% %time%] 2/4 perf-test >> "%P%"
node perf-test.js > "%OUT%\perf-test.log" 2>&1

echo [%date% %time%] 3/4 eval-rag >> "%P%"
pushd backend
call npx ts-node --transpile-only scripts/eval-rag.ts > "%OUT%\eval-rag.log" 2>&1
popd

echo [%date% %time%] 4/4 eval-assistant >> "%P%"
node eval-assistant.js > "%OUT%\eval-assistant.log" 2>&1

echo [%date% %time%] XONG >> "%P%"
exit /b 0
