// src/modeling/builders/WallBuilder.ts
// 墙体建模工具 - 支持直墙和弧形墙

import { IGeometryService, Vector3, MeshData } from '../../services/abstract/IGeometryService';
import * as BABYLON from '@babylonjs/core';

/**
 * 直墙参数
 */
export interface StraightWallParams {
  type: 'straight';
  startPoint: Vector3;
  endPoint: Vector3;
  height: number;      // mm
  thickness: number;   // mm
  baseElevation?: number; // mm，默认0
}

/**
 * 弧形墙参数
 */
export interface ArcWallParams {
  type: 'arc';
  center: Vector3;     // 圆心
  radius: number;      // 半径（mm）
  startAngle: number;  // 起始角度（度）
  sweepAngle: number;  // 扫掠角度（度），正数为逆时针
  height: number;      // mm
  thickness: number;   // mm
  baseElevation?: number; // mm，默认0
}

export type WallParams = StraightWallParams | ArcWallParams;

/**
 * BIM构件数据
 */
export interface BIMElement {
  id: string;
  type: 'wall' | 'window' | 'door' | 'slab' | 'column';
  subtype?: string;
  name: string;
  geometry: {
    mesh?: BABYLON.Mesh;
    meshData?: MeshData;
  };
  parameters: WallParams | any;
  boundingBox?: BABYLON.BoundingInfo;
  parent?: string;  // 父构件ID
  children?: string[];  // 子构件ID列表
  visible: boolean;
  selected: boolean;
}

/**
 * 墙体建模工具
 */
export class WallBuilder {
  constructor(private geometryService: IGeometryService) {}

  /**
   * 创建墙体
   */
  async createWall(params: WallParams, scene: BABYLON.Scene): Promise<BIMElement> {
    switch (params.type) {
      case 'straight':
        return this.createStraightWall(params, scene);
      case 'arc':
        return this.createArcWall(params, scene);
      default:
        throw new Error(`Unsupported wall type: ${(params as any).type}`);
    }
  }

  /**
   * 创建直墙
   */
  private async createStraightWall(
    params: StraightWallParams, 
    scene: BABYLON.Scene
  ): Promise<BIMElement> {
    const { startPoint, endPoint, height, thickness, baseElevation = 0 } = params;
    
    // 计算墙体长度
    const length = Math.sqrt(
      Math.pow(endPoint.x - startPoint.x, 2) +
      Math.pow(endPoint.z - startPoint.z, 2)
    );
    
    // 计算墙体方向角度
    const direction = {
      x: (endPoint.x - startPoint.x) / length,
      z: (endPoint.z - startPoint.z) / length
    };
    const angle = Math.atan2(direction.z, direction.x);
    
    // 使用 Manifold 创建立方体
    const meshData = await this.geometryService.createBox({
      x: length,
      y: height,
      z: thickness
    });
    
    // 转换为 Babylon.js 网格
    const mesh = this.geometryService.toBabylonMesh(
      meshData,
      `wall_${Date.now()}`,
      scene
    );
    
    // 旋转和平移墙体
    mesh.rotation.y = -angle;  // Babylon.js 使用左手坐标系
    mesh.position.set(
      (startPoint.x + endPoint.x) / 2,
      baseElevation + height / 2,
      (startPoint.z + endPoint.z) / 2
    );
    
    // 刷新包围盒
    mesh.refreshBoundingInfo();
    
    return {
      id: this.generateUUID(),
      type: 'wall',
      subtype: 'straight',
      name: `直墙_${Math.round(length)}x${height}`,
      geometry: { mesh, meshData },
      parameters: params,
      boundingBox: mesh.getBoundingInfo(),
      visible: true,
      selected: false
    };
  }

  /**
   * 创建弧形墙
   */
  private async createArcWall(
    params: ArcWallParams,
    scene: BABYLON.Scene
  ): Promise<BIMElement> {
    const { center, radius, startAngle, sweepAngle, height, thickness, baseElevation = 0 } = params;
    
    // 使用几何服务创建弧形墙
    const meshData = await this.geometryService.createArcWall(
      center,
      radius,
      startAngle,
      sweepAngle,
      height,
      thickness
    );
    
    // 转换为 Babylon.js 网格
    const mesh = this.geometryService.toBabylonMesh(
      meshData,
      `arc_wall_${Date.now()}`,
      scene
    );
    
    // 平移到正确高度
    mesh.position.y = baseElevation;
    
    // 刷新包围盒
    mesh.refreshBoundingInfo();
    
    return {
      id: this.generateUUID(),
      type: 'wall',
      subtype: 'arc',
      name: `弧形墙_R${Math.round(radius)}_${sweepAngle}度`,
      geometry: { mesh, meshData },
      parameters: params,
      boundingBox: mesh.getBoundingInfo(),
      visible: true,
      selected: false
    };
  }

  /**
   * 生成 UUID
   */
  private generateUUID(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }
}
