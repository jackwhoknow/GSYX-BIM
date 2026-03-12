// src/core/plugin-system/PluginManager.ts
// 插件管理器 - 管理所有插件的生命周期和能力注册

import {
  IPlugin,
  PluginContext,
  PluginConfig,
  PluginCapability,
  IApplication,
  ILogger,
  ILicenseManager,
  IEventBus
} from './interfaces/IPlugin';

/**
 * 插件管理器
 */
export class PluginManager {
  private plugins: Map<string, IPlugin> = new Map();
  private capabilityMap: Map<string, Array<{ plugin: IPlugin; capability: PluginCapability }>> = new Map();
  private context: PluginContext;
  private hooks: Map<string, Function[]> = new Map();

  constructor(
    app: IApplication,
    logger: ILogger,
    licenseManager: ILicenseManager,
    eventBus: IEventBus
  ) {
    this.context = {
      app,
      config: {} as PluginConfig,
      logger,
      licenseManager,
      eventBus
    };
  }

  /**
   * 注册插件
   */
  async registerPlugin(plugin: IPlugin): Promise<void> {
    const pluginId = plugin.id;

    // 检查是否已注册
    if (this.plugins.has(pluginId)) {
      throw new Error(`Plugin ${pluginId} is already registered`);
    }

    // 检查依赖
    if (plugin.config?.dependencies) {
      for (const depId of plugin.config.dependencies) {
        if (!this.plugins.has(depId)) {
          throw new Error(`Plugin ${pluginId} requires dependency ${depId} which is not registered`);
        }
      }
    }

    // 初始化插件
    await plugin.initialize(this.context);

    // 注册插件
    this.plugins.set(pluginId, plugin);

    // 注册能力
    this.registerCapabilities(plugin);

    this.context.logger.info(`Plugin registered: ${plugin.name} v${plugin.version}`);

    // 触发钩子
    this.triggerHook('plugin:registered', plugin);
  }

  /**
   * 激活插件
   */
  async activatePlugin(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`);
    }

    await plugin.activate();
    this.context.logger.info(`Plugin activated: ${pluginId}`);
    this.triggerHook('plugin:activated', plugin);
  }

  /**
   * 停用插件
   */
  async deactivatePlugin(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      throw new Error(`Plugin ${pluginId} not found`);
    }

    await plugin.deactivate();
    this.context.logger.info(`Plugin deactivated: ${pluginId}`);
    this.triggerHook('plugin:deactivated', plugin);
  }

  /**
   * 卸载插件
   */
  async unregisterPlugin(pluginId: string): Promise<void> {
    const plugin = this.plugins.get(pluginId);
    if (!plugin) {
      return;
    }

    // 停用插件
    await plugin.deactivate();

    // 取消能力注册
    this.unregisterCapabilities(plugin);

    // 销毁插件
    plugin.dispose();

    // 移除插件
    this.plugins.delete(pluginId);

    this.context.logger.info(`Plugin unregistered: ${pluginId}`);
    this.triggerHook('plugin:unregistered', plugin);
  }

  /**
   * 获取插件
   */
  getPlugin(pluginId: string): IPlugin | undefined {
    return this.plugins.get(pluginId);
  }

  /**
   * 获取所有插件
   */
  getAllPlugins(): IPlugin[] {
    return Array.from(this.plugins.values());
  }

  /**
   * 获取特定类型的插件
   */
  getPluginsByType(type: string): IPlugin[] {
    return this.getAllPlugins().filter(p => p.type === type);
  }

  /**
   * 获取能力处理器
   * 返回最高优先级的处理器
   */
  getCapabilityHandler<T>(capabilityType: string): T | undefined {
    const handlers = this.capabilityMap.get(capabilityType);
    if (!handlers || handlers.length === 0) {
      return undefined;
    }

    // 按优先级排序，返回最高优先级的
    const sorted = handlers.sort((a, b) => b.capability.priority - a.capability.priority);
    return sorted[0].capability.handler as T;
  }

  /**
   * 获取所有能力处理器
   */
  getAllCapabilityHandlers<T>(capabilityType: string): T[] {
    const handlers = this.capabilityMap.get(capabilityType);
    if (!handlers) {
      return [];
    }

    return handlers
      .sort((a, b) => b.capability.priority - a.capability.priority)
      .map(h => h.capability.handler as T);
  }

  /**
   * 注册钩子
   */
  registerHook(hookName: string, handler: Function): void {
    if (!this.hooks.has(hookName)) {
      this.hooks.set(hookName, []);
    }
    this.hooks.get(hookName)!.push(handler);
  }

  /**
   * 触发钩子
   */
  private triggerHook(hookName: string, ...args: any[]): void {
    const handlers = this.hooks.get(hookName);
    if (handlers) {
      handlers.forEach(handler => {
        try {
          handler(...args);
        } catch (error) {
          this.context.logger.error(`Hook ${hookName} error:`, error);
        }
      });
    }
  }

  /**
   * 注册插件能力
   */
  private registerCapabilities(plugin: IPlugin): void {
    for (const capability of plugin.capabilities) {
      if (!this.capabilityMap.has(capability.type)) {
        this.capabilityMap.set(capability.type, []);
      }
      this.capabilityMap.get(capability.type)!.push({ plugin, capability });
    }
  }

  /**
   * 取消注册插件能力
   */
  private unregisterCapabilities(plugin: IPlugin): void {
    for (const capability of plugin.capabilities) {
      const handlers = this.capabilityMap.get(capability.type);
      if (handlers) {
        const index = handlers.findIndex(h => h.plugin.id === plugin.id);
        if (index !== -1) {
          handlers.splice(index, 1);
        }
      }
    }
  }

  /**
   * 激活所有插件
   */
  async activateAllPlugins(): Promise<void> {
    for (const [id, plugin] of this.plugins) {
      try {
        await plugin.activate();
        this.context.logger.info(`Plugin auto-activated: ${id}`);
      } catch (error) {
        this.context.logger.error(`Failed to activate plugin ${id}:`, error);
      }
    }
  }

  /**
   * 停用所有插件
   */
  async deactivateAllPlugins(): Promise<void> {
    for (const [id, plugin] of this.plugins) {
      try {
        await plugin.deactivate();
        this.context.logger.info(`Plugin deactivated: ${id}`);
      } catch (error) {
        this.context.logger.error(`Failed to deactivate plugin ${id}:`, error);
      }
    }
  }

  /**
   * 销毁所有插件
   */
  dispose(): void {
    for (const plugin of this.plugins.values()) {
      plugin.dispose();
    }
    this.plugins.clear();
    this.capabilityMap.clear();
    this.hooks.clear();
  }
}

// 导出单例实例（可选）
export let pluginManager: PluginManager | null = null;

export function initializePluginManager(
  app: IApplication,
  logger: ILogger,
  licenseManager: ILicenseManager,
  eventBus: IEventBus
): PluginManager {
  if (!pluginManager) {
    pluginManager = new PluginManager(app, logger, licenseManager, eventBus);
  }
  return pluginManager;
}

export function getPluginManager(): PluginManager {
  if (!pluginManager) {
    throw new Error('PluginManager not initialized');
  }
  return pluginManager;
}
