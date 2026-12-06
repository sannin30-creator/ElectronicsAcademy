@echo off
chcp 866 >nul
setlocal EnableExtensions
title Electronics Academy - запуск
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 goto no_node

if exist node_modules\electron\dist goto start

echo Первый запуск: устанавливаю зависимости (нужен интернет)...
call npm install --no-audit --no-fund
if not errorlevel 1 goto start
echo.
echo Пробую через зеркала...
set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
set npm_config_registry=https://registry.npmmirror.com
call npm install --no-audit --no-fund
if errorlevel 1 goto fail

:start
call npm start
exit /b 0

:no_node
echo ОШИБКА: Node.js не найден. Установи Node.js LTS с https://nodejs.org/
pause
exit /b 1

:fail
echo ОШИБКА при установке зависимостей. Проверь интернет и запусти снова.
pause
exit /b 1
