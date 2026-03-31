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
      let successCount = 0;
      for (let i = 0; i < geometries.length; i += batchSize) {
        if (this.abortController.signal.aborted) {
          throw new Error('加载已取消');
        }

        const batch = geometries.slice(i, i + batchSize);
        
        for (const geom of batch) {
          try {
            // 通过 GetGeometry 获取实际几何数据
            const mesh = await this.createMesh(geom, modelID, scene);
            if (mesh) {
              mesh.parent = modelRoot;
              const elementInfo = await this.getElementInfo(modelID, geom.expressID);
              elements.push({
                ...elementInfo,
                mesh,
                boundingBox: mesh.getBoundingInfo(),
              });
              successCount++;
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
          message: `正在创建构件... (${i + batch.length}/${geometries.length}, 成功:${successCount})`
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
      // 使用 StreamAllMeshes 获取几何数据（这是 web-ifc 推荐的方式）
      console.log('Starting StreamAllMeshes for model:', modelID);
      
      let meshCount = 0;
      const maxMeshes = 10000;
      let lastProgressUpdate = 0;
      
      // StreamAllMeshes 会遍历所有网格
      this.ifcAPI.StreamAllMeshes(modelID, (mesh: any) => {
        if (meshCount >= maxMeshes) return;
        
        try {
          // mesh 对象包含几何体信息
          const expressID = mesh.expressID;
          const geometry = mesh.geometries;
          
          if (geometry && geometry.size() > 0) {
            // 获取第一个几何体
            const geom = geometry.get(0);
            
            // Debug: 打印前3个几何体的结构
            if (meshCount < 3) {
              const geomKeys = Object.keys(geom);
              const arrayProps: Record<string, number> = {};
              for (const key of geomKeys) {
                const val = geom[key];
                if (val && (Array.isArray(val) || val instanceof Float32Array || val instanceof Uint32Array || val instanceof Uint16Array)) {
                  arrayProps[key] = val.length;
                }
              }
              console.log(`Mesh ${expressID} geometry structure:`, {
                keys: geomKeys,
                arrayProps,
                geometry: geom
              });
            }
            
            geometries.push({
              expressID,
              geometry: geom,
            });
            
            meshCount++;
            
            // 每 100 个网格更新一次进度
            if (meshCount % 100 === 0 && meshCount > lastProgressUpdate) {
              lastProgressUpdate = meshCount;
              onProgress?.({
                stage: 'geometry',
                current: 40 + Math.min(meshCount / 100, 20),
                total: 100,
                message: `正在提取几何数据... (${meshCount} meshes found)`
              });
            }
          }
        } catch (e) {
          console.warn('Error processing mesh:', e);
        }
      });
      
      console.log(`StreamAllMeshes complete: ${geometries.length} meshes found`);
      
      // 如果 StreamAllMeshes 没有找到几何体，尝试传统方法
      if (geometries.length === 0) {
        console.log('StreamAllMeshes found no geometry, trying GetLineIDsWithType...');
        
        // 方法1: 尝试获取所有 IfcProduct (IFC4)
        let expressIDs: number[] = [];
        
        try {
          const products = await this.ifcAPI.GetLineIDsWithType(modelID, 1072426053); // IfcProduct IFC4
          console.log(`IFC4 IfcProduct count: ${products.size()}`);
          for (let i = 0; i < products.size(); i++) {
            expressIDs.push(products.get(i));
          }
        } catch (e) {
          console.warn('IFC4 GetLineIDsWithType failed:', e);
        }
        
        // 方法2: 尝试 IFC2X3 类型编号
        if (expressIDs.length === 0) {
          try {
            const products = await this.ifcAPI.GetLineIDsWithType(modelID, 1072226054); // IfcProduct IFC2X3
            console.log(`IFC2X3 IfcProduct count: ${products.size()}`);
            for (let i = 0; i < products.size(); i++) {
              expressIDs.push(products.get(i));
            }
          } catch (e) {
            console.warn('IFC2X3 GetLineIDsWithType failed:', e);
          }
        }
        
        // 方法3: 获取常见的构件类型
        if (expressIDs.length === 0) {
          const typeIds = [
            { name: 'IfcWall', id: 2391406946 },
            { name: 'IfcSlab', id: 2706460481 },
            { name: 'IfcColumn', id: 905975965 },
            { name: 'IfcBeam', id: 753353335 },
            { name: 'IfcDoor', id: 395920057 },
            { name: 'IfcWindow', id: 3304561284 },
            { name: 'IfcRoof', id: 808142962 },
            { name: 'IfcStair', id: 3902619387 },
            { name: 'IfcBuildingElementProxy', id: 3513495703 },
            { name: 'IfcElementAssembly', id: 4123004039 },
            { name: 'IfcMember', id: 1073197221 },
            { name: 'IfcPlate', id: 3171933400 },
            { name: 'IfcCovering', id: 1974518746 },
            { name: 'IfcFurniture', id: 2340991479 },
            { name: 'IfcFlowSegment', id: 1429385588 },
          ];
          
          for (const type of typeIds) {
            try {
              const lines = await this.ifcAPI.GetLineIDsWithType(modelID, type.id);
              if (lines.size() > 0) {
                console.log(`${type.name}: ${lines.size()} items`);
                for (let i = 0; i < lines.size(); i++) {
                  expressIDs.push(lines.get(i));
                }
              }
            } catch (e) {
              // 忽略不存在的类型
            }
          }
        }
        
        console.log(`Total elements to process: ${expressIDs.length}`);
        
        if (expressIDs.length === 0) {
          console.error('No IFC elements found! File may be corrupted or empty.');
          return geometries;
        }
        
        // 限制最大构件数
        const maxElements = 10000;
        const count = Math.min(expressIDs.length, maxElements);
        
        let successCount = 0;
        let failCount = 0;
        
        for (let i = 0; i < count; i++) {
          if (this.abortController?.signal.aborted) {
            break;
          }

          const expressID = expressIDs[i];
          
          try {
            const geometry = await this.ifcAPI.GetGeometry(modelID, expressID);
            
            if (geometry) {
              geometries.push({
                expressID,
                geometry,
              });
              successCount++;
            } else {
              failCount++;
            }
          } catch (e) {
            failCount++;
          }

          if (i % 100 === 0 || i === count - 1) {
            const progress = 40 + Math.floor(i / count * 20);
            onProgress?.({
              stage: 'geometry',
              current: progress,
              total: 100,
              message: `正在提取几何数据... (${i}/${count}, 成功:${successCount})`
            });
            
            await new Promise(resolve => setTimeout(resolve, 0));
          }
        }
        
        console.log(`Geometry extraction complete: ${successCount} success, ${failCount} failed`);
      }
    } catch (error) {
      console.error('获取几何体失败:', error);
    }

    return geometries;
  }

  private async createMesh(
    geomData: { expressID: number; geometry: any }, 
    modelID: number,
    scene: BABYLON.Scene
  ): Promise<BABYLON.Mesh | null> {
    try {
      const { geometry, expressID } = geomData;
      
      const meshName = `ifc_element_${expressID}`;
      const mesh = new BABYLON.Mesh(meshName, scene);
      
      let positions: Float32Array | null = null;
      let indices: Uint32Array | null = null;
      
      // Debug first geometry
      const isFirstFew = expressID && expressID < 100;
      if (isFirstFew) {
        console.log('Creating mesh for expressID:', expressID, 'geometry keys:', Object.keys(geometry));
      }
      
      // 从 StreamAllMeshes 获取的几何体需要通过 geometryExpressID 获取实际几何数据
      if (geometry.geometryExpressID) {
        try {
          const geomID = geometry.geometryExpressID;
          const actualGeometry = await this.ifcAPI.GetGeometry(modelID, geomID);
          
          if (actualGeometry && actualGeometry.GetVertexData && actualGeometry.GetIndexData) {
            const vertexData = actualGeometry.GetVertexData();
            const indexData = actualGeometry.GetIndexData();
            
            if (vertexData) {
              positions = new Float32Array(vertexData);
            }
            if (indexData) {
              indices = new Uint32Array(indexData);
            }
            
            if (isFirstFew) {
              console.log(`Mesh ${expressID}: Loaded geometry from geometryExpressID ${geomID}, positions=${positions?.length || 0}, indices=${indices?.length || 0}`);
            }
          }
        } catch (e) {
          console.warn(`GetGeometry failed for ${expressID}:`, e);
        }
      }
      // Handle geometry from GetGeometry directly (has GetVertexData/GetIndexData methods)
      else if (geometry.GetVertexData && geometry.GetIndexData) {
        try {
          const vertexData = geometry.GetVertexData();
          const indexData = geometry.GetIndexData();
          
          if (vertexData) {
            positions = new Float32Array(vertexData);
          }
          if (indexData) {
            indices = new Uint32Array(indexData);
          }
        } catch (e) {
          console.warn(`GetVertexData/GetIndexData failed for ${expressID}:`, e);
        }
      }
      
      // Debug geometry data
      if (isFirstFew) {
        console.log(`Mesh ${expressID}: positions=${positions?.length || 0}, indices=${indices?.length || 0}`);
      }
      
      if (!positions || !indices || positions.length === 0 || indices.length === 0) {
        mesh.dispose();
        return null;
      }
      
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
      }
      
      mesh.metadata = {
        expressID,
        type: 'IFCElement',
      };
      
      mesh.refreshBoundingInfo();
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
