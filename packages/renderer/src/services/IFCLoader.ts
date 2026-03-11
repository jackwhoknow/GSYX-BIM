import { IfcAPI } from 'web-ifc';
import * as THREE from 'three';
import { IFCElement, IFCModel, IFCMetadata } from '../types';
import { v4 as uuidv4 } from 'uuid';

export class IFCLoader {
  private ifcAPI: IfcAPI;
  private isInitialized: boolean = false;

  constructor() {
    this.ifcAPI = new IfcAPI();
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) return;
    
    try {
      await this.ifcAPI.Init();
      this.isInitialized = true;
      console.log('IFC API 初始化成功');
    } catch (error) {
      console.error('IFC API 初始化失败:', error);
      throw error;
    }
  }

  async loadIFC(buffer: ArrayBuffer, filePath?: string): Promise<IFCModel> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    try {
      // 打开 IFC 模型
      const modelID = await this.ifcAPI.OpenModel(buffer, { COORDINATE_TO_ORIGIN: true });
      
      // 获取模型信息
      const metadata = await this.getMetadata(modelID);
      
      // 获取所有几何体
      const geometries = await this.getAllGeometries(modelID);
      
      // 创建 Three.js 场景
      const scene = new THREE.Group();
      const elements: IFCElement[] = [];

      // 处理几何体
      for (const geom of geometries) {
        const mesh = this.createMesh(geom);
        if (mesh) {
          scene.add(mesh);
          
          // 获取构件信息
          const elementInfo = await this.getElementInfo(modelID, geom.expressID);
          elements.push({
            ...elementInfo,
            mesh,
            boundingBox: new THREE.Box3().setFromObject(mesh),
          });
        }
      }

      // 关闭模型
      this.ifcAPI.CloseModel(modelID);

      return {
        id: uuidv4(),
        name: filePath ? filePath.split('/').pop() || '未命名' : '未命名',
        filePath,
        scene,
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
        schema: this.ifcAPI.GetSchema(modelID),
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
  }): THREE.Mesh | null {
    try {
      const { geometry } = geomData;
      
      // 创建 Three.js 几何体
      const threeGeometry = new THREE.BufferGeometry();
      
      // 设置顶点
      if (geometry.GetVertexData) {
        const vertexData = geometry.GetVertexData();
        const vertices = new Float32Array(vertexData);
        threeGeometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
      }
      
      // 设置索引
      if (geometry.GetIndexData) {
        const indexData = geometry.GetIndexData();
        threeGeometry.setIndex(new THREE.BufferAttribute(new Uint32Array(indexData), 1));
      }
      
      // 计算法线
      threeGeometry.computeVertexNormals();
      
      // 创建材质
      const material = new THREE.MeshPhongMaterial({
        color: 0xcccccc,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      });
      
      // 创建网格
      const mesh = new THREE.Mesh(threeGeometry, material);
      mesh.userData.expressID = geomData.expressID;
      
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
      this.ifcAPI.Dispose();
      this.isInitialized = false;
    }
  }
}
