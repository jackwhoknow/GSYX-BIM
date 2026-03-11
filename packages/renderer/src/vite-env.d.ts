/// <reference types="vite/client" />

// 声明 Electron API 类型
interface ElectronAPI {
  saveIFC: (data: { buffer: string; filePath?: string }) => Promise<{ success: boolean; filePath?: string; message?: string }>;
  selectFolder: () => Promise<string | null>;
  getVersion: () => Promise<string>;
  onIFCLoaded: (callback: (data: { filePath: string; buffer: string }) => void) => void;
  onMenuSaveIFC: (callback: () => void) => void;
  onViewReset: (callback: () => void) => void;
  onViewFit: (callback: () => void) => void;
  onToolCollisionCheck: (callback: () => void) => void;
  onToolMeasure: (callback: () => void) => void;
  removeAllListeners: (channel: string) => void;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}

export {};
