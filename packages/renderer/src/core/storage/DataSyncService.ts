// src/core/storage/DataSyncService.ts
// 数据同步服务 - 支持本地/云端数据同步

import { IFCModel } from '../../types';

/**
 * 同步配置
 */
export interface SyncConfig {
  mode: 'local' | 'cloud' | 'hybrid';
  autoSync: boolean;
  syncInterval: number;  // 毫秒
  conflictResolution: 'local-wins' | 'cloud-wins' | 'manual';
  offlineSupport: boolean;
}

/**
 * 同步状态
 */
export interface SyncStatus {
  isSyncing: boolean;
  lastSyncTime: Date | null;
  pendingChanges: number;
  conflicts: SyncConflict[];
  errors: SyncError[];
}

/**
 * 同步冲突
 */
export interface SyncConflict {
  id: string;
  type: 'model' | 'element' | 'property';
  localVersion: any;
  cloudVersion: any;
  timestamp: Date;
}

/**
 * 同步错误
 */
export interface SyncError {
  id: string;
  message: string;
  code: string;
  timestamp: Date;
  retryable: boolean;
}

/**
 * 变更记录
 */
export interface ChangeRecord {
  id: string;
  operation: 'create' | 'update' | 'delete';
  entityType: 'model' | 'element' | 'property';
  entityId: string;
  data: any;
  timestamp: Date;
  synced: boolean;
}

/**
 * 数据同步服务
 */
export class DataSyncService {
  private config: SyncConfig;
  private status: SyncStatus;
  private changeLog: ChangeRecord[] = [];
  private syncTimer: NodeJS.Timeout | null = null;
  private listeners: Map<string, Function[]> = new Map();

  constructor(config: Partial<SyncConfig> = {}) {
    this.config = {
      mode: 'local',
      autoSync: false,
      syncInterval: 30000,
      conflictResolution: 'manual',
      offlineSupport: true,
      ...config
    };

    this.status = {
      isSyncing: false,
      lastSyncTime: null,
      pendingChanges: 0,
      conflicts: [],
      errors: []
    };

    if (this.config.autoSync) {
      this.startAutoSync();
    }
  }

  /**
   * 初始化同步服务
   */
  async initialize(): Promise<void> {
    console.log('DataSyncService initialized');
    console.log('Mode:', this.config.mode);
    console.log('AutoSync:', this.config.autoSync);
  }

  /**
   * 同步所有数据
   */
  async sync(): Promise<void> {
    if (this.status.isSyncing) {
      console.warn('Sync already in progress');
      return;
    }

    this.status.isSyncing = true;
    this.emit('sync:start', null);

    try {
      switch (this.config.mode) {
        case 'local':
          // 本地模式：仅保存到本地存储
          await this.syncLocal();
          break;
        case 'cloud':
          // 云端模式：同步到云端
          await this.syncCloud();
          break;
        case 'hybrid':
          // 混合模式：先本地，再云端
          await this.syncLocal();
          await this.syncCloud();
          break;
      }

      this.status.lastSyncTime = new Date();
      this.status.pendingChanges = 0;
      this.emit('sync:complete', { timestamp: this.status.lastSyncTime });
    } catch (error) {
      console.error('Sync failed:', error);
      this.status.errors.push({
        id: this.generateId(),
        message: error instanceof Error ? error.message : 'Unknown error',
        code: 'SYNC_FAILED',
        timestamp: new Date(),
        retryable: true
      });
      this.emit('sync:error', error);
    } finally {
      this.status.isSyncing = false;
    }
  }

  /**
   * 本地同步
   */
  private async syncLocal(): Promise<void> {
    // 实现本地存储逻辑
    console.log('Syncing to local storage...');
    // TODO: 实现 IndexedDB 或本地文件存储
  }

  /**
   * 云端同步
   */
  private async syncCloud(): Promise<void> {
    // 实现云端同步逻辑
    console.log('Syncing to cloud...');
    // TODO: 实现 API 调用
  }

