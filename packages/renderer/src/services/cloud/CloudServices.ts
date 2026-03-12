// src/services/cloud/CloudGeometryService.ts
// 云端几何计算服务 - 将复杂计算 offload 到云端

import { IGeometryService, MeshData, Vector3, BooleanOperation } from '../abstract/IGeometryService';
import * as BABYLON from '@babylonjs/core';

/**
 * 云端服务配置
 */
export interface CloudServiceConfig {
  apiEndpoint: string;
  apiKey: string;
  timeout?: number;
  retryAttempts?: number;
}

/**
 * 云端几何服务
 * 将复杂的几何计算发送到云端服务器执行
 */
export class CloudGeometryService implements IGeometryService {
  private config: Required<CloudServiceConfig>;
  private isInitialized: boolean = false;

  constructor(config: CloudServiceConfig) {
    this.config = {
      timeout: 30000,
      retryAttempts: 3,
      ...config
    };
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    // 验证API密钥
    const isValid = await this.validateApiKey();
    if (!isValid) {
      throw new Error('Invalid API key');
    }

    this.isInitialized = true;
    console.log('Cloud geometry service initialized');
  }

  async createBox(dimensions: Vector3): Promise<MeshData> {
    return this.callCloudAPI('createBox', { dimensions });
  }

  async createCylinder(radius: number, height: number, segments: number = 32): Promise<MeshData> {
    return this.callCloudAPI('createCylinder', { radius, height, segments });
  }

  async createSphere(radius: number, segments: number = 32): Promise<MeshData> {
    return this.callCloudAPI('createSphere', { radius, segments });
  }

  async booleanOperation(operation: BooleanOperation): Promise<MeshData> {
    return this.callCloudAPI('booleanOperation', {
      type: operation.type,
      target: operation.target,
      tool: operation.tool
    });
  }

  async simplifyMesh(mesh: MeshData, targetTriangles: number): Promise<MeshData> {
    return this.callCloudAPI('simplifyMesh', { mesh, targetTriangles });
  }

  async createArcWall(
    center: Vector3,
    radius: number,
    startAngle: number,
    sweepAngle: number,
    height: number,
    thickness: number
  ): Promise<MeshData> {
    return this.callCloudAPI('createArcWall', {
      center, radius, startAngle, sweepAngle, height, thickness
    });
  }

  toBabylonMesh(meshData: MeshData, name: string, scene: BABYLON.Scene): BABYLON.Mesh {
    const mesh = new BABYLON.Mesh(name, scene);
    
    const vertexData = new BABYLON.VertexData();
    vertexData.positions = meshData.positions;
    vertexData.indices = meshData.indices;
    
    if (!meshData.normals) {
      BABYLON.VertexData.ComputeNormals(
        meshData.positions,
        meshData.indices,
        vertexData.normals
      );
    } else {
      vertexData.normals = meshData.normals;
    }
    
    vertexData.applyToMesh(mesh);
    mesh.refreshBoundingInfo();
    
    return mesh;
  }

  dispose(): void {
    this.isInitialized = false;
  }

  /**
   * 调用云端API
   */
  private async callCloudAPI(method: string, params: any): Promise<MeshData> {
    this.ensureInitialized();

    const response = await fetch(`${this.config.apiEndpoint}/geometry/${method}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.config.apiKey}`
      },
      body: JSON.stringify(params)
    });

    if (!response.ok) {
      throw new Error(`Cloud API error: ${response.statusText}`);
    }

    const result = await response.json();
    return result.data;
  }

  /**
   * 验证API密钥
   */
  private async validateApiKey(): Promise<boolean> {
    try {
      const response = await fetch(`${this.config.apiEndpoint}/auth/validate`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${this.config.apiKey}`
        }
      });
      return response.ok;
    } catch (error) {
      console.error('API key validation failed:', error);
      return false;
    }
  }

  private ensureInitialized(): void {
    if (!this.isInitialized) {
      throw new Error('Cloud geometry service not initialized');
    }
  }
}

// src/services/cloud/CollaborationService.ts
// 多人协作服务

export interface CollaborationConfig {
  serverUrl: string;
  projectId: string;
  userId: string;
  userName: string;
}

export interface ModelChange {
  id: string;
  userId: string;
  userName: string;
  operation: 'create' | 'update' | 'delete';
  entityType: string;
  entityId: string;
  data: any;
  timestamp: number;
}

export class CollaborationService {
  private config: CollaborationConfig;
  private socket: WebSocket | null = null;
  private listeners: Map<string, Function[]> = new Map();
  private isConnected: boolean = false;

  constructor(config: CollaborationConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.socket = new WebSocket(`${this.config.serverUrl}/ws/${this.config.projectId}`);

      this.socket.onopen = () => {
        this.isConnected = true;
        console.log('Collaboration service connected');
        this.emit('connected', null);
        resolve();
      };

      this.socket.onmessage = (event) => {
        const change: ModelChange = JSON.parse(event.data);
        this.emit('change', change);
      };

      this.socket.onclose = () => {
        this.isConnected = false;
        this.emit('disconnected', null);
      };

      this.socket.onerror = (error) => {
        reject(error);
      };
    });
  }

  disconnect(): void {
    this.socket?.close();
    this.isConnected = false;
  }

  broadcastChange(change: Omit<ModelChange, 'id' | 'userId' | 'userName' | 'timestamp'>): void {
    if (!this.isConnected) {
      console.warn('Not connected to collaboration server');
      return;
    }

    const fullChange: ModelChange = {
      ...change,
      id: this.generateId(),
      userId: this.config.userId,
      userName: this.config.userName,
      timestamp: Date.now()
    };

    this.socket?.send(JSON.stringify(fullChange));
  }

  on(event: string, handler: Function): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, []);
    }
    this.listeners.get(event)!.push(handler);
  }

  private emit(event: string, data: any): void {
    const handlers = this.listeners.get(event);
    if (handlers) {
      handlers.forEach(handler => handler(data));
    }
  }

  private generateId(): string {
    return Math.random().toString(36).substr(2, 9);
  }
}
