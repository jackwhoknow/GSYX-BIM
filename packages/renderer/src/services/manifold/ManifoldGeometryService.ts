// src/services/manifold/ManifoldGeometryService.ts
// Manifold WASM 几何服务实现

import * as BABYLON from '@babylonjs/core';
import { 
  IGeometryService, 
  MeshData, 
  Vector3, 
  BooleanOperation 
} from '../abstract/IGeometryService';
import { initManifold, getManifold } from './ManifoldLoader';

export class ManifoldGeometryService implements IGeometryService {
  private isInitialized: boolean = false;

  async initialize(): Promise<void> {
    if (this.isInitialized) return;
    
    await initManifold();
    this.isInitialized = true;
    console.log('ManifoldGeometryService initialized');
  }

  async createBox(dimensions: Vector3): Promise<MeshData> {
    const { Manifold } = getManifold();
    
    // 创建立方体 [width, height, depth]
    const box = Manifold.cube([dimensions.x, dimensions.y, dimensions.z], true);
    
    return this.manifoldToMeshData(box);
  }

  async createCylinder(radius: number, height: number, segments: number = 32): Promise<MeshData> {
    const { Manifold } = getManifold();
    
    // 创建圆柱体
    const cylinder = Manifold.cylinder(height, radius, segments);
    
    return this.manifoldToMeshData(cylinder);
  }

  async createSphere(radius: number, segments: number = 32): Promise<MeshData> {
    const { Manifold } = getManifold();
    
    // 创建球体
    const sphere = Manifold.sphere(radius, segments);
    
    return this.manifoldToMeshData(sphere);
  }

  async booleanOperation(operation: BooleanOperation): Promise<MeshData> {
    void getManifold(); // Ensure Manifold is loaded
    
    // 将 MeshData 转换为 Manifold 对象
    const targetManifold = this.meshDataToManifold(operation.target);
    const toolManifold = this.meshDataToManifold(operation.tool);
    
    let result;
    switch (operation.type) {
      case 'union':
        result = targetManifold.add(toolManifold);
        break;
      case 'subtract':
        result = targetManifold.subtract(toolManifold);
        break;
      case 'intersect':
        result = targetManifold.intersect(toolManifold);
        break;
      default:
        throw new Error(`Unknown boolean operation: ${operation.type}`);
    }
    
    return this.manifoldToMeshData(result);
  }

  async simplifyMesh(mesh: MeshData, _targetTriangles: number): Promise<MeshData> {
    // Manifold 不提供直接的简化 API
    // 返回原网格，后续可以实现简化算法
    void _targetTriangles;
    console.warn('Mesh simplification not implemented yet');
    return mesh;
  }

  async createArcWall(
    center: Vector3,
    radius: number,
    startAngle: number,
    sweepAngle: number,
    height: number,
    thickness: number
  ): Promise<MeshData> {
    const { CrossSection } = getManifold();
    
    // 计算圆弧分段数（基于弦高误差 ≤ 1mm）
    const segments = this.calculateArcSegments(radius, sweepAngle);
    
    // 生成圆弧轮廓点
    const outerPoints: Array<[number, number]> = [];
    const innerPoints: Array<[number, number]> = [];
    
    for (let i = 0; i <= segments; i++) {
      const angle = startAngle + (sweepAngle * i / segments);
      const rad = (angle * Math.PI) / 180;
      
      // 外圆弧
      outerPoints.push([
        center.x + radius * Math.cos(rad),
        center.z + radius * Math.sin(rad)
      ]);
      
      // 内圆弧
      innerPoints.push([
        center.x + (radius - thickness) * Math.cos(rad),
        center.z + (radius - thickness) * Math.sin(rad)
      ]);
    }
    
    // 创建闭合截面（外圆弧 + 内圆弧反向）
    const profile = [
      ...outerPoints,
      ...innerPoints.reverse()
    ];
    
    // 创建截面并拉伸
    const crossSection = new CrossSection(profile, true);
    const wall = crossSection.extrude(height);
    
    return this.manifoldToMeshData(wall);
  }

  /**
   * 计算圆弧细分段数
   * 基于弦高误差 ≤ 1mm
   */
  private calculateArcSegments(radius: number, sweepAngle: number): number {
    const maxChordHeight = 1.0; // mm
    const sweepRadians = (sweepAngle * Math.PI) / 180;
    
    // θ = 2 * acos(1 - h/r)
    const segmentAngle = 2 * Math.acos(1 - maxChordHeight / radius);
    const segments = Math.ceil(sweepRadians / segmentAngle);
    
    // 限制范围：最少8段，最多64段
    return Math.max(8, Math.min(64, segments));
  }

  /**
   * 将 Manifold 对象转换为 MeshData
   */
  private manifoldToMeshData(manifold: any): MeshData {
    const mesh = manifold.toMesh();
    
    return {
      positions: new Float32Array(mesh.vertProperties),
      indices: new Uint32Array(mesh.triVerts),
      // Manifold 不直接提供法线和UV，需要计算
    };
  }

  /**
   * 将 MeshData 转换为 Manifold 对象
   */
  private meshDataToManifold(meshData: MeshData): any {
    const { Manifold } = getManifold();
    
    // 创建 Manifold 从顶点数据
    // 注意：这里简化处理，实际可能需要更复杂的逻辑
    const manifold = Manifold.fromMesh({
      vertProperties: Array.from(meshData.positions),
      triVerts: Array.from(meshData.indices)
    });
    
    return manifold;
  }

  /**
   * 将 MeshData 转换为 Babylon.js 网格
   */
  toBabylonMesh(meshData: MeshData, name: string, scene: BABYLON.Scene): BABYLON.Mesh {
    const mesh = new BABYLON.Mesh(name, scene);
    
    // 创建顶点数据
    const vertexData = new BABYLON.VertexData();
    vertexData.positions = meshData.positions;
    vertexData.indices = meshData.indices;
    
    // 计算法线
    if (!meshData.normals) {
      BABYLON.VertexData.ComputeNormals(
        meshData.positions,
        meshData.indices,
        vertexData.normals
      );
    } else {
      vertexData.normals = meshData.normals;
    }
    
    // 应用顶点数据
    vertexData.applyToMesh(mesh);
    
    // 刷新包围盒
    mesh.refreshBoundingInfo();
    
    return mesh;
  }

  dispose(): void {
    this.isInitialized = false;
  }
}
