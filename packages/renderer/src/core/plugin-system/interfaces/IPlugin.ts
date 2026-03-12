// src/core/plugin-system/interfaces/IPlugin.ts
// 插件系统核心接口定义

/**
 * 插件上下文
 * 提供给插件的运行环境信息
 */
export interface PluginContext {
  readonly app: IApplication;
  readonly config: PluginConfig;
  readonly logger: ILogger;
  readonly licenseManager: ILicenseManager;
  readonly eventBus: IEventBus;
}

/**
 * 插件配置
 */
export interface PluginConfig {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly type: PluginType;
  readonly description?: string;
  readonly author?: string;
  readonly license?: string;
  readonly dependencies?: string[];
  readonly capabilities: PluginCapability[];
  readonly settings?: Record<string, any>;
}

/**
 * 插件类型
 */
export type PluginType = 
  | 'geometry'    // 几何引擎插件
  | 'renderer'    // 渲染器插件
  | 'io'          // 导入导出插件
  | 'analysis'    // 分析计算插件
  | 'ui'          // UI组件插件
  | 'tool'        // 工具插件
  | 'integration' // 集成插件（商业库）
  | 'workflow';   // 工作流插件

/**
 * 插件能力声明
 */
export interface PluginCapability {
  readonly type: string;
  readonly priority: number;  // 优先级，高优先级覆盖低优先级
  readonly handler: (...args: any[]) => any;
  readonly metadata?: Record<string, any>;
}

/**
 * 插件接口
 * 所有插件必须实现此接口
 */
export interface IPlugin {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly type: PluginType;
  readonly config?: PluginConfig;
  
  /**
   * 初始化插件
   * @param context 插件上下文
   */
  initialize(context: PluginContext): Promise<void>;
  
  /**
   * 激活插件
   */
  activate(): Promise<void>;
  
  /**
   * 停用插件
   */
  deactivate(): Promise<void>;
  
  /**
   * 销毁插件，释放资源
   */
  dispose(): void;
  
  /**
   * 能力声明列表
   */
  readonly capabilities: PluginCapability[];
  
  /**
   * 获取插件设置
   */
  getSettings?(): PluginSettings;
  
  /**
   * 更新插件设置
   */
  updateSettings?(settings: Partial<PluginSettings>): void;
}

/**
 * 插件设置
 */
export interface PluginSettings {
  [key: string]: any;
}

/**
 * 应用接口（提供给插件使用）
 */
export interface IApplication {
  readonly version: string;
  readonly platform: 'electron' | 'web' | 'mobile';
  
  // 获取场景管理器
  getSceneManager(): any;
  
  // 获取几何服务
  getGeometryService(): any;
  
  // 获取UI管理器
  getUIManager(): any;
  
  // 注册UI组件
  registerUIComponent(component: any): void;
  
  // 注册工具
  registerTool(tool: any): void;
  
  // 触发事件
  emit(event: string, ...args: any[]): void;
  
  // 监听事件
  on(event: string, handler: (...args: any[]) => void): void;
  
  // 移除监听
  off(event: string, handler: (...args: any[]) => void): void;
}

/**
 * 日志接口
 */
export interface ILogger {
  debug(message: string, ...args: any[]): void;
  info(message: string, ...args: any[]): void;
  warn(message: string, ...args: any[]): void;
  error(message: string, ...args: any[]): void;
}

/**
 * 许可证管理器接口
 */
export interface ILicenseManager {
  /**
   * 验证许可证
   */
  validateLicense(product: string, licenseKey: string): Promise<boolean>;
  
  /**
   * 获取功能访问权限
   */
  getFeatureAccess(product: string): string[];
  
  /**
   * 检查功能是否授权
   */
  isFeatureLicensed(product: string, feature: string): boolean;
  
  /**
   * 获取许可证信息
   */
  getLicenseInfo(product: string): LicenseInfo | null;
}

/**
 * 许可证信息
 */
export interface LicenseInfo {
  product: string;
  type: 'trial' | 'standard' | 'professional' | 'enterprise';
  validUntil: Date;
  features: string[];
  restrictions?: {
    maxUsers?: number;
    maxProjects?: number;
    maxElements?: number;
  };
}

/**
 * 事件总线接口
 */
export interface IEventBus {
  emit(event: string, data?: any): void;
  on(event: string, handler: (data: any) => void): void;
  off(event: string, handler: (data: any) => void): void;
  once(event: string, handler: (data: any) => void): void;
}
