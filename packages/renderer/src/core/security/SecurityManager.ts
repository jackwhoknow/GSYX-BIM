// src/core/security/SecurityManager.ts
// 安全管理器 - 处理加密、权限、敏感数据保护

/**
 * 加密配置
 */
export interface EncryptionConfig {
  algorithm: 'AES-GCM' | 'AES-CBC';
  keyLength: number;
  ivLength: number;
}

/**
 * 用户权限
 */
export enum UserPermission {
  VIEW = 'view',
  EDIT = 'edit',
  DELETE = 'delete',
  EXPORT = 'export',
  SHARE = 'share',
  ADMIN = 'admin'
}

/**
 * 访问控制策略
 */
export interface AccessPolicy {
  resourceId: string;
  userId: string;
  permissions: UserPermission[];
  expiresAt?: Date;
  constraints?: {
    readonly?: boolean;
    watermark?: boolean;
    timeLimit?: number;  // 分钟
    ipWhitelist?: string[];
  };
}

/**
 * 安全管理器
 */
export class SecurityManager {
  private masterKey: CryptoKey | null = null;
  private config: EncryptionConfig;
  private accessPolicies: Map<string, AccessPolicy> = new Map();

  constructor(config: Partial<EncryptionConfig> = {}) {
    this.config = {
      algorithm: 'AES-GCM',
      keyLength: 256,
      ivLength: 12,
      ...config
    };
  }

  /**
   * 初始化安全模块
   */
  async initialize(): Promise<void> {
    // 生成或加载主密钥
    this.masterKey = await this.generateKey();
    console.log('SecurityManager initialized');
  }

  /**
   * 生成加密密钥
   */
  private async generateKey(): Promise<CryptoKey> {
    return await crypto.subtle.generateKey(
      {
        name: this.config.algorithm,
        length: this.config.keyLength
      },
      true,  // extractable
      ['encrypt', 'decrypt']
    );
  }

  /**
   * 加密数据
   */
  async encrypt(data: ArrayBuffer | string): Promise<{ ciphertext: ArrayBuffer; iv: Uint8Array }> {
    if (!this.masterKey) {
      throw new Error('SecurityManager not initialized');
    }

    const iv = crypto.getRandomValues(new Uint8Array(this.config.ivLength));
    const encoder = new TextEncoder();
    const dataBuffer = typeof data === 'string' ? encoder.encode(data) : data;

    const ciphertext = await crypto.subtle.encrypt(
      {
        name: this.config.algorithm,
        iv
      },
      this.masterKey,
      dataBuffer
    );

    return { ciphertext, iv };
  }

  /**
   * 解密数据
   */
  async decrypt(ciphertext: ArrayBuffer, iv: Uint8Array): Promise<ArrayBuffer> {
    if (!this.masterKey) {
      throw new Error('SecurityManager not initialized');
    }

    return await crypto.subtle.decrypt(
      {
        name: this.config.algorithm,
        iv: iv as BufferSource
      },
      this.masterKey,
      ciphertext
    );
  }

  /**
   * 加密字符串并返回Base64
   */
  async encryptToBase64(data: string): Promise<string> {
    const { ciphertext, iv } = await this.encrypt(data);
    const combined = new Uint8Array(iv.length + ciphertext.byteLength);
    combined.set(iv);
    combined.set(new Uint8Array(ciphertext), iv.length);
    
    return btoa(String.fromCharCode(...combined));
  }

  /**
   * 从Base64解密字符串
   */
  async decryptFromBase64(encryptedBase64: string): Promise<string> {
    const combined = new Uint8Array(
      atob(encryptedBase64).split('').map(c => c.charCodeAt(0))
    );
    
    const iv = combined.slice(0, this.config.ivLength);
    const ciphertext = combined.slice(this.config.ivLength);
    
    const decrypted = await this.decrypt(ciphertext.buffer, iv);
    const decoder = new TextDecoder();
    return decoder.decode(decrypted);
  }

  /**
   * 创建访问策略
   */
  createAccessPolicy(policy: Omit<AccessPolicy, 'resourceId'> & { resourceId: string }): string {
    const policyId = this.generateId();
    this.accessPolicies.set(policyId, policy as AccessPolicy);
    return policyId;
  }

  /**
   * 检查权限
   */
  checkPermission(policyId: string, permission: UserPermission): boolean {
    const policy = this.accessPolicies.get(policyId);
    if (!policy) {
      return false;
    }

    // 检查是否过期
    if (policy.expiresAt && policy.expiresAt < new Date()) {
      return false;
    }

    return policy.permissions.includes(permission) || 
           policy.permissions.includes(UserPermission.ADMIN);
  }

  /**
   * 撤销访问权限
   */
  revokeAccess(policyId: string): void {
    this.accessPolicies.delete(policyId);
  }

  /**
   * 安全存储数据（使用Web Storage加密）
   */
  async secureStore(key: string, data: string): Promise<void> {
    const encrypted = await this.encryptToBase64(data);
    localStorage.setItem(`secure_${key}`, encrypted);
  }

  /**
   * 从安全存储读取数据
   */
  async secureRetrieve(key: string): Promise<string | null> {
    const encrypted = localStorage.getItem(`secure_${key}`);
    if (!encrypted) {
      return null;
    }
    return await this.decryptFromBase64(encrypted);
  }

  /**
   * 清理安全存储
   */
  clearSecureStorage(): void {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('secure_')) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach(key => localStorage.removeItem(key));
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
   * 销毁安全模块
   */
  dispose(): void {
    this.masterKey = null;
    this.accessPolicies.clear();
    this.clearSecureStorage();
  }
}

// 导出单例
export let securityManager: SecurityManager | null = null;

export function initializeSecurity(config?: Partial<EncryptionConfig>): SecurityManager {
  if (!securityManager) {
    securityManager = new SecurityManager(config);
  }
  return securityManager;
}

export function getSecurityManager(): SecurityManager {
  if (!securityManager) {
    throw new Error('SecurityManager not initialized');
  }
  return securityManager;
}
