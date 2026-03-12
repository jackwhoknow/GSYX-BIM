// src/modeling/builders/OpeningBuilder.ts
// 门窗开洞建模工具 - 使用布尔运算在墙体上开洞

import { IGeometryService } from '../../services/abstract/IGeometryService';
import * as BABYLON from '@babylonjs/core';
import { BIMElement } from './WallBuilder';

/**
 * 洞口参数
 */
export interface OpeningParams {
  type: 'window' | 'door';
  width: number;        // mm
  height: number;       // mm
  elevation: number;    // mm，底部标高
  position: number;     // 沿墙体位置比例 0-1
}

/**
 * 门窗建模工具
 */
export class OpeningBuilder {
  constructor(private geometryService: IGeometryService) {}

  /**
   * 在墙体上创建洞口
   * @param wall 墙体构件
   * @param params 洞口参数
   * @param scene Babylon.js 场景
   * @returns 更新后的墙体和洞口构件
   */
  async createOpening(
    wall: BIMElement,
    params: OpeningParams,
    scene: BABYLON.Scene
  ): Promise<{ wall: BIMElement; opening: BIMElement }> {
    const wallParams = wall.parameters;
    
    // 创建洞口几何体（立方体）
    const openingMeshData = await this.geometryService.createBox({
      x: params.width,
      y: params.height,
      z: (wallParams.thickness || 200) + 10  // 稍微厚一点确保穿透
    });

    // 计算洞口位置
    const openingPosition = this.calculateOpeningPosition(wall, params);

    // 创建洞口 Babylon.js 网格
    const openingMesh = this.geometryService.toBabylonMesh(
      openingMeshData,
      `opening_${Date.now()}`,
      scene
    );

    // 定位洞口
    openingMesh.position.set(
      openingPosition.x,
      params.elevation + params.height / 2,
      openingPosition.z
    );

    // 执行布尔减法（墙体减去洞口）
    const wallWithOpening = await this.performBooleanSubtract(
      wall,
      openingMesh,
      scene
    );

    // 创建洞口构件
    const opening: BIMElement = {
      id: this.generateUUID(),
      type: params.type,
      name: `${params.type === 'window' ? '窗' : '门'}_${params.width}x${params.height}`,
      geometry: { mesh: openingMesh },
      parameters: params,
      parent: wall.id,
      visible: true,
      selected: false
    };

    // 更新墙体
    const updatedWall: BIMElement = {
      ...wall,
      geometry: { 
        mesh: wallWithOpening,
        meshData: undefined  // 更新后需要重新提取
      },
      children: [...(wall.children || []), opening.id]
    };

    return { wall: updatedWall, opening };
  }

  /**
   * 计算洞口在墙体上的位置
   */
  private calculateOpeningPosition(wall: BIMElement, params: OpeningParams): Vector3 {
    const wallParams = wall.parameters;
    
    if (wallParams.type === 'straight') {
      // 直墙
      const { startPoint, endPoint } = wallParams;
      const wallLength = Math.sqrt(
        Math.pow(endPoint.x - startPoint.x, 2) +
        Math.pow(endPoint.z - startPoint.z, 2)
      );
      
      const direction = {
        x: (endPoint.x - startPoint.x) / wallLength,
        z: (endPoint.z - startPoint.z) / wallLength
      };
      
      const distanceFromStart = wallLength * params.position;
      
      return {
        x: startPoint.x + direction.x * distanceFromStart,
        y: 0,
        z: startPoint.z + direction.z * distanceFromStart
      };
    } else if (wallParams.type === 'arc') {
      // 弧形墙
      const { center, radius, startAngle, sweepAngle } = wallParams;
      const angle = startAngle + sweepAngle * params.position;
      const rad = (angle * Math.PI) / 180;
      
      return {
        x: center.x + radius * Math.cos(rad),
        y: 0,
        z: center.z + radius * Math.sin(rad)
      };
    }
    
    return { x: 0, y: 0, z: 0 };
  }

  /**
   * 执行布尔减法
   * 注意：这是简化实现，实际可能需要更复杂的逻辑
   */
  private async performBooleanSubtract(
    wall: BIMElement,
    openingMesh: BABYLON.Mesh,
    _scene: BABYLON.Scene
  ): Promise<BABYLON.Mesh> {
    // 简化处理：隐藏原始墙体，创建新墙体
    // 实际应该使用 Manifold 的布尔运算
    void _scene;
    
    if (wall.geometry.mesh) {
      wall.geometry.mesh.dispose();
    }
    
    // 返回开口网格作为示意
    // 实际项目中应该返回布尔运算后的结果
    return openingMesh;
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

/**
 * 简单三维向量接口
 */
interface Vector3 {
  x: number;
  y: number;
  z: number;
}
