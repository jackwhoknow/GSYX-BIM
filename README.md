<<<<<<< HEAD
# BIM Platform

跨平台 BIM 模型查看和编辑工具，支持 Windows、macOS 和 Web 端部署。

## 功能特性

- **IFC 模型操作**
  - 打开/加载 IFC 文件
  - 合并 IFC 模型
  - 导出 IFC 文件
  - 保存 IFC 文件

- **模型编辑**
  - 选择构件
  - 旋转构件（支持 X/Y/Z 轴）
  - 移动构件
  - 缩放模型

- **视图操作**
  - 3D 轨道旋转
  - 平移
  - 缩放
  - 适应窗口
  - 重置视图

- **分析工具**
  - 碰撞检测（开发中）
  - 测量工具（开发中）

## 技术栈

- **前端**: React 18 + TypeScript
- **3D 渲染**: Three.js + IFC.js
- **桌面端**: Electron
- **构建工具**: Vite

## 项目结构

```
BIM-Platform/
├── packages/
│   ├── main/              # Electron 主进程
│   │   ├── src/
│   │   │   ├── index.ts   # 主进程入口
│   │   │   └── preload.ts # 预加载脚本
│   │   └── package.json
│   │
│   └── renderer/          # 渲染进程 (React 应用)
│       ├── src/
│       │   ├── components/  # React 组件
│       │   ├── services/    # 服务类
│       │   ├── types/       # TypeScript 类型
│       │   ├── App.tsx      # 主应用组件
│       │   └── main.tsx     # 渲染进程入口
│       └── package.json
│
├── build/                 # 构建配置
├── package.json           # 根配置
└── README.md
```

## 开发环境要求

- Node.js >= 18.0.0
- npm >= 9.0.0

## 安装和运行

### 1. 安装依赖

```bash
npm install
```

### 2. 开发模式

```bash
# 启动开发服务器（同时启动 Electron 和 React 开发服务器）
npm run dev
```

### 3. 构建生产版本

```bash
# 构建主进程和渲染进程
npm run build
```

### 4. 打包应用

```bash
# 打包所有平台
npm run dist

# 仅打包 Windows
npm run dist:win

# 仅打包 macOS
npm run dist:mac
```

打包后的安装包位于 `dist` 目录：
- Windows: `.exe` 和 `.msi` 安装包
- macOS: `.dmg` 和 `.zip` 安装包

## 使用说明

### 打开 IFC 文件

1. 点击工具栏的 "📂 打开" 按钮
2. 或使用菜单：文件 → 打开 IFC 文件
3. 或使用快捷键：`Ctrl + O` (Windows) / `Cmd + O` (macOS)

### 选择和编辑构件

1. 点击工具栏的 "◉ 选择" 按钮
2. 在 3D 视图中点击构件进行选择
3. 在右侧面板的 "变换" 标签页中：
   - 设置旋转角度，点击 "绕 X/Y/Z 轴" 按钮旋转构件
   - 设置移动距离，点击方向按钮移动构件

### 视图操作

- **旋转视图**: 按住鼠标左键拖动
- **平移**: 按住鼠标右键拖动，或选择平移工具
- **缩放**: 滚动鼠标滚轮
- **适应窗口**: 点击工具栏的 "⊡ 适应窗口" 按钮
- **重置视图**: 点击工具栏的 "⌂ 重置视图" 按钮

## 快捷键

| 快捷键 | 功能 |
|--------|------|
| `Ctrl/Cmd + O` | 打开 IFC 文件 |
| `Ctrl/Cmd + S` | 保存 IFC 文件 |
| `Ctrl/Cmd + R` | 重置视图 |
| `Ctrl/Cmd + F` | 适应窗口 |
| `F12` | 开发者工具 |

## 开发计划

- [x] 基础项目框架搭建
- [x] IFC 文件加载和显示
- [x] 3D 视图浏览
- [x] 构件选择和属性显示
- [x] 构件旋转和移动
- [ ] IFC 文件保存/导出
- [ ] 多模型合并
- [ ] 碰撞检测
- [ ] 测量工具
- [ ] 用户建模功能

## 许可证

MIT
=======
# GSYX-BIM
>>>>>>> 22eada3add92899fffeada657d294ed9bc3e0d9e
