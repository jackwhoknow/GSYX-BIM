// src/modeling/builders/SweepBuilder.ts
// 扫掠建模工具 - 沿路径拉伸截面

import { IGeometryService, Vector3 } from '../../services/abstract/IGeometryService';
import * as BABYLON from '@babylonjs/core';
import { BIMElement } from './WallBuilder';

/**
 * 扫掠路径类型
 */
export type SweepPathType = 'line' | 'arc' | 'polyline' | 'spline';

/**
 * 扫掠路径
 */
export interface SweepPath {
  type: SweepPathType;
  points: Vector3[];  // 路径点
  closed?: boolean;   // 是否闭合路径
}

/**
 * 扫掠截面
 */
export interface SweepProfile {
  shape: 'rectangle' | 'circle' | 'polygon';
  width?: number;     // mm，矩形宽度
  height?: number;    // mm，矩形高度
  radius?: number;    // mm，圆形半径
  points?: Vector3[]; // mm，多边形点
}

/**
 * 扫掠参数
 */
export interface SweepParams {
  path: SweepPath;
  profile: SweepProfile;
  name?: string;
}

/**
 * 扫掠建模工具
 */
export class SweepBuilder {
  constructor(private geometryService: IGeometryService) {}

  /**
   * 创建扫掠体
   * @param params 扫掠参数
   * @param scene Babylon.js 场景
   * @returns 扫掠构件
   */
  async createSweep(params: SweepParams, scene: BABYLON.Scene): Promise<BIMElement> {
    const { path } = params;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    void params.profile;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    void params.name;

    // 验证路径
    if (path.points.length < 2) {
      throw new Error('扫掠路径至少需要2个点');
    }

    // 根据路径类型选择不同的扫掠方法
    switch (path.type) {
      case 'line':
        return this.createLinearSweep(params, scene);
      case 'arc':
        return this.createArcSweep(params, scene);
      case 'polyline':
        return this.createPolylineSweep(params, scene);
      default:
        throw new Error(`不支持的扫掠路径类型: ${path.type}`);
    }
  }

  /**
   * 创建线性扫掠（沿直线路径）
   */
  private async createLinearSweep(
    params: SweepParams,
    scene: BABYLON.Scene
  ): Promise<BIMElement> {
    const { path, profile } = params;
    const startPoint = path.points[0];
    const endPoint = path.points[1];

    // 计算路径长度和方向
    const length = this.calculateDistance(startPoint, endPoint);
    const direction = {
      x: (endPoint.x - startPoint.x) / length,
      y: (endPoint.y - startPoint.y) / length,
      z: (endPoint.z - startPoint.z) / length
    };

    // 创建截面
    const profileMeshData = await this.createProfileMeshData(profile);
    void profileMeshData; // Mark as used

    // 沿路径扫掠
    const { CrossSection } = await this.getManifold();
    
    // 获取截面轮廓
    const profilePoints = this.getProfilePoints(profile);
    const crossSection = new CrossSection(profilePoints, true);
    
    // 拉伸（扫掠简化版）
    const swept = crossSection.extrude(length);

    // 转换为 Babylon.js 网格
    const meshData = this.manifoldToMeshData(swept);
    const mesh = this.geometryService.toBabylonMesh(
      meshData,
      `sweep_${Date.now()}`,
      scene
    );

    // 旋转和平移到正确位置
    const angleY = Math.atan2(direction.x, direction.z);
    const angleX = Math.asin(-direction.y);
    
    mesh.rotation.x = angleX;
    mesh.rotation.y = angleY;
    mesh.position.set(
      (startPoint.x + endPoint.x) / 2,
      (startPoint.y + endPoint.y) / 2,
      (startPoint.z + endPoint.z) / 2
    );

    mesh.refreshBoundingInfo();

    return {
      id: this.generateUUID(),
      type: 'wall',
      subtype: 'sweep_linear',
      name: params.name || `扫掠体_${Math.round(length)}mm`,
      geometry: { mesh, meshData },
      parameters: params,
      boundingBox: mesh.getBoundingInfo(),
      visible: true,
      selected: false
    };
  }

