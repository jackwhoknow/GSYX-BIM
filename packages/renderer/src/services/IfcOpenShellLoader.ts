import * as BABYLON from '@babylonjs/core';
import { IFCElement, IFCModel, IFCMetadata } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { MaterialManager } from './MaterialManager';
import initIfcLite, { IfcAPI } from '@ifc-lite/wasm';

export interface LoadProgress {
  stage: 'parsing' | 'geometry' | 'creating' | 'complete';
  current: number;
  total: number;
  message: string;
}

export type ProgressCallback = (progress: LoadProgress) => void;

/**
 * IfcOpenShell WASM Loader
 * 使用 @ifc-lite/wasm 解析 IFC 文件
 * 优势：更好的几何支持（圆弧、NURBS、布尔运算）
 */
export class IfcOpenShellLoader {
  private ifcAPI: IfcAPI | null = null;
  private isInitialized: boolean = false;
  private materialManager: MaterialManager | null = null;
  private abortController: AbortController | null = null;

  async initialize(): Promise<void> {
    if (this.isInitialized) return;
    
    try {
      // 指定 WASM 文件路径 (新版 wasm-bindgen 需要对象格式)
      await initIfcLite({ module_or_path: '/ifc-lite_bg.wasm' });
      this.ifcAPI = new IfcAPI();
      this.isInitialized = true;
      console.log('IfcOpenShell WASM 初始化成功');
    } catch (error) {
      console.error('IfcOpenShell WASM 初始化失败:', error);
      throw error;
    }
  }

  async loadIFC(
    buffer: ArrayBuffer, 
    scene: BABYLON.Scene, 
    filePath?: string,
    onProgress?: ProgressCallback
  ): Promise<IFCModel> {
    this.abortController = new AbortController();
    
    if (!this.isInitialized) {
      await this.initialize();
    }

    if (!this.ifcAPI) {
      throw new Error('IfcOpenShell 未初始化');
    }

    this.materialManager = new MaterialManager(scene);

    try {
      onProgress?.({
        stage: 'parsing',
        current: 0,
        total: 100,
        message: '正在解析 IFC 文件...'
      });

      // 将 ArrayBuffer 转换为字符串
      const decoder = new TextDecoder('utf-8');
      const ifcContent = decoder.decode(buffer);
      
      onProgress?.({
        stage: 'parsing',
        current: 20,
        total: 100,
        message: '正在提取几何数据...'
      });

      // 使用 parseMeshesAsync 进行流式解析
      const meshes: any[] = [];
      let totalMeshCount = 0;
      
      await this.ifcAPI.parseMeshesAsync(ifcContent, {
        batchSize: 50,
        onBatch: (batchMeshes: any[], progress: any) => {
          meshes.push(...batchMeshes);
          totalMeshCount = progress.total || meshes.length;
          
          const percent = progress.percent || Math.floor((meshes.length / totalMeshCount) * 100);
          onProgress?.({
            stage: 'geometry',
            current: 20 + Math.floor(percent * 0.4),
            total: 100,
            message: `正在提取几何数据... (${meshes.length}/${totalMeshCount})`
          });
        },
        onRtcOffset: (rtc: any) => {
          if (rtc.hasRtc) {
            console.log('模型使用大坐标，RTC偏移:', rtc.x, rtc.y, rtc.z);
          }
        }
      });

      onProgress?.({
        stage: 'creating',
        current: 60,
        total: 100,
        message: `正在创建 ${meshes.length} 个构件...`
      });

      const modelRoot = new BABYLON.TransformNode(`model_${uuidv4()}`, scene);
      const elements: IFCElement[] = [];

      // 使用共享材质池以减少材质创建开销
      const materialCache = new Map<string, BABYLON.StandardMaterial>();
      
      // 分批创建网格
      const batchSize = 100;
      let successCount = 0;
      const meshBatch: BABYLON.Mesh[] = [];
      
      for (let i = 0; i < meshes.length; i += batchSize) {
        if (this.abortController.signal.aborted) {
          throw new Error('加载已取消');
        }

        const batch = meshes.slice(i, i + batchSize);
        
        for (const meshData of batch) {
          try {
            const mesh = this.createMeshOptimized(meshData, scene, materialCache);
            if (mesh) {
              mesh.parent = modelRoot;
              meshBatch.push(mesh);
              elements.push({
                expressID: meshData.expressId || 0,
                type: meshData.ifcType || 'Unknown',
                name: `Element_${meshData.expressId || i}`,
                description: '',
                properties: {},
                visible: true,
                selected: false,
                mesh,
                boundingBox: mesh.getBoundingInfo(),
              });
              successCount++;
            }
          } catch (e) {
            console.warn(`创建构件 ${meshData.expressId} 失败:`, e);
          }
        }

        const progress = 60 + Math.floor((i + batch.length) / meshes.length * 35);
        onProgress?.({
          stage: 'creating',
          current: progress,
          total: 100,
          message: `正在创建构件... (${i + batch.length}/${meshes.length}, 成功:${successCount})`
        });

        await new Promise(resolve => setTimeout(resolve, 0));
      }
      
      // 暂时禁用网格合并，避免花屏问题
      // TODO: 需要进一步优化网格合并算法
      // if (meshBatch.length > 500) {
      //   onProgress?.({
      //     stage: 'creating',
      //     current: 95,
      //     total: 100,
      //     message: '正在优化渲染性能...'
      //   });
      //   this._optimizeMeshes(meshBatch, scene, modelRoot);
      // }

      // 获取元数据
      const metadata: IFCMetadata = {
        schema: 'IFC4',
        projectName: filePath ? filePath.split('/').pop() || '未命名' : '未命名',
      };

      console.log(`IfcOpenShell: Loaded ${elements.length} elements, ${successCount} meshes created`);

      onProgress?.({
        stage: 'complete',
        current: 100,
        total: 100,
        message: '加载完成！'
      });

      return {
        id: uuidv4(),
        name: metadata.projectName ?? '未命名',
        filePath,
        scene: modelRoot,
        metadata,
        elements,
      };
    } catch (error) {
      console.error('IfcOpenShell 加载 IFC 文件失败:', error);
      throw error;
    }
  }