  /**
   * 记录变更
   */
  recordChange(record: Omit<ChangeRecord, 'id' | 'timestamp' | 'synced'>): void {
    const change: ChangeRecord = {
      ...record,
      id: this.generateId(),
      timestamp: new Date(),
      synced: false
    };

    this.changeLog.push(change);
    this.status.pendingChanges++;
    this.emit('change:recorded', change);

    if (this.config.autoSync) {
      this.debounceSync();
    }
  }

  /**
   * 防抖同步
   */
  private debounceSync(): void {
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
    }

    this.syncTimer = setTimeout(() => {
      this.sync();
    }, 1000);
  }

  /**
   * 开始自动同步
   */
  startAutoSync(): void {
    if (this.syncTimer) {
      return;
    }

    this.syncTimer = setInterval(() => {
      if (this.status.pendingChanges > 0) {
        this.sync();
      }
    }, this.config.syncInterval);

    console.log('Auto sync started');
  }

  /**
   * 停止自动同步
   */
  stopAutoSync(): void {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
      console.log('Auto sync stopped');
    }
  }

  /**
   * 获取待同步的变更
   */
  getPendingChanges(): ChangeRecord[] {
    return this.changeLog.filter(c => !c.synced);
  }

  /**
   * 获取同步状态
   */
  getStatus(): SyncStatus {
    return { ...this.status };
  }

  /**
   * 解决冲突
   */
  resolveConflict(conflictId: string, resolution: 'local' | 'cloud' | 'custom', customData?: any): void {
    const conflict = this.status.conflicts.find(c => c.id === conflictId);
    if (!conflict) {
      throw new Error(`Conflict ${conflictId} not found`);
    }

    // 移除冲突
    this.status.conflicts = this.status.conflicts.filter(c => c.id !== conflictId);

    this.emit('conflict:resolved', { conflict, resolution, customData });
  }

  /**
   * 导出模型（桌面端 -> Web端格式）
   */
  async exportForWeb(model: IFCModel): Promise<any> {
    // 转换为Web端可用的格式
    return {
      id: model.id,
      name: model.name,
      metadata: model.metadata,
      elements: model.elements.map(e => ({
        expressID: e.expressID,
        type: e.type,
        name: e.name,
        properties: e.properties,
        // 不包含 mesh 数据，仅传输元数据
      }))
    };
  }

  /**
   * 导入模型（Web端 -> 桌面端格式）
   */
  async importFromWeb(data: any): Promise<Partial<IFCModel>> {
    // 从Web端格式转换为完整模型
    return {
      id: data.id,
      name: data.name,
      metadata: data.metadata,
      // 几何数据需要重新生成
    };
  }

  /**
   * 监听事件
   */
  on(event: string, handler: Function): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)!.push(handler);
  }

  /**
   * 取消监听
   */
  off(event: string, handler: Function): void {
    const handlers = this.listeners.get(event);
    if (handlers) {
      const index = handlers.indexOf(handler);
      if (index !== -1) {
        handlers.splice(index, 1);
      }
    }
  }

  /**
   * 触发事件
   */
  private emit(event: string, data: any): void {
    const handlers = this.listeners.get(event);
    if (handlers) {
      handlers.forEach(handler => {
        try {
          handler(data);
        } catch (error) {
          console.error(`Event handler error for ${event}:`, error);
        }
      });
    }
  }

  /**
   * 生成唯一ID
   */
  private generateId(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  /**
   * 销毁服务
   */
  dispose(): void {
    this.stopAutoSync();
    this.listeners.clear();
    this.changeLog = [];
  }
}

// 导出单例
export let dataSyncService: DataSyncService | null = null;

export function initializeDataSync(config?: Partial<SyncConfig>): DataSyncService {
  if (!dataSyncService) {
    dataSyncService = new DataSyncService(config);
  }
  return dataSyncService;
}
