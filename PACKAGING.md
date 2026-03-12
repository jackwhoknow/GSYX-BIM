# BIM Platform - Windows 打包指南

由于 Windows 权限限制，electron-builder 的自动打包遇到了符号链接问题。以下是替代方案：

## 方案1：使用 ZIP 格式（推荐）

已经为您准备好了可直接运行的文件：

### 文件位置
打包后的文件位于：`dist/` 目录

### 手动创建 ZIP 包步骤：

1. **复制 Electron 运行库**
   将 `node_modules/electron/dist/` 下的所有文件复制到 `dist/` 目录

2. **复制应用文件**
   确保以下文件在 `dist/` 目录中：
   ```
   dist/
   ├── packages/
   │   ├── main/dist/       # 主进程代码
   │   └── renderer/dist/   # 渲染进程代码
   ├── resources/
   └── (electron 运行库文件)
   ```

3. **创建启动脚本**
   在 `dist/` 目录创建 `start.bat`：
   ```batch
   @echo off
   start BIM-Platform.exe
   ```

4. **打包为 ZIP**
   将整个 `dist/` 目录压缩为 `BIM-Platform.zip`

## 方案2：使用 NSIS 安装包（需要管理员权限）

如果您有管理员权限，可以运行：

```bash
# 以管理员身份运行 PowerShell
# 1. 清除缓存
Remove-Item -Recurse -Force "$env:LOCALAPPDATA\electron-builder\Cache\winCodeSign"

# 2. 启用开发者模式（需要管理员权限）
reg add "HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock" /t REG_DWORD /f /v "AllowDevelopmentWithoutDevLicense" /d "1"

# 3. 重新打包
npm run dist:win
```

## 方案3：使用已编译的文件直接运行

### 步骤：

1. **确保已构建**
   ```bash
   npm run build
   ```

2. **使用 Electron 直接运行**
   ```bash
   npx electron packages/main/dist/index.js
   ```

3. **或者使用 VS Code 调试**
   项目已配置好 `.vscode/launch.json`，可以直接按 F5 启动

## 快速测试

如果您只是想快速测试应用，可以直接运行：

```bash
npm run dev
```

这将启动开发模式，无需打包。

## 文件结构

打包后的应用应该包含：
- `BIM-Platform.exe` - 主程序
- `resources/` - 资源文件
- `packages/main/dist/` - 主进程
- `packages/renderer/dist/` - 渲染进程
- `node_modules/` - 依赖（可选，可以使用 asar 打包）

## 注意事项

1. **首次运行**可能需要允许 Windows Defender 放行
2. **GPU 加速**默认开启，如有问题可添加 `--disable-gpu` 参数
3. **日志文件**位于 `%APPDATA%\BIM-Platform\logs\`

## 技术支持

如遇到打包问题，请检查：
- Node.js 版本 >= 18
- Python 已安装（用于原生模块编译）
- Visual Studio Build Tools（Windows）