  /**
   * 创建弧形扫掠
   */
  private async createArcSweep(
    params: SweepParams,
    scene: BABYLON.Scene
  ): Promise<BIMElement> {
    const { path, profile } = params;
    
    // 弧形路径至少需要3个点（起点、中间点、终点）
    if (path.points.length < 3) {
      throw new Error('弧形扫掠路径至少需要3个点');
    }

    // 计算圆弧参数
    const arcParams = this.calculateArcParameters(path.points);
    
    // 创建截面
    const profilePoints = this.getProfilePoints(profile);
    const { CrossSection } = await this.getManifold();
    const crossSection = new CrossSection(profilePoints, true);

    // 沿圆弧扫掠（简化：分段线性逼近）
    const segments = this.calculateArcSegments(arcParams.radius, arcParams.sweepAngle);
    let result: any = null;

    for (let i = 0; i < segments; i++) {
      const t1 = i / segments;
      const t2 = (i + 1) / segments;
      
      const angle1 = arcParams.startAngle + arcParams.sweepAngle * t1;
      const angle2 = arcParams.startAngle + arcParams.sweepAngle * t2;
      
      const rad1 = (angle1 * Math.PI) / 180;
      const rad2 = (angle2 * Math.PI) / 180;
      
      const p1 = {
        x: arcParams.center.x + arcParams.radius * Math.cos(rad1),
        y: arcParams.center.y,
        z: arcParams.center.z + arcParams.radius * Math.sin(rad1)
      };
      
      const p2 = {
        x: arcParams.center.x + arcParams.radius * Math.cos(rad2),
        y: arcParams.center.y,
        z: arcParams.center.z + arcParams.radius * Math.sin(rad2)
      };
      
      const segmentLength = this.calculateDistance(p1, p2);
      const segment = crossSection.extrude(segmentLength);
      
      // TODO: 旋转和定位每个段
      if (!result) {
        result = segment;
      } else {
        result = result.add(segment);
      }
    }

    // 转换为 Babylon.js 网格
    const meshData = this.manifoldToMeshData(result);
    const mesh = this.geometryService.toBabylonMesh(
      meshData,
      `sweep_arc_${Date.now()}`,
      scene
    );

    mesh.refreshBoundingInfo();

    return {
      id: this.generateUUID(),
      type: 'wall',
      subtype: 'sweep_arc',
      name: params.name || `弧形扫掠_R${Math.round(arcParams.radius)}`,
      geometry: { mesh, meshData },
      parameters: params,
      boundingBox: mesh.getBoundingInfo(),
      visible: true,
      selected: false
    };
  }

  /**
   * 创建多段线扫掠
   */
  private async createPolylineSweep(
    params: SweepParams,
    scene: BABYLON.Scene
  ): Promise<BIMElement> {
    const { path, profile } = params;
    
    if (path.points.length < 2) {
      throw new Error('多段线扫掠路径至少需要2个点');
    }

    // 沿多段线逐段扫掠
    const profilePoints = this.getProfilePoints(profile);
    const { CrossSection } = await this.getManifold();
    const crossSection = new CrossSection(profilePoints, true);

    let result: any = null;
    let totalLength = 0;

    for (let i = 0; i < path.points.length - 1; i++) {
      const p1 = path.points[i];
      const p2 = path.points[i + 1];
      const length = this.calculateDistance(p1, p2);
      totalLength += length;

      const segment = crossSection.extrude(length);
      
      // TODO: 旋转和定位每个段
      if (!result) {
        result = segment;
      } else {
        result = result.add(segment);
      }
    }

    // 转换为 Babylon.js 网格
    const meshData = this.manifoldToMeshData(result);
    const mesh = this.geometryService.toBabylonMesh(
      meshData,
      `sweep_polyline_${Date.now()}`,
      scene
    );

    mesh.refreshBoundingInfo();

    return {
      id: this.generateUUID(),
      type: 'wall',
      subtype: 'sweep_polyline',
      name: params.name || `多段线扫掠_${Math.round(totalLength)}mm`,
      geometry: { mesh, meshData },
      parameters: params,
      boundingBox: mesh.getBoundingInfo(),
      visible: true,
      selected: false
    };
  }

