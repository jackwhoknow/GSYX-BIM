// src/services/abstract/IGeometryService.ts
// 几何服务抽象接口 - 支持多种几何引擎

import * as BABYLON from '@babylonjs/core';

/**
 * 网格数据 - 通用格式
 */
export interface MeshData {
  positions: Float32Array;
  indices: Uint32Array;
  normals?: Float32Array;
  uvs?: Float32Array;
}

/**
 * 三维向量
 */
export interface Vector3 {
  x: number;
  y: number;
  z: number;
}

/**
 * 布尔运算类型
 */
export type BooleanOperationType = 'union' | 'subtract' | 'intersect';

/**
 * 布尔运算参数
 */
export interface BooleanOperation {
  type: BooleanOperationType;
  target: MeshData;
  tool: MeshData;
}

/**
 * 几何服务配置
 */
export interface GeometryConfig {
  provider: 'manifold' | 'opencascade' | 'commercial';
  commercialLicense?: string;
}

/**
 * 几何服务接口
 * 抽象层，支持不同的几何引擎实现
 */
export interface IGeometryService {
  /**
   * 初始化服务
   */
  initialize(): Promise<void>;

  /**
   * 创建立方体
   */
  createBox(dimensions: Vector3): Promise<MeshData>;

  /**
   * 创建圆柱体
   */
  createCylinder(radius: number, height: number, segments?: number): Promise<MeshData>;

  /**
   * 创建球体
   */
  createSphere(radius: number, segments?: number): Promise<MeshData>;

  /**
   * 布尔运算
   */
  booleanOperation(operation: BooleanOperation): Promise<MeshData>;

  /**
   * 网格简化
   * @param mesh 输入网格
   * @param targetTriangles 目标三角面数
   */
  simplifyMesh(mesh: MeshData, targetTriangles: number): Promise<MeshData>;

  /**
   * 创建弧形墙（多边形逼近）
   * @param center 圆心
   * @param radius 半径
   * @param startAngle 起始角度（度）
   * @param sweepAngle 扫掠角度（度）
   * @param height 高度
   * @param thickness 厚度
   */
  createArcWall(
    center: Vector3,
    radius: number,
    startAngle: number,
    sweepAngle: number,
    height: number,
    thickness: number
  ): Promise<MeshData>;

  /**
   * 将 MeshData 转换为 Babylon.js 网格
   */
  toBabylonMesh(meshData: MeshData, name: string, scene: BABYLON.Scene): BABYLON.Mesh;

  /**
   * 释放资源
   */
  dispose(): void;
}

/**
 * 几何服务工厂
 * 根据配置创建对应的几何服务实现
 */
export class GeometryServiceFactory {
  static async create(config: GeometryConfig): Promise<IGeometryService> {
    switch (config.provider) {
      case 'manifold': {
        const { ManifoldGeometryService } = await import('../manifold/ManifoldGeometryService');
        return new ManifoldGeometryService();
      }
      case 'opencascade':
        throw new Error('OpenCASCADE not implemented yet');
      case 'commercial':
        throw new Error('Commercial geometry service not implemented yet');
      default:
        const { ManifoldGeometryService } = await import('../manifold/ManifoldGeometryService');
        return new ManifoldGeometryService();
    }
  }
}
