import { IfcAPI } from 'web-ifc';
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

export class BabylonIFCLoader {
  private ifcAPI: IfcAPI;
  private isInitialized: boolean = false;
  private materialManager: MaterialManager | null = null;
  private abortController: AbortController | null = null;

  constructor() {
    this.ifcAPI = new IfcAPI();
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) return;
    
    try {
      this.ifcAPI.SetWasmPath('/');
      await this.ifcAPI.Init();
      this.isInitialized = true;
      console.log('IFC API 初始化成功');
    } catch (error) {
      console.error('IFC API 初始化失败:', error);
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

    this.materialManager = new MaterialManager(scene);

    try {
      onProgress?.({
        stage: 'parsing',
        current: 0,
        total: 100,
        message: '正在解析 IFC 文件...'
      });

      const uint8Buffer = new Uint8Array(buffer);
      
      // 设置超时（5分钟）
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('IFC 解析超时（5分钟）')), 300000);
      });
      
      const modelID = await Promise.race([
        this.ifcAPI.OpenModel(uint8Buffer, { COORDINATE_TO_ORIGIN: true }),
        timeoutPromise
      ]) as number;
      
      onProgress?.({
        stage: 'parsing',
        current: 30,
        total: 100,
        message: '正在读取模型信息...'
      });

      const metadata = await this.getMetadata(modelID);
      
      onProgress?.({
        stage: 'geometry',
        current: 40,
        total: 100,
        message: '正在提取几何数据...'
      });

      const geometries = await this.getAllGeometries(modelID, onProgress);
      
      onProgress?.({
        stage: 'creating',
        current: 60,
        total: 100,
        message: `正在创建 ${geometries.length} 个构件...`
      });

      const modelRoot = new BABYLON.TransformNode(`model_${uuidv4()}`, scene);
      const elements: IFCElement[] = [];

      // 分批处理，避免阻塞主线程
      const batchSize = 100; // 每批处理100个构件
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
              const elementInfo = await this.getElementInfo(modelID, geom.expressID);
              elements.push({
                ...elementInfo,
                mesh,
                boundingBox: mesh.getBoundingInfo(),
              });
            }
          } catch (e) {
            console.warn(`创建构件 ${geom.expressID} 失败:`, e);
            // 继续处理下一个，不中断整个流程
          }
        }

        // 更新进度
        const progress = 60 + Math.floor((i + batch.length) / geometries.length * 35);
        onProgress?.({
          stage: 'creating',
          current: progress,
          total: 100,
          message: `正在创建构件... (${i + batch.length}/${geometries.length})`
        });

        // 让出主线程，更新UI
        await new Promise(resolve => setTimeout(resolve, 0));
      }

      this.ifcAPI.CloseModel(modelID);

      // Debug: 检查创建的网格
      const meshCount = elements.filter(e => e.mesh).length;
      console.log(`IFC Loaded: ${elements.length} elements, ${meshCount} meshes created`);
      
      if (meshCount > 0 && elements[0].mesh) {
        const firstMesh = elements[0].mesh as BABYLON.Mesh;
        console.log(`First mesh position: ${firstMesh.position}, boundingBox: ${firstMesh.getBoundingInfo()?.minimum} - ${firstMesh.getBoundingInfo()?.maximum}`);
      }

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

  cancel(): void {
    this.abortController?.abort();
  }

  private async getMetadata(modelID: number): Promise<IFCMetadata> {
    try {
      const projects = await this.ifcAPI.GetLineIDsWithType(modelID, 103090947);
      let projectName = '';
      let projectDescription = '';

      if (projects.size() > 0) {
        const projectID = projects.get(0);
        const project = await this.ifcAPI.GetLine(modelID, projectID);
        projectName = project.Name?.value || '';
        projectDescription = project.Description?.value || '';
      }

      const header = this.ifcAPI.GetHeaderLine(modelID, 9);

      return {
        schema: 'IFC4',
        projectName,
        projectDescription,
        author: header?.arguments?.[4]?.[0] || '',
        organization: header?.arguments?.[5]?.[0] || '',
        creationDate: header?.arguments?.[2] || '',
      };
    } catch (error) {
      console.warn('获取元数据失败:', error);
      return { schema: 'IFC4' };
    }
  }

  private async getAllGeometries(
    modelID: number,
    onProgress?: ProgressCallback
  ): Promise<Array<{ expressID: number; geometry: any }>> {
    const geometries: Array<{ expressID: number; geometry: any }> = [];
    
    try {
      const products = await this.ifcAPI.GetLineIDsWithType(modelID, 1072426053);
      const total = products.size();
      
      console.log(`Found ${total} products in IFC file`);
      
      // 限制最大构件数（防止内存溢出）
      const maxElements = 10000;
      const count = Math.min(total, maxElements);
      
      if (total > maxElements) {
        console.warn(`模型包含 ${total} 个构件，仅加载前 ${maxElements} 个`);
      }
      
      let successCount = 0;
      let failCount = 0;
      
      for (let i = 0; i < count; i++) {
        if (this.abortController?.signal.aborted) {
          break;
        }

        const expressID = products.get(i);
        
        try {
          const geometry = await this.ifcAPI.GetGeometry(modelID, expressID);
          
          if (geometry) {
            geometries.push({
              expressID,
              geometry,
            });
            successCount++;
            
            // Debug first few successful geometries
            if (successCount <= 3) {
              console.log(`Geometry ${expressID}: has GetVertexData=${!!geometry.GetVertexData}, has GetIndexData=${!!geometry.GetIndexData}`);
            }
          } else {
            failCount++;
            if (failCount <= 3) {
              console.warn(`No geometry for expressID ${expressID}`);
            }
          }
        } catch (e) {
          failCount++;
          if (failCount <= 5) {
            console.error(`Failed to get geometry for ${expressID}:`, e);
          }
        }

        // 每100个更新一次进度
        if (i % 100 === 0) {
          const progress = 40 + Math.floor(i / count * 20);
          onProgress?.({
            stage: 'geometry',
            current: progress,
            total: 100,
            message: `正在提取几何数据... (${i}/${count}, 成功:${successCount})`
          });
          
          // 让出主线程
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      }
      
      console.log(`Geometry extraction complete: ${successCount} success, ${failCount} failed`);
    } catch (error) {
      console.error('获取几何体失败:', error);
    }

    return geometries;
  }

  private createMesh(geomData: { expressID: number; geometry: any }, scene: BABYLON.Scene): BABYLON.Mesh | null {
    try {
      const { geometry, expressID } = geomData;
      
      const meshName = `ifc_element_${expressID}`;
      const mesh = new BABYLON.Mesh(meshName, scene);
      
      let positions: Float32Array | null = null;
      let indices: Uint32Array | null = null;
      
      if (geometry.GetVertexData) {
        const vertexData = geometry.GetVertexData();
        positions = new Float32Array(vertexData);
      }
      
      if (geometry.GetIndexData) {
        const indexData = geometry.GetIndexData();
        indices = new Uint32Array(indexData);
      }
      
      if (!positions || !indices) {
        console.warn(`Mesh ${expressID}: No geometry data`);
        mesh.dispose();
        return null;
      }
      
      // Debug
      console.log(`Mesh ${expressID}: ${positions.length/3} vertices, ${indices.length/3} triangles`);
      
      // 限制顶点数（防止过大模型）
      const maxVertices = 100000;
      if (positions.length > maxVertices * 3) {
        console.warn(`构件 ${expressID} 顶点数过多 (${positions.length / 3})，已跳过`);
        mesh.dispose();
        return null;
      }
      
      const vertexData = new BABYLON.VertexData();
      vertexData.positions = positions;
      vertexData.indices = indices;
      
      BABYLON.VertexData.ComputeNormals(positions, indices, vertexData.normals);
      
      vertexData.applyToMesh(mesh);
      
      if (this.materialManager) {
        mesh.material = this.materialManager.getDefaultMaterial();
        console.log(`Mesh ${expressID}: Material assigned`);
      } else {
        console.warn(`Mesh ${expressID}: No material manager`);
      }
      
      mesh.metadata = {
        expressID,
        type: 'IFCElement',
      };
      
      mesh.refreshBoundingInfo();
      
      // Enable mesh
      mesh.isVisible = true;
      mesh.setEnabled(true);
      
      return mesh;
    } catch (error) {
      console.error('创建网格失败:', error);
      return null;
    }
  }

  private async getElementInfo(modelID: number, expressID: number): Promise<IFCElement> {
    try {
      const line = await this.ifcAPI.GetLine(modelID, expressID);
      
      return {
        expressID,
        type: line.constructor.name || 'Unknown',
        name: line.Name?.value || `Element_${expressID}`,
        description: line.Description?.value || '',
        properties: {},
        visible: true,
        selected: false,
      };
    } catch (error) {
      return {
        expressID,
        type: 'Unknown',
        name: `Element_${expressID}`,
        properties: {},
        visible: true,
        selected: false,
      };
    }
  }

  dispose(): void {
    this.cancel();
    this.materialManager?.dispose();
    this.isInitialized = false;
  }
}
