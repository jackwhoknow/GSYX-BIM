@echo off
chcp 65001 >nul
echo ========================================
echo    BIM Platform Windows 打包脚本
echo ========================================
echo.

:: 检查是否以管理员身份运行
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo [错误] 请以管理员身份运行此脚本！
    echo.
    echo 操作方法：
    echo 1. 右键点击此文件
    echo 2. 选择"以管理员身份运行"
    echo.
    pause
    exit /b 1
)

echo [1/4] 检查 Node.js...
node --version >nul 2>&1
if %errorLevel% neq 0 (
    echo [错误] 未检测到 Node.js，请先安装 Node.js
    pause
    exit /b 1
)
echo     ✓ Node.js 已安装

echo [2/4] 进入项目目录...
cd /d "%~dp0"
echo     ✓ 当前目录: %cd%

echo [3/4] 构建项目...
echo     - 构建主进程...
call npm run build:main
if %errorLevel% neq 0 (
    echo [错误] 主进程构建失败
    pause
    exit /b 1
)

echo     - 构建渲染进程...
call npm run build:renderer
if %errorLevel% neq 0 (
    echo [错误] 渲染进程构建失败
    pause
    exit /b 1
)
echo     ✓ 构建完成

echo [4/4] 打包安装程序...
echo     - 正在打包，请稍候...
call npx electron-builder --win portable --publish=never

if %errorLevel% equ 0 (
    echo.
    echo ========================================
    echo    打包成功！
    echo ========================================
    echo.
    echo 安装包位置: dist\BIM Platform.exe
    echo.
) else (
    echo.
    echo ========================================
    echo    自动打包失败，使用备选方案
    echo ========================================
    echo.
    echo 正在创建 ZIP 便携版...
    
    :: 创建临时目录
    if exist "dist\temp" rmdir /s /q "dist\temp"
    mkdir "dist\temp"
    
    :: 复制文件
    xcopy /s /e /i "packages\main\dist" "dist\temp\packages\main\dist"
    xcopy /s /e /i "packages\renderer\dist" "dist\temp\packages\renderer\dist"
    copy "package.json" "dist\temp\"
    
    :: 创建启动脚本
    echo @echo off > "dist\temp\启动.bat"
    echo cd packages\main\dist >> "dist\temp\启动.bat"
    echo start npx electron index.js >> "dist\temp\启动.bat"
    
    :: 压缩为 zip
    if exist "dist\BIM-Platform-便携版.zip" del "dist\BIM-Platform-便携版.zip"
    powershell -Command "Compress-Archive -Path 'dist\temp\*' -DestinationPath 'dist\BIM-Platform-便携版.zip'"
    
    :: 清理
    rmdir /s /q "dist\temp"
    
    echo.
    echo 便携版已创建: dist\BIM-Platform-便携版.zip
    echo.
    echo 使用方法:
    echo 1. 解压 BIM-Platform-便携版.zip
    echo 2. 双击"启动.bat"运行
    echo.
)

pause
