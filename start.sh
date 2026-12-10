#!/bin/bash

# 1. Автоматическая установка системных пакетов экрана
if ! command -v Xvfb &> /dev/null; then
  echo "First run detected: installing Xvfb, VNC and dependencies..."
  sudo apt-get update -qq && sudo apt-get install -y -qq xvfb x11vnc novnc websockify
fi

# 2. Установка Node.js библиотек и Chromium со всеми системными зависимостями (--with-deps)
if [ ! -d "node_modules" ] || ! ldconfig -p | grep -q libatk-1.0; then
  echo "Installing Playwright, Chromium and system dependencies..."
  npm install playwright dotenv
  npx playwright install --with-deps chromium
fi

# 3. Очистка старых процессов экрана
pkill -f Xvfb 2>/dev/null
pkill -f x11vnc 2>/dev/null
pkill -f websockify 2>/dev/null
sleep 1

# 4. Запуск виртуального дисплея и веб-доступа (порт 6080)
Xvfb :99 -screen 0 1366x768x24 >/dev/null 2>&1 &
sleep 1
x11vnc -display :99 -nopw -forever -shared >/dev/null 2>&1 &
websockify --web=/usr/share/novnc/ 6080 localhost:5900 >/dev/null 2>&1 &

echo "Virtual display started on port 6080 (open vnc.html in Ports tab)"
echo "Starting bot..."

# 5. Запуск бота
DISPLAY=:99 node bot.js