  /**
   * 创建截面网格数据
   */
  private async createProfileMeshData(profile: SweepProfile): Promise<any> {
    switch (profile.shape) {
      case 'rectangle':
        return this.geometryService.createBox({
          x: profile.width || 100,
          y: profile.height || 100,
          z: 1
        });
      case 'circle':
        return this.geometryService.createCylinder(
          profile.radius || 50,
          1,
          32
        );
      default:
        throw new Error(`不支持的截面形状: ${profile.shape}`);
    }
  }

  /**
   * 获取截面轮廓点
   */
  private getProfilePoints(profile: SweepProfile): Array<[number, number]> {
    switch (profile.shape) {
      case 'rectangle':
        const w = (profile.width || 100) / 2;
        const h = (profile.height || 100) / 2;
        return [
          [-w, -h],
          [w, -h],
          [w, h],
          [-w, h]
        ];
      case 'circle':
        const r = profile.radius || 50;
        const points: Array<[number, number]> = [];
        const segments = 32;
        for (let i = 0; i < segments; i++) {
          const angle = (2 * Math.PI * i) / segments;
          points.push([r * Math.cos(angle), r * Math.sin(angle)]);
        }
        return points;
      case 'polygon':
        return (profile.points || []).map(p => [p.x, p.y]);
      default:
        return [[0, 0]];
    }
  }

  /**
   * 计算两点间距离
   */
  private calculateDistance(p1: Vector3, p2: Vector3): number {
    return Math.sqrt(
      Math.pow(p2.x - p1.x, 2) +
      Math.pow(p2.y - p1.y, 2) +
      Math.pow(p2.z - p1.z, 2)
    );
  }

  /**
   * 计算圆弧参数
   */
  private calculateArcParameters(points: Vector3[]): {
    center: Vector3;
    radius: number;
    startAngle: number;
    sweepAngle: number;
  } {
    // 简化处理：假设三点确定一个圆弧
    const p1 = points[0];
    const p2 = points[Math.floor(points.length / 2)];
    const p3 = points[points.length - 1];

    // 计算圆心（简化：使用三点平均）
    const center = {
      x: (p1.x + p2.x + p3.x) / 3,
      y: (p1.y + p2.y + p3.y) / 3,
      z: (p1.z + p2.z + p3.z) / 3
    };

    // 计算半径
    const radius = this.calculateDistance(center, p1);

    // 计算角度
    const startAngle = Math.atan2(p1.z - center.z, p1.x - center.x) * (180 / Math.PI);
    const endAngle = Math.atan2(p3.z - center.z, p3.x - center.x) * (180 / Math.PI);
    let sweepAngle = endAngle - startAngle;

    // 确保角度在合理范围
    if (sweepAngle > 180) sweepAngle -= 360;
    if (sweepAngle < -180) sweepAngle += 360;

    return { center, radius, startAngle, sweepAngle };
  }

  /**
   * 计算圆弧分段数
   */
  private calculateArcSegments(radius: number, sweepAngle: number): number {
    const maxChordHeight = 1.0; // mm
    const sweepRadians = (Math.abs(sweepAngle) * Math.PI) / 180;
    const segmentAngle = 2 * Math.acos(1 - maxChordHeight / radius);
    const segments = Math.ceil(sweepRadians / segmentAngle);
    return Math.max(8, Math.min(64, segments));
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
