@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
title Hawa Engine - نسخة المتصفح

set "PY="
where py >nul 2>nul && set "PY=py -3"
if not defined PY where python >nul 2>nul && set "PY=python"
if not defined PY (
  echo [خطأ] Python مش متثبت. ثبّته من python.org وفعّل Add to PATH
  pause
  exit /b 1
)

echo ========================================
echo   Hawa Engine - نسخة المتصفح
echo ========================================
echo.
echo  - التخزين والمشاريع والمكتبة: داخل المتصفح (تلقائي)
echo  - VBC والأونلاين: بيشتغلوا عن طريق السيرفر ده
echo  اقفل النافذة دي عشان توقف السيرفر.
echo.
start "" "http://127.0.0.1:8765/index.html"
%PY% http_server.py
endlocal
