import * as BABYLON from '@babylonjs/core';
import { IFCElement, IFCModel, ToolType } from '../types';

export class BabylonSceneManager {
  private engine!: BABYLON.Engine;
  private scene!: BABYLON.Scene;
  private camera!: BABYLON.ArcRotateCamera;
  private highlightLayer!: BABYLON.HighlightLayer;
  private gizmoManager!: BABYLON.GizmoManager;
  private canvas: HTMLCanvasElement;
  private models: Map<string, IFCModel> = new Map();
  private selectedElements: Set<number> = new Set();
  private currentTool: ToolType = 'orbit';
  private onSelectionChange?: (elements: IFCElement[]) => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    
    // 创建引擎 - WebGPU优先
    this.engine = new BABYLON.Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      antialias: true
    });

    this.scene = new BABYLON.Scene(this.engine);
    this.scene.useRightHandedSystem = true;
    this.scene.clearColor = new BABYLON.Color4(0.1, 0.1, 0.1, 1);

    this.init();
  }

  private init(): void {
    // 设置相机
    this.setupCamera();
    
    // 设置灯光
    this.setupLights();
    
    // 设置环境
    this.setupEnvironment();
    
    // 设置网格和坐标轴
    this.setupGrid();
    
    // 设置高亮层
    this.highlightLayer = new BABYLON.HighlightLayer('highlight', this.scene);
    
    // 设置Gizmo管理器
    this.gizmoManager = new BABYLON.GizmoManager(this.scene);
    this.gizmoManager.usePointerToAttachGizmos = false;
    this.gizmoManager.clearGizmoOnEmptyPointerEvent = true;
    
    // 绑定事件
    this.bindEvents();
    
    // 开始渲染循环
    this.engine.runRenderLoop(() => {
      this.scene.render();
    });
  }

  private setupCamera(): void {
    this.camera = new BABYLON.ArcRotateCamera(
      'camera',
      -Math.PI / 2,
      Math.PI / 3,
      100,
      BABYLON.Vector3.Zero(),
      this.scene
    );
    
    this.camera.attachControl(this.canvas, true);
    this.camera.wheelPrecision = 50;
    this.camera.lowerRadiusLimit = 1;
    this.camera.upperRadiusLimit = 5000;
    this.camera.minZ = 0.001;
    this.camera.maxZ = 100000;
    
    // 设置初始位置
    this.camera.setPosition(new BABYLON.Vector3(50, 50, 50));
  }

  private setupLights(): void {
    // 环境光 (HDR环境)
    const hemiLight = new BABYLON.HemisphericLight(
      'hemiLight',
      new BABYLON.Vector3(0, 1, 0),
      this.scene
    );
    hemiLight.intensity = 0.6;
    hemiLight.groundColor = new BABYLON.Color3(0.2, 0.2, 0.2);

    // 主方向光
    const dirLight = new BABYLON.DirectionalLight(
      'dirLight',
      new BABYLON.Vector3(-1, -2, -1),
      this.scene
    );
    dirLight.position = new BABYLON.Vector3(100, 200, 100);
    dirLight.intensity = 0.8;
    
    // 阴影
    const shadowGenerator = new BABYLON.ShadowGenerator(2048, dirLight);
    shadowGenerator.useBlurExponentialShadowMap = true;
    shadowGenerator.blurKernel = 32;

    // 补光
    const fillLight = new BABYLON.DirectionalLight(
      'fillLight',
      new BABYLON.Vector3(1, -1, 1),
      this.scene
    );
    fillLight.position = new BABYLON.Vector3(-100, 50, -100);
    fillLight.intensity = 0.3;
  }

  private setupEnvironment(): void {
    // PBR环境光 (可选，需要环境贴图文件)
    // this.scene.environmentTexture = BABYLON.CubeTexture.CreateFromPrefilteredData(
    //   "assets/environment.env", 
    //   this.scene
    // );
  }

  private setupGrid(): void {
    // 创建网格
    const groundSize = 100;
    const gridCount = 50;
    
    const gridMaterial = new BABYLON.StandardMaterial('gridMat', this.scene);
    gridMaterial.wireframe = true;
    gridMaterial.diffuseColor = new BABYLON.Color3(0.3, 0.3, 0.3);
    gridMaterial.alpha = 0.5;
    
    const ground = BABYLON.MeshBuilder.CreateGround(
      'grid',
      { width: groundSize, height: groundSize, subdivisions: gridCount },
      this.scene
    );
    ground.material = gridMaterial;
    ground.isPickable = false;
    ground.position.y = -0.01; // 稍微降低避免z-fighting
    
    // 坐标轴
    const axisSize = 10;
    BABYLON.MeshBuilder.CreateLines('xAxis', {
      points: [BABYLON.Vector3.Zero(), new BABYLON.Vector3(axisSize, 0, 0)]
    }, this.scene).color = new BABYLON.Color3(1, 0, 0);
    
    BABYLON.MeshBuilder.CreateLines('yAxis', {
      points: [BABYLON.Vector3.Zero(), new BABYLON.Vector3(0, axisSize, 0)]
    }, this.scene).color = new BABYLON.Color3(0, 1, 0);
    
    BABYLON.MeshBuilder.CreateLines('zAxis', {
      points: [BABYLON.Vector3.Zero(), new BABYLON.Vector3(0, 0, axisSize)]
    }, this.scene).color = new BABYLON.Color3(0, 0, 1);
  }

  private bindEvents(): void {
    // 窗口大小变化
    window.addEventListener('resize', () => {
      this.engine.resize();
    });

    // 点击选择
    this.scene.onPointerObservable.add((pointerInfo) => {
      if (this.currentTool !== 'select') return;
      
      if (pointerInfo.type === BABYLON.PointerEventTypes.POINTERDOWN) {
        if (pointerInfo.event.button === 0) { // 左键
          this.handleClick();
        }
      }
    });
  }

  private handleClick(): void {
    const pickResult = this.scene.pick(
      this.scene.pointerX,
      this.scene.pointerY
    );

    if (pickResult.hit && pickResult.pickedMesh) {
      const mesh = pickResult.pickedMesh;
      const expressID = mesh.metadata?.expressID;
      
      if (expressID !== undefined) {
        this.selectElement(expressID);
      }
    } else {
      this.clearSelection();
    }
  }

  private selectElement(expressID: number): void {
    // 清除之前的选择
    this.clearSelection();
    
    // 添加新选择
    this.selectedElements.add(expressID);
    
    // 查找并高亮选中的构件
    this.models.forEach(model => {
      const element = model.elements.find(e => e.expressID === expressID);
      if (element && element.mesh) {
        // 使用Babylon的HighlightLayer
        const babylonMesh = element.mesh as BABYLON.Mesh;
        this.highlightLayer.addMesh(babylonMesh, BABYLON.Color3.Yellow());
        
        // 显示选择框 (使用BoundingBoxGizmo)
        this.showSelectionBox(element);
      }
    });

    // 触发回调
    if (this.onSelectionChange) {
      const selectedElements = this.getSelectedElements();
      this.onSelectionChange(selectedElements);
    }
  }

  private clearSelection(): void {
    // 移除所有高亮
    this.highlightLayer.removeAllMeshes();
    this.selectedElements.clear();
    
    // 移除Gizmo
    this.gizmoManager.attachToMesh(null);
    
    if (this.onSelectionChange) {
      this.onSelectionChange([]);
    }
  }

  private showSelectionBox(element: IFCElement): void {
    if (!element.mesh) return;
    
    const mesh = element.mesh as BABYLON.Mesh;
    
    // 启用Gizmo用于可视化选择框
    this.gizmoManager.attachToMesh(mesh);
    this.gizmoManager.positionGizmoEnabled = false;
    this.gizmoManager.rotationGizmoEnabled = false;
    this.gizmoManager.scaleGizmoEnabled = false;
    this.gizmoManager.boundingBoxGizmoEnabled = true;
  }

  // 公共方法

  addModel(model: IFCModel): void {
    this.models.set(model.id, model);
    this.fitView();
  }

  removeModel(modelId: string): void {
    const model = this.models.get(modelId);
    if (model) {
      // 清理资源
      model.elements.forEach(element => {
        if (element.mesh && element.mesh instanceof BABYLON.Mesh) {
          element.mesh.dispose();
        }
      });
      this.models.delete(modelId);
    }
  }

  getModel(modelId: string): IFCModel | undefined {
    return this.models.get(modelId);
  }

  getAllModels(): IFCModel[] {
    return Array.from(this.models.values());
  }

  setTool(tool: ToolType): void {
    this.currentTool = tool;
    
    switch (tool) {
      case 'orbit':
        this.camera.attachControl(this.canvas, true);
        this.gizmoManager.attachToMesh(null);
        break;
      case 'pan':
        this.camera.attachControl(this.canvas, true);
        break;
      case 'select':
        this.camera.attachControl(this.canvas, true);
        break;
      default:
        this.camera.attachControl(this.canvas, true);
    }
  }

  fitView(): void {
    if (this.models.size === 0) {
      console.log('No models to fit view');
      return;
    }

    // 计算所有模型的包围盒
    let min = new BABYLON.Vector3(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY);
    let max = new BABYLON.Vector3(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY);
    let meshCount = 0;

    this.models.forEach(model => {
      model.elements.forEach(element => {
        if (element.mesh && element.mesh.isEnabled()) {
          const boundingInfo = (element.mesh as BABYLON.Mesh).getBoundingInfo();
          min = BABYLON.Vector3.Minimize(min, boundingInfo.minimum);
          max = BABYLON.Vector3.Maximize(max, boundingInfo.maximum);
          meshCount++;
        }
      });
    });

    if (meshCount === 0) {
      console.warn('No visible meshes found');
      return;
    }

    const center = BABYLON.Vector3.Center(min, max);
    const size = max.subtract(min);
    const maxDim = Math.max(size.x, size.y, size.z);
    
    console.log(`Fit view: ${meshCount} meshes, center: ${center}, size: ${size}, maxDim: ${maxDim}`);
    
    if (maxDim === 0 || !isFinite(maxDim)) {
      console.warn('Invalid bounding box, using default view');
      this.resetView();
      return;
    }
    
    const radius = maxDim / 2;
    
    // 计算相机距离
    const fov = this.camera.fov;
    const distance = Math.max(radius / Math.tan(fov / 2) * 2, 10);
    
    console.log(`Setting camera: target=${center}, distance=${distance}`);
    
    // 设置相机
    this.camera.setTarget(center);
    this.camera.alpha = -Math.PI / 2;
    this.camera.beta = Math.PI / 3;
    this.camera.radius = distance;
    
    // 强制刷新
    this.camera.update();
    this.scene.render();
  }

  resetView(): void {
    this.camera.setPosition(new BABYLON.Vector3(50, 50, 50));
    this.camera.setTarget(BABYLON.Vector3.Zero());
    this.camera.alpha = -Math.PI / 2;
    this.camera.beta = Math.PI / 3;
    this.camera.radius = 100;
  }

  getSelectedElements(): IFCElement[] {
    const elements: IFCElement[] = [];
    this.selectedElements.forEach(id => {
      this.models.forEach(model => {
        const element = model.elements.find(e => e.expressID === id);
        if (element) {
          elements.push(element);
        }
      });
    });
    return elements;
  }

  setOnSelectionChange(callback: (elements: IFCElement[]) => void): void {
    this.onSelectionChange = callback;
  }

  // 旋转构件
  rotateElement(expressID: number, axis: 'x' | 'y' | 'z', angle: number): void {
    this.models.forEach(model => {
      const element = model.elements.find(e => e.expressID === expressID);
      if (element && element.mesh) {
        const mesh = element.mesh as BABYLON.Mesh;
        const radians = (angle * Math.PI) / 180;
        
        switch (axis) {
          case 'x':
            mesh.rotation.x += radians;
            break;
          case 'y':
            mesh.rotation.y += radians;
            break;
          case 'z':
            mesh.rotation.z += radians;
            break;
        }
        
        // 更新包围盒
        mesh.refreshBoundingInfo();
        
        // 更新选择框
        if (this.selectedElements.has(expressID)) {
          this.showSelectionBox(element);
        }
      }
    });
  }

  // 移动构件
  moveElement(expressID: number, x: number, y: number, z: number): void {
    this.models.forEach(model => {
      const element = model.elements.find(e => e.expressID === expressID);
      if (element && element.mesh) {
        const mesh = element.mesh as BABYLON.Mesh;
        mesh.position.x += x;
        mesh.position.y += y;
        mesh.position.z += z;
        
        // 更新包围盒
        mesh.refreshBoundingInfo();
        
        // 更新选择框
        if (this.selectedElements.has(expressID)) {
          this.showSelectionBox(element);
        }
      }
    });
  }

  // 启用变换Gizmo
  enableTransformGizmo(mesh: BABYLON.Mesh, mode: 'position' | 'rotation' | 'scale'): void {
    this.gizmoManager.attachToMesh(mesh);
    this.gizmoManager.positionGizmoEnabled = mode === 'position';
    this.gizmoManager.rotationGizmoEnabled = mode === 'rotation';
    this.gizmoManager.scaleGizmoEnabled = mode === 'scale';
    this.gizmoManager.boundingBoxGizmoEnabled = false;
  }

  dispose(): void {
    this.highlightLayer.dispose();
    this.gizmoManager.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }

  // 获取场景对象（供外部使用）
  getScene(): BABYLON.Scene {
    return this.scene;
  }

  getEngine(): BABYLON.Engine {
    return this.engine;
  }
}
