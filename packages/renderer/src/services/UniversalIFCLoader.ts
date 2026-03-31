import * as BABYLON from '@babylonjs/core';
import { IFCElement, IFCModel, IFCMetadata } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { MaterialManager } from './MaterialManager';

export interface LoadProgress {
  stage: 'parsing' | 'geometry' | 'creating' | 'complete';
  current: number;
  total: number;
  message: string;
}

export type ProgressCallback = (progress: LoadProgress) => void;

// 动态导入 IfcOpenShell，避免启动时加载
let IfcOpenShellModule: any = null;

async function loadIfcOpenShell() {
  if (IfcOpenShellModule) return IfcOpenShellModule;
  
  try {
    const initIfcLite = (await import('@ifc-lite/wasm')).default;
    IfcOpenShellModule = await initIfcLite();
    console.log('IfcOpenShell WASM 模块加载成功');
    return IfcOpenShellModule;
  } catch (error) {
    console.error('IfcOpenShell WASM 模块加载失败:', error);
    throw error;
  }
}

export class UniversalIFCLoader {
  private ifcModule: any = null;
  private isInitialized: boolean = false;
  private materialManager: MaterialManager | null = null;
  private abortController: AbortController | null = null;
  private useIfcOpenShell: boolean = false;

  async initialize(preferIfcOpenShell: boolean = false): Promise<void> {
    if (this.isInitialized) return;
    
    // 如果用户优先选择 IfcOpenShell 或 web-ifc 失败过
    if (preferIfcOpenShell) {
      try {
        this.ifcModule = await loadIfcOpenShell();
        this.useIfcOpenShell = true;
        this.isInitialized = true;
        console.log('使用 IfcOpenShell 作为 IFC 解析器');
        return;
      } catch (error) {
        console.warn('IfcOpenShell 初始化失败，将尝试其他方案');
      }
    }
    
    // 默认使用 web-ifc
    try {
      const { IfcAPI } = await import('web-ifc');
      this.ifcModule = new IfcAPI();
      this.ifcModule.SetWasmPath('/');
      await this.ifcModule.Init();
      this.useIfcOpenShell = false;
      this.isInitialized = true;
      console.log('使用 web-ifc 作为 IFC 解析器');
    } catch (error) {
      console.error('所有 IFC 解析器初始化失败:', error);
      throw error;
    }
  }

