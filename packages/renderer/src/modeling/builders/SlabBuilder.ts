// src/modeling/builders/SlabBuilder.ts
// 楼板建模工具

import { IGeometryService, Vector3 } from '../../services/abstract/IGeometryService';
import * as BABYLON from '@babylonjs/core';
import { BIMElement } from './WallBuilder';

/**
 * 楼板参数
 */
export interface SlabParams {
  boundary: Vector3[];    // 多边形边界点（顺时针或逆时针）
  thickness: number;      // mm
  elevation: number;      // mm，顶部标高
  name?: string;          // 楼板名称
}

/**
 * 楼板建模工具
 */
export class SlabBuilder {
  constructor(private geometryService: IGeometryService) {}

  /**
   * 创建楼板
   * @param params 楼板参数
   * @param scene Babylon.js 场景
   * @returns 楼板构件
   */
  async createSlab(params: SlabParams, scene: BABYLON.Scene): Promise<BIMElement> {
    const { boundary, thickness, elevation, name } = params;

    // 验证边界点
    if (boundary.length < 3) {
      throw new Error('楼板边界至少需要3个点');
    }

    // 使用 Manifold 创建楼板
    const { CrossSection } = await this.getManifold();

    // 创建2D截面（多边形）
    const profile = boundary.map(p => [p.x, p.z] as [number, number]);
    
    // 确保多边形闭合
    if (profile[0][0] !== profile[profile.length - 1][0] ||
        profile[0][1] !== profile[profile.length - 1][1]) {
      profile.push([...profile[0]]);
    }

    // 创建截面并拉伸
    const crossSection = new CrossSection(profile, true);
    const slab = crossSection.extrude(-thickness);  // 向下拉伸（负厚度）

    // 转换为 MeshData
    const meshData = this.manifoldToMeshData(slab);

    // 转换为 Babylon.js 网格
    const mesh = this.geometryService.toBabylonMesh(
      meshData,
      `slab_${Date.now()}`,
      scene
    );

    // 设置位置（顶部标高）
    mesh.position.y = elevation;

    // 刷新包围盒
    mesh.refreshBoundingInfo();

    return {
      id: this.generateUUID(),
      type: 'slab',
      name: name || `楼板_${thickness}mm`,
      geometry: { mesh, meshData },
      parameters: params,
      boundingBox: mesh.getBoundingInfo(),
      visible: true,
      selected: false
    };
  }

  /**
   * 创建矩形楼板（快捷方法）
   * @param width 宽度（mm）
   * @param depth 深度（mm）
   * @param thickness 厚度（mm）
   * @param elevation 标高（mm）
   * @param scene Babylon.js 场景
   * @returns 楼板构件
   */
  async createRectangularSlab(
    width: number,
    depth: number,
    thickness: number,
    elevation: number,
    scene: BABYLON.Scene
  ): Promise<BIMElement> {
    // 创建矩形边界（中心在原点）
    const halfWidth = width / 2;
    const halfDepth = depth / 2;
    
    const boundary: Vector3[] = [
      { x: -halfWidth, y: 0, z: -halfDepth },
      { x: halfWidth, y: 0, z: -halfDepth },
      { x: halfWidth, y: 0, z: halfDepth },
      { x: -halfWidth, y: 0, z: halfDepth }
    ];

    return this.createSlab({
      boundary,
      thickness,
      elevation,
      name: `楼板_${width}x${depth}`
    }, scene);
  }

  /**
   * 获取 Manifold API
   */
  private async getManifold(): Promise<any> {
    const { getManifold } = await import('../../services/manifold/ManifoldLoader');
    return getManifold();
  }

  /**
   * 将 Manifold 对象转换为 MeshData
   */
  private manifoldToMeshData(manifold: any): any {
    const mesh = manifold.toMesh();
    
    return {
      positions: new Float32Array(mesh.vertProperties),
      indices: new Uint32Array(mesh.triVerts),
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
