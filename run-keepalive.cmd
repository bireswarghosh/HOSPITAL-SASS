@echo off
cd /d H:\LORDSSOFT\NEXTJS_SAAS_MIGRATION\app
:loop
echo [%date% %time%] starting next dev >> H:\LORDSSOFT\NEXTJS_SAAS_MIGRATION\app\dev-keepalive.log 2>&1
"C:\Program Files\nodejs\node.exe" node_modules\next\dist\bin\next dev --hostname 127.0.0.1 --port 3000 >> H:\LORDSSOFT\NEXTJS_SAAS_MIGRATION\app\dev-keepalive.log 2>&1
echo [%date% %time%] exited code %errorlevel%, restarting in 3s >> H:\LORDSSOFT\NEXTJS_SAAS_MIGRATION\app\dev-keepalive.log 2>&1
timeout /t 3 /nobreak >nul
goto loop