  async loadIFC(
    buffer: ArrayBuffer, 
    scene: BABYLON.Scene, 
    filePath?: string,
    onProgress?: ProgressCallback,
    options?: { useIfcOpenShell?: boolean }
  ): Promise<IFCModel> {
    this.abortController = new AbortController();
    
    if (!this.isInitialized) {
      await this.initialize(options?.useIfcOpenShell);
    }

    this.materialManager = new MaterialManager(scene);

    try {
      onProgress?.({
        stage: 'parsing',
        current: 0,
        total: 100,
        message: '正在解析 IFC 文件...'
      });

      const uint8Buffer = new Uint8Array(buffer);
      
      let geometries: Array<{ expressID: number; geometry: any }> = [];
      let metadata: IFCMetadata = { schema: 'IFC4' };
      
      if (this.useIfcOpenShell) {
        // 使用 IfcOpenShell 解析
        const result = await this.loadWithIfcOpenShell(uint8Buffer, onProgress);
        geometries = result.geometries;
        metadata = result.metadata;
      } else {
        // 使用 web-ifc 解析
        const result = await this.loadWithWebIfc(uint8Buffer, onProgress);
        geometries = result.geometries;
        metadata = result.metadata;
      }
      
      onProgress?.({
        stage: 'creating',
        current: 60,
        total: 100,
        message: `正在创建 ${geometries.length} 个构件...`
      });

      const modelRoot = new BABYLON.TransformNode(`model_${uuidv4()}`, scene);
      const elements: IFCElement[] = [];

      // 分批处理
      const batchSize = 100;
      let successCount = 0;
      
      for (let i = 0; i < geometries.length; i += batchSize) {
        if (this.abortController.signal.aborted) {
          throw new Error('加载已取消');
        }

        const batch = geometries.slice(i, i + batchSize);
        
        for (const geom of batch) {
          try {
            const mesh = this.createMesh(geom, scene);
            if (mesh) {
              mesh.parent = modelRoot;
              elements.push({
                expressID: geom.expressID,
                type: 'IFCElement',
                name: `Element_${geom.expressID}`,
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
            console.warn(`创建构件 ${geom.expressID} 失败:`, e);
          }
        }

        const progress = 60 + Math.floor((i + batch.length) / geometries.length * 35);
        onProgress?.({
          stage: 'creating',
          current: progress,
          total: 100,
          message: `正在创建构件... (${i + batch.length}/${geometries.length}, 成功:${successCount})`
        });

        await new Promise(resolve => setTimeout(resolve, 0));
      }

      console.log(`IFC Loaded: ${elements.length} elements, ${successCount} meshes created`);

      onProgress?.({
        stage: 'complete',
        current: 100,
        total: 100,
        message: '加载完成！'
      });

      return {
        id: uuidv4(),
        name: filePath ? filePath.split('/').pop() || '未命名' : '未命名',
        filePath,
        scene: modelRoot,
        metadata,
        elements,
      };
    } catch (error) {
      console.error('加载 IFC 文件失败:', error);
      throw error;
    }
  }

  private async loadWithIfcOpenShell(
    uint8Buffer: Uint8Array,
    onProgress?: ProgressCallback
  ): Promise<{ geometries: Array<{ expressID: number; geometry: any }>; metadata: IFCMetadata }> {
    try {
      const ifcData = this.ifcModule.readIfc(uint8Buffer);
      
      onProgress?.({
        stage: 'parsing',
        current: 30,
        total: 100,
        message: '正在读取模型信息...'
      });

      const metadata: IFCMetadata = {
        schema: ifcData.schema || 'IFC4',
        projectName: ifcData.getProject()?.name || '',
        projectDescription: '',
      };

      onProgress?.({
        stage: 'geometry',
        current: 40,
        total: 100,
        message: '正在提取几何数据...'
      });

      const geometries: Array<{ expressID: number; geometry: any }> = [];
      const products = ifcData.getAllProducts();
      
      console.log(`IfcOpenShell: Found ${products.length} products`);
      
      for (let i = 0; i < products.length; i++) {
        if (this.abortController?.signal.aborted) break;

        try {
          const geometry = ifcData.getGeometry(products[i]);
          if (geometry?.vertices?.length > 0) {
            geometries.push({
              expressID: products[i].expressID,
              geometry,
            });
          }
        } catch (e) {
          // 忽略失败的几何体
        }

        if (i % 100 === 0) {
          onProgress?.({
            stage: 'geometry',
            current: 40 + Math.floor(i / products.length * 20),
            total: 100,
            message: `正在提取几何数据... (${i}/${products.length})`
          });
        }
      }

      return { geometries, metadata };
    } catch (error) {
      console.error('IfcOpenShell 解析失败:', error);
      throw error;
    }
  }

  private async loadWithWebIfc(
    uint8Buffer: Uint8Array,
    onProgress?: ProgressCallback
  ): Promise<{ geometries: Array<{ expressID: number; geometry: any }>; metadata: IFCMetadata }> {
    const modelID = await this.ifcModule.OpenModel(uint8Buffer, { COORDINATE_TO_ORIGIN: true });
    
    onProgress?.({
      stage: 'parsing',
      current: 30,
      total: 100,
      message: '正在读取模型信息...'
    });

    const metadata: IFCMetadata = { schema: 'IFC4' };

    onProgress?.({
      stage: 'geometry',
      current: 40,
      total: 100,
      message: '正在提取几何数据...'
    });

    const geometries: Array<{ expressID: number; geometry: any }> = [];
    
    // 使用 StreamAllMeshes
    this.ifcModule.StreamAllMeshes(modelID, (mesh: any) => {
      if (mesh.geometries?.size() > 0) {
        const geom = mesh.geometries.get(0);
        if (geom.geometryExpressID) {
          try {
            const actualGeometry = this.ifcModule.GetGeometry(modelID, geom.geometryExpressID);
            if (actualGeometry?.GetVertexData?.()) {
              geometries.push({
                expressID: mesh.expressID,
                geometry: actualGeometry,
              });
            }
          } catch (e) {
            // 忽略
          }
        }
      }
    });

    this.ifcModule.CloseModel(modelID);

    return { geometries, metadata };
  }

  private createMesh(
    geomData: { expressID: number; geometry: any }, 
    scene: BABYLON.Scene
  ): BABYLON.Mesh | null {
    try {
      const { geometry, expressID } = geomData;
      
      let positions: Float32Array | null = null;
      let indices: Uint32Array | null = null;
      
      if (this.useIfcOpenShell) {
        // IfcOpenShell 格式
        positions = new Float32Array(geometry.vertices);
        indices = new Uint32Array(geometry.indices);
      } else {
        // web-ifc 格式
        const vertexData = geometry.GetVertexData?.();
        const indexData = geometry.GetIndexData?.();
        if (vertexData) positions = new Float32Array(vertexData);
        if (indexData) indices = new Uint32Array(indexData);
      }
      
      if (!positions || !indices || positions.length === 0 || indices.length === 0) {
        return null;
      }
      
      const meshName = `ifc_element_${expressID}`;
      const mesh = new BABYLON.Mesh(meshName, scene);
      
      const vertexData = new BABYLON.VertexData();
      vertexData.positions = positions;
      vertexData.indices = indices;
      
      BABYLON.VertexData.ComputeNormals(positions, indices, vertexData.normals);
      vertexData.applyToMesh(mesh);
      
      if (this.materialManager) {
        mesh.material = this.materialManager.getDefaultMaterial();
      }
      
      mesh.metadata = { expressID, type: 'IFCElement' };
      mesh.refreshBoundingInfo();
      mesh.isVisible = true;
      mesh.setEnabled(true);
      
      return mesh;
    } catch (error) {
      console.error('创建网格失败:', error);
      return null;
    }
  }

  cancel(): void {
    this.abortController?.abort();
  }

  dispose(): void {
    this.cancel();
    this.materialManager?.dispose();
    this.isInitialized = false;
  }
}
