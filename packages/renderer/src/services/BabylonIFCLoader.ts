import { IfcAPI } from 'web-ifc';
import * as BABYLON from '@babylonjs/core';
import { IFCElement, IFCModel, IFCMetadata } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { MaterialManager } from './MaterialManager';

export class BabylonIFCLoader {
  private ifcAPI: IfcAPI;
  private isInitialized: boolean = false;
  private materialManager: MaterialManager | null = null;

  constructor() {
    this.ifcAPI = new IfcAPI();
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) return;
    
    try {
      // 设置 WASM 文件路径
      this.ifcAPI.SetWasmPath('/');
      await this.ifcAPI.Init();
      this.isInitialized = true;
      console.log('IFC API 初始化成功');
    } catch (error) {
      console.error('IFC API 初始化失败:', error);
      throw error;
    }
  }

  async loadIFC(buffer: ArrayBuffer, scene: BABYLON.Scene, filePath?: string): Promise<IFCModel> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    // 初始化材质管理器
    this.materialManager = new MaterialManager(scene);

    try {
      // 将 ArrayBuffer 转换为 Uint8Array
      const uint8Buffer = new Uint8Array(buffer);
      
      // 打开 IFC 模型
      const modelID = await this.ifcAPI.OpenModel(uint8Buffer, { COORDINATE_TO_ORIGIN: true });
      
      // 获取模型信息
      const metadata = await this.getMetadata(modelID);
      
      // 获取所有几何体
      const geometries = await this.getAllGeometries(modelID);
      
      // 创建模型根节点
      const modelRoot = new BABYLON.TransformNode(`model_${uuidv4()}`, scene);
      const elements: IFCElement[] = [];

      // 处理几何体
      for (const geom of geometries) {
        const mesh = this.createMesh(geom, scene);
        if (mesh) {
          mesh.parent = modelRoot;
          
          // 获取构件信息
          const elementInfo = await this.getElementInfo(modelID, geom.expressID);
          elements.push({
            ...elementInfo,
            mesh,
            boundingBox: mesh.getBoundingInfo(),
          });
        }
      }

      // 关闭模型
      this.ifcAPI.CloseModel(modelID);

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

  private async getMetadata(modelID: number): Promise<IFCMetadata> {
    try {
      // 获取项目信息
      const projects = await this.ifcAPI.GetLineIDsWithType(modelID, 103090947);
      let projectName = '';
      let projectDescription = '';

      if (projects.size() > 0) {
        const projectID = projects.get(0);
        const project = await this.ifcAPI.GetLine(modelID, projectID);
        projectName = project.Name?.value || '';
        projectDescription = project.Description?.value || '';
      }

      // 获取文件头信息
      const header = this.ifcAPI.GetHeaderLine(modelID, 9); // FILE_NAME

      return {
        schema: 'IFC4', // 简化处理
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

  private async getAllGeometries(modelID: number): Promise<Array<{
    expressID: number;
    geometry: any;
    placement: any;
  }>> {
    const geometries: Array<{
      expressID: number;
      geometry: any;
      placement: any;
    }> = [];

    try {
      // 获取所有产品（构件）
      const products = await this.ifcAPI.GetLineIDsWithType(modelID, 1072426053); // IfcProduct
      
      for (let i = 0; i < products.size(); i++) {
        const expressID = products.get(i);
        
        try {
          // 获取几何体
          const geometry = await this.ifcAPI.GetGeometry(modelID, expressID);
          
          if (geometry) {
            geometries.push({
              expressID,
              geometry,
              placement: null, // 简化处理
            });
          }
        } catch (e) {
          // 某些构件可能没有几何体，忽略错误
        }
      }
    } catch (error) {
      console.error('获取几何体失败:', error);
    }

    return geometries;
  }

  private createMesh(geomData: {
    expressID: number;
    geometry: any;
    placement: any;
  }, scene: BABYLON.Scene): BABYLON.Mesh | null {
    try {
      const { geometry, expressID } = geomData;
      
      // 创建 Babylon.js 网格
      const meshName = `ifc_element_${expressID}`;
      const mesh = new BABYLON.Mesh(meshName, scene);
      
      // 获取顶点数据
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
        console.warn(`几何体 ${expressID} 数据不完整`);
        mesh.dispose();
        return null;
      }
      
      // 创建顶点数据对象
      const vertexData = new BABYLON.VertexData();
      vertexData.positions = positions;
      vertexData.indices = indices;
      
      // 计算法线
      BABYLON.VertexData.ComputeNormals(positions, indices, vertexData.normals);
      
      // 应用到网格
      vertexData.applyToMesh(mesh);
      
      // 设置材质
      if (this.materialManager) {
        mesh.material = this.materialManager.getDefaultMaterial();
      }
      
      // 设置元数据
      mesh.metadata = {
        expressID,
        type: 'IFCElement',
      };
      
      // 刷新包围盒
      mesh.refreshBoundingInfo();
      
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
    if (this.ifcAPI) {
      // web-ifc 的 Dispose 方法可能在较新版本中不存在
      try {
        (this.ifcAPI as any).Dispose?.();
      } catch {
        // 忽略错误
      }
      this.isInitialized = false;
    }
    this.materialManager?.dispose();
  }
}
