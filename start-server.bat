@echo off
chcp 65001 >nul
cd /d %~dp0
echo ============================================
echo   梦行世界·纸艺航行  本地服务器
echo   浏览器打开 http://localhost:8000
echo   按 Ctrl+C 停止
echo ============================================
python -m http.server 8000
pause
