import { app, BrowserWindow, ipcMain, dialog, Menu } from 'electron';
import * as path from 'path';
import * as fs from 'fs';

// 保持窗口对象的全局引用，防止被垃圾回收
let mainWindow: BrowserWindow | null = null;

function createWindow(): void {
  // 创建浏览器窗口
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
    titleBarStyle: 'default',
    show: false, // 先不显示，等加载完成后再显示
  });

  // 加载应用
  const isDev = process.env.NODE_ENV === 'development';
  
  if (isDev) {
    // 开发模式：加载 Vite 开发服务器
    mainWindow.loadURL('http://localhost:5173');
    // 打开开发者工具
    mainWindow.webContents.openDevTools();
  } else {
    // 生产模式：加载打包后的文件
    mainWindow.loadFile(path.join(__dirname, '../../renderer/dist/index.html'));
  }

  // 窗口准备好后显示
  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  // 窗口关闭时清理引用
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // 创建应用菜单
  createApplicationMenu();
}

// 创建应用菜单
function createApplicationMenu(): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    {
      label: '文件',
      submenu: [
        {
          label: '打开 IFC 文件',
          accelerator: 'CmdOrCtrl+O',
          click: async () => {
            const result = await dialog.showOpenDialog({
              properties: ['openFile'],
              filters: [
                { name: 'IFC 文件', extensions: ['ifc'] },
                { name: '所有文件', extensions: ['*'] },
              ],
            });

            if (!result.canceled && result.filePaths.length > 0) {
              const filePath = result.filePaths[0];
              const buffer = fs.readFileSync(filePath);
              mainWindow?.webContents.send('ifc:loaded', {
                filePath,
                buffer: buffer.toString('base64'),
              });
            }
          },
        },
        {
          label: '保存 IFC 文件',
          accelerator: 'CmdOrCtrl+S',
          click: async () => {
            mainWindow?.webContents.send('menu:save-ifc');
          },
        },
        { type: 'separator' },
        {
          label: '退出',
          accelerator: process.platform === 'darwin' ? 'Cmd+Q' : 'Ctrl+Q',
          click: () => {
            app.quit();
          },
        },
      ],
    },
    {
      label: '视图',
      submenu: [
        {
          label: '重置视图',
          accelerator: 'CmdOrCtrl+R',
          click: () => {
            mainWindow?.webContents.send('view:reset');
          },
        },
        {
          label: '适应窗口',
          accelerator: 'CmdOrCtrl+F',
          click: () => {
            mainWindow?.webContents.send('view:fit');
          },
        },
        { type: 'separator' },
        {
          label: '开发者工具',
          accelerator: 'F12',
          click: () => {
            mainWindow?.webContents.toggleDevTools();
          },
        },
      ],
    },
    {
      label: '工具',
      submenu: [
        {
          label: '碰撞检测',
          click: () => {
            mainWindow?.webContents.send('tool:collision-check');
          },
        },
        {
          label: '测量',
          click: () => {
            mainWindow?.webContents.send('tool:measure');
          },
        },
      ],
    },
    {
      label: '帮助',
      submenu: [
        {
          label: '关于',
          click: () => {
            dialog.showMessageBox(mainWindow!, {
              type: 'info',
              title: '关于 BIM Platform',
              message: 'BIM Platform',
              detail: '版本: 1.0.0\n跨平台 BIM 模型查看和编辑工具',
            });
          },
        },
      ],
    },
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// IPC 通信处理

// 保存 IFC 文件
ipcMain.handle('ifc:save', async (event, data: { buffer: string; filePath?: string }) => {
  try {
    let savePath = data.filePath;

    if (!savePath) {
      const result = await dialog.showSaveDialog({
        filters: [
          { name: 'IFC 文件', extensions: ['ifc'] },
        ],
        defaultPath: 'model.ifc',
      });

      if (result.canceled) {
        return { success: false, message: '用户取消保存' };
      }

      savePath = result.filePath;
    }

    const buffer = Buffer.from(data.buffer, 'base64');
    fs.writeFileSync(savePath!, buffer);

    return { success: true, filePath: savePath };
  } catch (error) {
    console.error('保存 IFC 文件失败:', error);
    return { success: false, message: String(error) };
  }
});

// 选择文件夹
ipcMain.handle('dialog:selectFolder', async () => {
  const result = await dialog.showOpenDialog({
    properties: ['openDirectory'],
  });

  if (!result.canceled) {
    return result.filePaths[0];
  }
  return null;
});

// 获取应用版本
ipcMain.handle('app:getVersion', () => {
  return app.getVersion();
});

// 应用生命周期

// 当 Electron 完成初始化并准备创建浏览器窗口时调用
app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    // 在 macOS 上，当点击 dock 图标并且没有其他窗口打开时，
    // 通常在应用程序中重新创建一个窗口。
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// 当所有窗口都被关闭时退出应用
app.on('window-all-closed', () => {
  // 在 macOS 上，除非用户用 Cmd + Q 确定地退出，
  // 否则绝大部分应用及其菜单栏会保持激活。
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// 防止多个应用实例
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    // 有人试图运行第二个实例，我们应该聚焦到我们的窗口
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });
}
