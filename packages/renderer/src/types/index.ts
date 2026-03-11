import * as BABYLON from '@babylonjs/core';

// IFC 模型数据
export interface IFCModel {
  id: string;
  name: string;
  filePath?: string;
  scene: BABYLON.Node;
  metadata: IFCMetadata;
  elements: IFCElement[];
}

// IFC 元数据
export interface IFCMetadata {
  schema: string;
  projectName?: string;
  projectDescription?: string;
  author?: string;
  organization?: string;
  creationDate?: string;
  modificationDate?: string;
}

// IFC 构件
export interface IFCElement {
  expressID: number;
  type: string;
  name: string;
  description?: string;
  properties: Record<string, any>;
  mesh?: BABYLON.Mesh;
  boundingBox?: BABYLON.BoundingInfo;
  visible: boolean;
  selected: boolean;
}

// 视图状态
export interface ViewState {
  cameraPosition: BABYLON.Vector3;
  cameraTarget: BABYLON.Vector3;
  zoom: number;
  projection: 'perspective' | 'orthographic';
}

// 工具类型
export type ToolType = 
  | 'select' 
  | 'orbit' 
  | 'pan' 
  | 'zoom' 
  | 'measure' 
  | 'section'
  | 'collision-check';

// 编辑操作
export interface EditOperation {
  id: string;
  type: 'transform' | 'rotate' | 'scale' | 'delete' | 'create';
  elementId: number;
  previousState: any;
  newState: any;
  timestamp: number;
}

// 碰撞检测结果
export interface CollisionResult {
  elementA: IFCElement;
  elementB: IFCElement;
  intersection: BABYLON.BoundingInfo;
  overlapVolume: number;
}

// 应用状态
export interface AppState {
  models: IFCModel[];
  selectedElements: IFCElement[];
  currentTool: ToolType;
  viewState: ViewState;
  editHistory: EditOperation[];
  isLoading: boolean;
  error: string | null;
}

// 变换数据
export interface TransformData {
  position: BABYLON.Vector3;
  rotation: BABYLON.Vector3;
  scale: BABYLON.Vector3;
}
