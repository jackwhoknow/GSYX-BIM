// src/services/manifold/ManifoldLoader.ts
// Manifold WASM 模块加载器

import Module from 'manifold-3d';

interface ManifoldAPI {
  Manifold: any;
  Mesh: any;
  CrossSection: any;
  setup: () => void;
}

let manifoldInstance: ManifoldAPI | null = null;
let initializationPromise: Promise<ManifoldAPI> | null = null;

/**
 * 初始化 Manifold WASM 模块
 * 使用单例模式确保只加载一次
 */
export async function initManifold(): Promise<ManifoldAPI> {
  // 如果已经初始化，直接返回
  if (manifoldInstance) {
    return manifoldInstance;
  }

  // 如果正在初始化，等待完成
  if (initializationPromise) {
    return initializationPromise;
  }

  // 开始初始化
  initializationPromise = (async () => {
    try {
      console.log('Loading Manifold WASM module...');
      
      // 加载 WASM 模块
      const module = await Module();
      
      // 设置 Manifold 环境
      module.setup();
      
      manifoldInstance = {
        Manifold: module.Manifold,
        Mesh: module.Mesh,
        CrossSection: module.CrossSection,
        setup: module.setup
      };
      
      console.log('Manifold WASM module loaded successfully');
      return manifoldInstance;
    } catch (error) {
      console.error('Failed to load Manifold WASM module:', error);
      throw error;
    }
  })();

  return initializationPromise;
}

/**
 * 获取 Manifold API 实例
 * 必须先调用 initManifold()
 */
export function getManifold(): ManifoldAPI {
  if (!manifoldInstance) {
    throw new Error('Manifold not initialized. Call initManifold() first.');
  }
  return manifoldInstance;
}

/**
 * 检查 Manifold 是否已初始化
 */
export function isManifoldInitialized(): boolean {
  return manifoldInstance !== null;
}

/**
 * 释放 Manifold 资源
 */
export function disposeManifold(): void {
  manifoldInstance = null;
  initializationPromise = null;
}