  cancel(): void {
    this.abortController?.abort();
  }

  private createMeshOptimized(
    meshData: any, 
    scene: BABYLON.Scene,
    materialCache: Map<string, BABYLON.StandardMaterial>
  ): BABYLON.Mesh | null {
    try {
      const expressID = meshData.expressId || 0;
      const positions = meshData.positions;
      const indices = meshData.indices;
      const color = meshData.color;
      
      if (!positions || !indices || positions.length === 0 || indices.length === 0) {
        return null;
      }
      
      const meshName = `ifc_element_${expressID}`;
      const mesh = new BABYLON.Mesh(meshName, scene);
      
      const vertexData = new BABYLON.VertexData();
      vertexData.positions = positions;
      vertexData.indices = indices;
      
      // 计算法线 - 需要先初始化法线数组
      const normals: number[] = new Array(positions.length).fill(0);
      BABYLON.VertexData.ComputeNormals(positions, indices, normals);
      vertexData.normals = normals;
      
      vertexData.applyToMesh(mesh);
      
      // 设置材质 - 使用缓存以减少材质创建
      if (this.materialManager) {
        if (color && color.length >= 3) {
          // 创建颜色键值
          const colorKey = `${color[0].toFixed(2)},${color[1].toFixed(2)},${color[2].toFixed(2)},${color[3]?.toFixed(2) ?? '1.0'}`;
          
          let material = materialCache.get(colorKey);
          if (!material) {
            material = new BABYLON.StandardMaterial(`mat_${colorKey}`, scene);
            material.diffuseColor = new BABYLON.Color3(color[0], color[1], color[2]);
            material.alpha = color[3] !== undefined ? color[3] : 1.0;
            // 禁用不必要的材质特性以提升性能
            material.specularColor = new BABYLON.Color3(0.1, 0.1, 0.1);
            material.roughness = 0.8;
            // 启用背面剔除，减少 z-fighting
            material.backFaceCulling = true;
            materialCache.set(colorKey, material);
          }
          mesh.material = material;
        } else {
          mesh.material = this.materialManager.getDefaultMaterial();
        }
      }
      
      // 性能优化：禁用不必要的网格特性
      mesh.doNotSyncBoundingInfo = true;
      mesh.isPickable = true;
      mesh.enablePointerMoveEvents = false;
      
      mesh.metadata = {
        expressID,
        type: meshData.ifcType || 'IFCElement',
      };
      
      mesh.refreshBoundingInfo();
      mesh.isVisible = true;
      mesh.setEnabled(true);
      
      return mesh;
    } catch (error) {
      console.error('IfcOpenShell 创建网格失败:', error);
      return null;
    }
  }

  dispose(): void {
    this.cancel();
    this.materialManager?.dispose();
    if (this.ifcAPI) {
      this.ifcAPI.free();
      this.ifcAPI = null;
    }
    this.isInitialized = false;
  }
}
