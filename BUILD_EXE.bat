@echo off
chcp 866 >nul
setlocal EnableExtensions
title Electronics Academy - сборка EXE
cd /d "%~dp0"

echo ================================================
echo   ЭЛЕКТРОНИКА ACADEMY - СБОРКА EXE
echo ================================================
echo.

where node >nul 2>nul
if errorlevel 1 goto no_node
where npm >nul 2>nul
if errorlevel 1 goto no_node

echo Версии инструментов:
node --version
call npm --version
echo.
echo Папка проекта: %CD%
echo Если в пути есть русские буквы или пробелы - перенеси папку, например в C:\EA
echo.

set CSC_IDENTITY_AUTO_DISCOVERY=false
set ELECTRON_BUILDER_CACHE=%~dp0.cache\builder
set ELECTRON_CACHE=%~dp0.cache\electron

echo [1/3] Установка зависимостей (нужен интернет, первый раз 2-5 минут)...
call npm install --no-audit --no-fund
if not errorlevel 1 goto build
echo.
echo Первая попытка не удалась. Пробую через зеркала...
call :mirrors
call npm install --no-audit --no-fund
if errorlevel 1 goto fail_install

:build
echo.
echo [2/3] Сборка установщика Windows...
call npm run dist
if not errorlevel 1 goto done
echo.
echo Сборка не удалась. Повторяю через зеркала и без правки exe (обходит ошибку symbolic link)...
call :mirrors
call npm run dist:safe
if not errorlevel 1 goto done
echo.
echo Установщик собрать не удалось. Пробую собрать обычную папку с программой...
call npm run pack
if errorlevel 1 goto fail_build
echo.
echo ================================================
echo  Установщик не получился, но программа собрана.
echo  Запускай: dist\win-unpacked\Electronics Academy.exe
echo ================================================
echo.
pause
exit /b 0

:done
echo.
echo [3/3] ГОТОВО!
echo Установщик лежит в папке: %~dp0dist
for %%f in ("%~dp0dist\*Setup*.exe") do echo Файл: %%~nxf
echo.
start "" explorer "%~dp0dist"
pause
exit /b 0

:mirrors
set ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
set ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/
set npm_config_registry=https://registry.npmmirror.com
exit /b 0

:no_node
echo ОШИБКА: Node.js не найден.
echo Установи Node.js LTS с https://nodejs.org/ и запусти этот файл заново.
echo Если только что установил Node.js - закрой это окно и открой файл снова.
pause
exit /b 1

:fail_install
echo.
echo ОШИБКА при установке зависимостей. Проверь интернет, VPN и антивирус,
echo затем запусти файл ещё раз. Подробности выше.
pause
exit /b 1

:fail_build
echo.
echo ОШИБКА при сборке. Прочитай сообщения выше.
echo Частые причины: антивирус блокирует файлы, нет места на диске, нет интернета.
echo Можно запустить без сборки: RUN.bat
pause
exit /b 1
