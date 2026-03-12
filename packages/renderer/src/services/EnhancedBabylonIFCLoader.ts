import { IfcAPI } from 'web-ifc';
import * as BABYLON from '@babylonjs/core';
import { IFCElement, IFCModel, IFCMetadata } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { MaterialManager } from './MaterialManager';

/**
 * IFC属性集
 */
export interface IFCPropertySet {
  name: string;
  description?: string;
  properties: Record<string, IFCPropertyValue>;
}

/**
 * IFC属性值
 */
export type IFCPropertyValue = 
  | { type: 'single'; value: any; unit?: string }
  | { type: 'enumerated'; value: string; enumerationValues: string[] }
  | { type: 'bounded'; lowerBound: number; upperBound: number; unit?: string }
  | { type: 'table'; values: Record<string, any>[] }
  | { type: 'reference'; value: string };

/**
 * 增强的IFC构件信息
 */
export interface EnhancedIFCElement extends IFCElement {
  ifcProperties?: {
    globalId: string;
    objectType?: string;
    predefinedType?: string;
    tag?: string;
    propertySets: IFCPropertySet[];
    quantitySets: IFCPropertySet[];
  };
  material?: {
    name: string;
    category?: string;
    properties?: Record<string, any>;
  };
  classification?: {
    system: string;
    code: string;
    description?: string;
  }[];
  relationships?: {
    space?: string[];      // 所属空间
    level?: string;        // 所属楼层
    container?: string;    // 容器构件
    parts?: string[];      // 组成部件
  };
}

/**
 * 增强的IFC模型
 */
export interface EnhancedIFCModel extends IFCModel {
  elements: EnhancedIFCElement[];
  spaces?: Array<{
    id: string;
    expressID: number;
    name: string;
    type: string;
    geometry?: BABYLON.Mesh;
    boundingBox?: BABYLON.BoundingInfo;
  }>;
  levels?: Array<{
    id: string;
    expressID: number;
    name: string;
    elevation: number;
    height?: number;
  }>;
}

export class EnhancedBabylonIFCLoader {
  private ifcAPI: IfcAPI;
  private isInitialized: boolean = false;
  private materialManager: MaterialManager | null = null;
  private modelID: number = -1;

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

  async loadIFC(buffer: ArrayBuffer, scene: BABYLON.Scene, filePath?: string): Promise<EnhancedIFCModel> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    this.materialManager = new MaterialManager(scene);

