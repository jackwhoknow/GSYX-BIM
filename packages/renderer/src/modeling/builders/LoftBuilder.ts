// src/modeling/builders/LoftBuilder.ts
// 放样建模工具 - 在多个截面间过渡生成曲面

import { IGeometryService, Vector3 } from '../../services/abstract/IGeometryService';
import * as BABYLON from '@babylonjs/core';
import { BIMElement } from './WallBuilder';

/**
 * 放样截面
 */
export interface LoftProfile {
  position: Vector3;    // 截面位置
  rotation?: Vector3;   // 截面旋转（度）
  scale?: Vector3;      // 截面缩放
  points: Vector3[];    // 截面轮廓点（2D，相对坐标）
}

/**
 * 放样参数
 */
export interface LoftParams {
  profiles: LoftProfile[];  // 截面列表（至少2个）
  smooth?: boolean;         // 是否平滑过渡
  segments?: number;        // 分段数
  name?: string;
}

/**
 * 放样建模工具
 */
export class LoftBuilder {
  // Service reserved for future geometry operations
  constructor(private _geometryService: IGeometryService) {
    void this._geometryService;
  }

  /**
   * 创建放样体
   * @param params 放样参数
   * @param scene Babylon.js 场景
   * @returns 放样构件
   */
   async createLoft(params: LoftParams, scene: BABYLON.Scene): Promise<BIMElement> {
    const { profiles, name } = params;
    void params.smooth;  // Mark as used

    // 验证截面
    if (profiles.length < 2) {
      throw new Error('放样至少需要2个截面');
    }

    // 确保所有截面有相同数量的点
    const pointCount = profiles[0].points.length;
    for (let i = 1; i < profiles.length; i++) {
      if (profiles[i].points.length !== pointCount) {
        throw new Error(`截面 ${i} 的点数 (${profiles[i].points.length}) 与第一个截面 (${pointCount}) 不匹配`);
      }
    }

    // 创建放样网格
    const mesh = await this.createLoftMesh(params, scene);

    return {
      id: this.generateUUID(),
      type: 'wall',
      subtype: 'loft',
      name: name || `放样体_${profiles.length}截面`,
      geometry: { mesh },
      parameters: params,
      boundingBox: mesh.getBoundingInfo(),
      visible: true,
      selected: false
    };
  }

  /**
   * 创建放样网格
   * 使用线性插值在截面间创建过渡
   */
  private async createLoftMesh(
    params: LoftParams,
    scene: BABYLON.Scene
  ): Promise<BABYLON.Mesh> {
    const { profiles } = params;
    const segments = params.segments ?? 16;  // 提供默认值
    
    // 创建顶点数据
    const positions: number[] = [];
    const indices: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];

    const profileCount = profiles.length;
    const pointCount = profiles[0].points.length;

    // 为每个截面间的过渡生成顶点
    for (let p = 0; p < profileCount - 1; p++) {
      const profile1 = profiles[p];
      const profile2 = profiles[p + 1];

      for (let s = 0; s <= segments; s++) {
        const t = s / segments;
        
        // 在当前位置插值截面
        for (let i = 0; i < pointCount; i++) {
          const point1 = this.transformPoint(profile1.points[i], profile1);
          const point2 = this.transformPoint(profile2.points[i], profile2);
          
          // 线性插值
          const interpolated = this.lerpVector3(point1, point2, t);
          
          positions.push(interpolated.x, interpolated.y, interpolated.z);
          
          // UV坐标
          uvs.push(i / (pointCount - 1), (p * segments + s) / ((profileCount - 1) * segments));
        }
      }
    }

    // 生成索引（三角形）
    const vertsPerSegment = pointCount;
    
    for (let p = 0; p < profileCount - 1; p++) {
      for (let s = 0; s < segments; s++) {
        const baseIndex = (p * (segments + 1) + s) * vertsPerSegment;
        const nextBaseIndex = (p * (segments + 1) + s + 1) * vertsPerSegment;

        for (let i = 0; i < pointCount; i++) {
          const nextI = (i + 1) % pointCount;

          // 两个三角形组成四边形
          // 三角形1
          indices.push(
            baseIndex + i,
            nextBaseIndex + i,
            baseIndex + nextI
          );

          // 三角形2
          indices.push(
            baseIndex + nextI,
            nextBaseIndex + i,
            nextBaseIndex + nextI
          );
        }
      }
    }

    // 计算法线
    BABYLON.VertexData.ComputeNormals(
      new Float32Array(positions),
      new Uint32Array(indices),
      normals
    );

    // 创建 Babylon.js 网格
    const mesh = new BABYLON.Mesh(`loft_${Date.now()}`, scene);
    
    const vertexData = new BABYLON.VertexData();
    vertexData.positions = new Float32Array(positions);
    vertexData.indices = new Uint32Array(indices);
    vertexData.normals = new Float32Array(normals);
    vertexData.uvs = new Float32Array(uvs);
    
    vertexData.applyToMesh(mesh);
    mesh.refreshBoundingInfo();

    return mesh;
  }

  /**
   * 变换点（应用位置、旋转、缩放）
   */
  private transformPoint(point: Vector3, profile: LoftProfile): Vector3 {
    let result = { ...point };

    // 应用缩放
    if (profile.scale) {
      result.x *= profile.scale.x;
      result.y *= profile.scale.y;
      result.z *= profile.scale.z;
    }

    // 应用旋转（简化：仅Y轴旋转）
    if (profile.rotation) {
      const radY = (profile.rotation.y * Math.PI) / 180;
      const cosY = Math.cos(radY);
      const sinY = Math.sin(radY);
      
      const x = result.x * cosY - result.z * sinY;
      const z = result.x * sinY + result.z * cosY;
      result.x = x;
      result.z = z;
    }

    // 应用位置
    result.x += profile.position.x;
    result.y += profile.position.y;
    result.z += profile.position.z;

    return result;
  }

  /**
   * 线性插值
   */
  private lerpVector3(a: Vector3, b: Vector3, t: number): Vector3 {
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t
    };
  }

  /**
   * 创建矩形截面
   * @param width 宽度
   * @param height 高度
   * @param position 位置
   * @param rotation 旋转
   */
  static createRectangularProfile(
    width: number,
    height: number,
    position: Vector3,
    rotation?: Vector3
  ): LoftProfile {
    const w = width / 2;
    const h = height / 2;

    return {
      position,
      rotation,
      points: [
        { x: -w, y: -h, z: 0 },
        { x: w, y: -h, z: 0 },
        { x: w, y: h, z: 0 },
        { x: -w, y: h, z: 0 }
      ]
    };
  }

  /**
   * 创建圆形截面
   * @param radius 半径
   * @param position 位置
   * @param rotation 旋转
   * @param segments 分段数
   */
  static createCircularProfile(
    radius: number,
    position: Vector3,
    rotation?: Vector3,
    segments: number = 16
  ): LoftProfile {
    const points: Vector3[] = [];

    for (let i = 0; i < segments; i++) {
      const angle = (2 * Math.PI * i) / segments;
      points.push({
        x: radius * Math.cos(angle),
        y: radius * Math.sin(angle),
        z: 0
      });
    }

    return { position, rotation, points };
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
