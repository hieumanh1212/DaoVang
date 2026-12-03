@echo off
chcp 65001 >nul
title Đào Vàng
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [Lỗi] Chưa cài Node.js. Tải tại https://nodejs.org rồi chạy lại file này.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/3] Lần đầu chạy: đang cài đặt, vui lòng chờ một chút...
  call npm install
  if errorlevel 1 (
    echo [Lỗi] Cài đặt thất bại. Kiểm tra kết nối mạng rồi chạy lại.
    pause
    exit /b 1
  )
) else (
  echo [1/3] Đã cài đặt sẵn, bỏ qua.
)

echo [2/3] Kiểm tra cổng 8790 (server) và 5177 (giao diện)...
call :check_port 8790 || exit /b 1
call :check_port 5177 || exit /b 1

echo [3/3] Khởi động server và giao diện game...
start "Đào Vàng - Server + Web" /d "%~dp0" cmd /k npm run dev

timeout /t 8 /nobreak >nul
start "" http://localhost:5177

echo.
echo Game đang chạy tại http://localhost:5177
echo Thử 2 người trên cùng máy: mở thêm 1 tab nữa.
echo Muốn tắt game: đóng cửa sổ "Đào Vàng - Server + Web".
echo.
timeout /t 8 >nul
exit /b 0

rem ── Cổng đang bị chiếm (thường do lần chạy trước chưa tắt hẳn) → hỏi có tắt không ──
:check_port
set "PID="
for /f "tokens=5" %%p in ('netstat -ano ^| findstr /R /C:":%1 .*LISTENING"') do set "PID=%%p"
if not defined PID exit /b 0
echo.
echo [Cảnh báo] Cổng %1 đang bị một chương trình khác giữ (PID %PID%).
echo Thường là do game đang mở ở cửa sổ khác, hoặc lần chạy trước chưa tắt hẳn.
choice /C YN /M "Tắt chương trình đó để chạy game"
if errorlevel 2 (
  echo Đã hủy. Hãy đóng cửa sổ game cũ rồi chạy lại file này.
  pause
  exit /b 1
)
taskkill /PID %PID% /T /F >nul 2>nul
timeout /t 1 /nobreak >nul
exit /b 0
