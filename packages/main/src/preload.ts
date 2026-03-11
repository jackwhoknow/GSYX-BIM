import { contextBridge, ipcRenderer } from 'electron';

// 定义 API 接口
export interface ElectronAPI {
  // IFC 文件操作
  saveIFC: (data: { buffer: string; filePath?: string }) => Promise<{ success: boolean; filePath?: string; message?: string }>;
  
  // 对话框
  selectFolder: () => Promise<string | null>;
  
  // 应用信息
  getVersion: () => Promise<string>;
  
  // 事件监听
  onIFCLoaded: (callback: (data: { filePath: string; buffer: string }) => void) => void;
  onMenuSaveIFC: (callback: () => void) => void;
  onViewReset: (callback: () => void) => void;
  onViewFit: (callback: () => void) => void;
  onToolCollisionCheck: (callback: () => void) => void;
  onToolMeasure: (callback: () => void) => void;
  
  // 移除事件监听
  removeAllListeners: (channel: string) => void;
}

// 暴露安全的 API 给渲染进程
contextBridge.exposeInMainWorld('electronAPI', {
  // IFC 文件操作
  saveIFC: (data: { buffer: string; filePath?: string }) => 
    ipcRenderer.invoke('ifc:save', data),
  
  // 对话框
  selectFolder: () => 
    ipcRenderer.invoke('dialog:selectFolder'),
  
  // 应用信息
  getVersion: () => 
    ipcRenderer.invoke('app:getVersion'),
  
  // 事件监听
  onIFCLoaded: (callback: (data: { filePath: string; buffer: string }) => void) => {
    ipcRenderer.on('ifc:loaded', (_, data) => callback(data));
  },
  
  onMenuSaveIFC: (callback: () => void) => {
    ipcRenderer.on('menu:save-ifc', () => callback());
  },
  
  onViewReset: (callback: () => void) => {
    ipcRenderer.on('view:reset', () => callback());
  },
  
  onViewFit: (callback: () => void) => {
    ipcRenderer.on('view:fit', () => callback());
  },
  
  onToolCollisionCheck: (callback: () => void) => {
    ipcRenderer.on('tool:collision-check', () => callback());
  },
  
  onToolMeasure: (callback: () => void) => {
    ipcRenderer.on('tool:measure', () => callback());
  },
  
  // 移除事件监听
  removeAllListeners: (channel: string) => {
    ipcRenderer.removeAllListeners(channel);
  },
} as ElectronAPI);

// 类型声明，供渲染进程使用
declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