    try {
      const uint8Buffer = new Uint8Array(buffer);
      this.modelID = await this.ifcAPI.OpenModel(uint8Buffer, { COORDINATE_TO_ORIGIN: true });
      
      const metadata = await this.getMetadata(this.modelID);
      const levels = await this.getLevels(this.modelID);
      const spaces = await this.getSpaces(this.modelID, scene);
      const elements = await this.getAllElements(this.modelID, scene, spaces);
      
      this.ifcAPI.CloseModel(this.modelID);

      return {
        id: uuidv4(),
        name: filePath ? filePath.split('/').pop() || '未命名' : '未命名',
        filePath,
        scene: new BABYLON.TransformNode(`model_${uuidv4()}`, scene),
        metadata,
        elements,
        spaces,
        levels,
      };
    } catch (error) {
      console.error('加载 IFC 文件失败:', error);
      throw error;
    }
  }

  /**
   * 获取所有构件（包含完整属性）
   */
  private async getAllElements(
    modelID: number, 
    scene: BABYLON.Scene,
    spaces: EnhancedIFCModel['spaces']
  ): Promise<EnhancedIFCElement[]> {
    const elements: EnhancedIFCElement[] = [];
    
    try {
      const products = await this.ifcAPI.GetLineIDsWithType(modelID, 1072426053);
      
      for (let i = 0; i < products.size(); i++) {
        const expressID = products.get(i);
        
        try {
          const geometry = await this.ifcAPI.GetGeometry(modelID, expressID);
          const mesh = geometry ? this.createMesh(geometry, expressID, scene) : undefined;
          const elementInfo = await this.getElementInfo(modelID, expressID);
          const properties = await this.getElementProperties(modelID, expressID);
          const material = await this.getElementMaterial(modelID, expressID);
          const classification = await this.getElementClassification(modelID, expressID);
          const relationships = await this.getElementRelationships(modelID, expressID, spaces);
          
          if (mesh) {
            elements.push({
              ...elementInfo,
              mesh,
              boundingBox: mesh.getBoundingInfo(),
              ifcProperties: properties,
              material,
              classification,
              relationships,
            });
          }
        } catch (e) {
          console.warn(`处理构件 ${expressID} 时出错:`, e);
        }
      }
    } catch (error) {
      console.error('获取构件失败:', error);
    }

    return elements;
  }

  /**
   * 获取构件属性集
   */
  private async getElementProperties(modelID: number, expressID: number): Promise<EnhancedIFCElement['ifcProperties']> {
    const propertySets: IFCPropertySet[] = [];
    const quantitySets: IFCPropertySet[] = [];
    
    try {
      // 获取属性集关联
      const relDefinesByProperties = await this.ifcAPI.GetLineIDsWithType(modelID, 4186316022); // IfcRelDefinesByProperties
      
      for (let i = 0; i < relDefinesByProperties.size(); i++) {
        const relID = relDefinesByProperties.get(i);
        const rel = await this.ifcAPI.GetLine(modelID, relID);
        
        if (rel.RelatedObjects && rel.RelatedObjects.includes(expressID)) {
          const propertySetDef = rel.RelatingPropertyDefinition;
          if (propertySetDef) {
            const pset = await this.parsePropertySet(modelID, propertySetDef.value);
            if (pset) {
              if (propertySetDef.type === 'IfcPropertySet') {
                propertySets.push(pset);
              } else if (propertySetDef.type === 'IfcElementQuantity') {
                quantitySets.push(pset);
              }
            }
          }
        }
      }
    } catch (error) {
      console.warn(`获取构件 ${expressID} 属性失败:`, error);
    }

    // 获取GlobalId等信息
    const element = await this.ifcAPI.GetLine(modelID, expressID);
    
    return {
      globalId: element.GlobalId?.value || '',
      objectType: element.ObjectType?.value,
      predefinedType: element.PredefinedType?.value,
      tag: element.Tag?.value,
      propertySets,
      quantitySets,
    };
  }

  /**
   * 解析属性集
   */
  private async parsePropertySet(modelID: number, psetID: number): Promise<IFCPropertySet | null> {
    try {
      const pset = await this.ifcAPI.GetLine(modelID, psetID);
      const properties: Record<string, IFCPropertyValue> = {};
      
      if (pset.HasProperties) {
        for (const propRef of pset.HasProperties) {
          const prop = await this.ifcAPI.GetLine(modelID, propRef.value);
          const propValue = await this.parsePropertyValue(modelID, prop);
          if (propValue) {
            properties[prop.Name?.value || `Property_${propRef.value}`] = propValue;
          }
        }
      }

      return {
        name: pset.Name?.value || 'Unknown',
        description: pset.Description?.value,
        properties,
      };
    } catch (error) {
      console.warn(`解析属性集 ${psetID} 失败:`, error);
      return null;
    }
  }

  /**
   * 解析属性值
   */
  private async parsePropertyValue(_modelID: number, prop: any): Promise<IFCPropertyValue | null> {
    void _modelID;
    try {
      if (prop.type === 'IfcPropertySingleValue') {
        return {
          type: 'single',
          value: prop.NominalValue?.value,
          unit: prop.Unit?.value,
        };
      } else if (prop.type === 'IfcPropertyEnumeratedValue') {
        return {
          type: 'enumerated',
          value: prop.EnumerationValues?.[0]?.value,
          enumerationValues: prop.EnumerationReference?.EnumerationValues?.map((v: any) => v.value) || [],
        };
      }
      // 可以添加更多属性类型...
    } catch (error) {
      console.warn('解析属性值失败:', error);
    }
    return null;
  }

  /**
   * 获取构件材质
   */
  private async getElementMaterial(modelID: number, expressID: number): Promise<EnhancedIFCElement['material'] | undefined> {
    try {
      const relAssociatesMaterial = await this.ifcAPI.GetLineIDsWithType(modelID, 2655218916); // IfcRelAssociatesMaterial
      
      for (let i = 0; i < relAssociatesMaterial.size(); i++) {
        const relID = relAssociatesMaterial.get(i);
        const rel = await this.ifcAPI.GetLine(modelID, relID);
        
        if (rel.RelatedObjects?.includes(expressID)) {
          const material = rel.RelatingMaterial;
          if (material) {
            const matData = await this.ifcAPI.GetLine(modelID, material.value);
            return {
              name: matData.Name?.value || 'Unknown',
              category: matData.Category?.value,
              properties: {},
            };
          }
        }
      }
    } catch (error) {
      console.warn(`获取构件 ${expressID} 材质失败:`, error);
    }
    return undefined;
  }

  /**
   * 获取构件分类
   */
  private async getElementClassification(modelID: number, expressID: number): Promise<EnhancedIFCElement['classification']> {
    const classifications: EnhancedIFCElement['classification'] = [];
    
    try {
      const relAssociatesClassification = await this.ifcAPI.GetLineIDsWithType(modelID, 2495723530); // IfcRelAssociatesClassification
      
      for (let i = 0; i < relAssociatesClassification.size(); i++) {
        const relID = relAssociatesClassification.get(i);
        const rel = await this.ifcAPI.GetLine(modelID, relID);
        
        if (rel.RelatedObjects?.includes(expressID)) {
          const classificationRef = rel.RelatingClassification;
          if (classificationRef) {
            const classData = await this.ifcAPI.GetLine(modelID, classificationRef.value);
            classifications.push({
              system: classData.ReferencedSource?.Name?.value || 'Unknown',
              code: classData.Identification?.value || '',
              description: classData.Name?.value,
            });
          }
        }
      }
    } catch (error) {
      console.warn(`获取构件 ${expressID} 分类失败:`, error);
    }
    
    return classifications;
  }

  /**
   * 获取构件关系
   */
  private async getElementRelationships(
    _modelID: number, 
    _expressID: number,
    spaces: EnhancedIFCModel['spaces']
  ): Promise<EnhancedIFCElement['relationships']> {
    void _modelID;
    void _expressID;
    const relationships: EnhancedIFCElement['relationships'] = {
      space: [],
    };
    
    try {
      // 确定构件所属空间
      if (spaces) {
        for (const space of spaces) {
          // 简化：通过距离判断所属空间
          // 实际应该使用IfcRelContainedInSpatialStructure
          relationships.space?.push(space.id);
        }
      }
    } catch (error) {
      console.warn(`获取构件 ${_expressID} 关系失败:`, error);
    }
    
    return relationships;
  }

  /**
   * 获取楼层信息
   */
  private async getLevels(modelID: number): Promise<EnhancedIFCModel['levels']> {
    const levels: EnhancedIFCModel['levels'] = [];
    
    try {
      const buildingStoreys = await this.ifcAPI.GetLineIDsWithType(modelID, 3124254112); // IfcBuildingStorey
      
      for (let i = 0; i < buildingStoreys.size(); i++) {
        const expressID = buildingStoreys.get(i);
        const storey = await this.ifcAPI.GetLine(modelID, expressID);
        
        levels.push({
          id: uuidv4(),
          expressID,
          name: storey.Name?.value || `Level_${expressID}`,
          elevation: storey.Elevation?.value || 0,
        });
      }
      
      // 按标高排序
      levels.sort((a, b) => a.elevation - b.elevation);
    } catch (error) {
      console.warn('获取楼层信息失败:', error);
    }
    
    return levels;
  }

  /**
   * 获取空间信息
   */
  private async getSpaces(modelID: number, _scene: BABYLON.Scene): Promise<EnhancedIFCModel['spaces']> {
    void _scene;
    const spaces: EnhancedIFCModel['spaces'] = [];
    
    try {
      const ifcSpaces = await this.ifcAPI.GetLineIDsWithType(modelID, 2157482054); // IfcSpace
      
      for (let i = 0; i < ifcSpaces.size(); i++) {
        const expressID = ifcSpaces.get(i);
        const space = await this.ifcAPI.GetLine(modelID, expressID);
        
        spaces.push({
          id: uuidv4(),
          expressID,
          name: space.Name?.value || `Space_${expressID}`,
          type: space.LongName?.value || space.ObjectType?.value || 'Space',
        });
      }
    } catch (error) {
      console.warn('获取空间信息失败:', error);
    }
    
    return spaces;
  }

  // ... 其他辅助方法（createMesh, getMetadata, getElementInfo等）与BabylonIFCLoader相同
  private createMesh(geometry: any, expressID: number, scene: BABYLON.Scene): BABYLON.Mesh | null {
    try {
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
      
      mesh.metadata = { expressID, type: 'IFCElement' };
      mesh.refreshBoundingInfo();
      
      return mesh;
    } catch (error) {
      console.error('创建网格失败:', error);
      return null;
    }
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
    if (this.ifcAPI && this.modelID >= 0) {
      try {
        this.ifcAPI.CloseModel(this.modelID);
      } catch {
        // 忽略错误
      }
    }
    this.materialManager?.dispose();
  }
}
