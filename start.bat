@echo off
chcp 65001 >nul
cd /d %~dp0
where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 没找到 Node.js。请先安装 Node.js 20 或更高版本：https://nodejs.org
  pause
  exit /b 1
)
if not exist node_modules (
  echo 首次运行，正在安装依赖（需要联网，几分钟）...
  call npm install
  if errorlevel 1 ( echo 依赖安装失败，请检查网络后重试。 & pause & exit /b 1 )
)
if not exist dist (
  echo 正在构建前端...
  call npm run build
  if errorlevel 1 ( echo 构建失败。 & pause & exit /b 1 )
)
echo.
echo 启动中，浏览器打开 http://127.0.0.1:8787
echo 关闭此窗口即停止服务。
echo.
start "" http://127.0.0.1:8787
call npm start
pause
