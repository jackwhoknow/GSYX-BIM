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

  // 光照控制
  private hemiLight!: BABYLON.HemisphericLight;
  private dirLight!: BABYLON.DirectionalLight;
  private fillLight!: BABYLON.DirectionalLight;
  private shadowGenerator!: BABYLON.ShadowGenerator;
  private currentLightingMode: 'day' | 'night' = 'day';

  // 剖切盒子
  private clippingBox!: BABYLON.Mesh;
  private clippingBoxGizmo!: BABYLON.BoundingBoxGizmo;
  private isClippingEnabled: boolean = false;
  private clippingPlanes: BABYLON.Plane[] = [];
  private originalMaterials: Map<BABYLON.Mesh, BABYLON.Material> = new Map();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    
    // 创建引擎 - 使用性能优先配置
    this.engine = new BABYLON.Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,  // HighlightLayer 需要 stencil
      antialias: true,
      powerPreference: 'high-performance', // 优先使用高性能GPU
    });

    this.scene = new BABYLON.Scene(this.engine);
    this.scene.useRightHandedSystem = true;
    this.scene.clearColor = new BABYLON.Color4(0.1, 0.1, 0.1, 1);
    
    // 关键：启用对数深度缓冲区，大幅提升深度精度，消除 z-fighting 和花屏
    (this.scene as any).useLogarithmicDepth = true;
    
    // 性能优化设置
    // 注意：autoClear 和 autoClearDepthAndStencil 必须为 true，否则会出现花屏
    this.scene.skipPointerMovePicking = true; // 跳过指针移动拾取
    this.scene.collisionsEnabled = false; // 禁用碰撞检测
    
    // 启用遮挡剔除
    this.scene.performancePriority = BABYLON.ScenePerformancePriority.BackwardCompatible;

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
    // 限制相机缩放范围，避免缩得太近或太远导致深度精度问题
    this.camera.lowerRadiusLimit = 1;
    this.camera.upperRadiusLimit = 1000;
    // 深度范围：minZ 要小以便看到细节，maxZ 要大以便看到整体
    // 关键是保持合理的比例，避免深度缓冲区精度不足
    this.camera.minZ = 0.1;
    this.camera.maxZ = 10000;
    this.camera.wheelDeltaPercentage = 0.02;
    this.camera.useNaturalPinchZoom = true;
    // 降低惯性，让相机响应更直接
    this.camera.inertia = 0.5;
    
    // 设置初始位置
    this.camera.setPosition(new BABYLON.Vector3(50, 50, 50));
  }

  private setupLights(): void {
    // 环境光 (HDR环境)
    this.hemiLight = new BABYLON.HemisphericLight(
      'hemiLight',
      new BABYLON.Vector3(0, 1, 0),
      this.scene
    );
    this.hemiLight.intensity = 0.6;
    this.hemiLight.groundColor = new BABYLON.Color3(0.2, 0.2, 0.2);

    // 主方向光
    this.dirLight = new BABYLON.DirectionalLight(
      'dirLight',
      new BABYLON.Vector3(-1, -2, -1),
      this.scene
    );
    this.dirLight.position = new BABYLON.Vector3(100, 200, 100);
    this.dirLight.intensity = 0.8;
    
    // 阴影 - 降低分辨率以提升性能
    this.shadowGenerator = new BABYLON.ShadowGenerator(1024, this.dirLight);
    this.shadowGenerator.useBlurExponentialShadowMap = true;
    this.shadowGenerator.blurKernel = 16;
    this.shadowGenerator.transparencyShadow = false; // 禁用透明阴影以提升性能

    // 补光
    this.fillLight = new BABYLON.DirectionalLight(
      'fillLight',
      new BABYLON.Vector3(1, -1, 1),
      this.scene
    );
    this.fillLight.position = new BABYLON.Vector3(-100, 50, -100);
    this.fillLight.intensity = 0.3;

    // 设置默认白天模式
    this.setLightingMode('day');
  }

  /**
   * 设置光照模式 (白天/夜晚)
   */
  setLightingMode(mode: 'day' | 'night'): void {
    this.currentLightingMode = mode;

    if (mode === 'day') {
      // 白天模式 - 明亮、温暖的阳光
      this.hemiLight.intensity = 0.6;
      this.hemiLight.diffuse = new BABYLON.Color3(1, 1, 1);
      this.hemiLight.groundColor = new BABYLON.Color3(0.2, 0.2, 0.2);
      
      this.dirLight.intensity = 0.9;
      this.dirLight.diffuse = new BABYLON.Color3(1, 0.95, 0.8); // 暖白色阳光
      this.dirLight.specular = new BABYLON.Color3(1, 1, 1);
      this.dirLight.position = new BABYLON.Vector3(100, 200, 100);
      this.dirLight.direction = new BABYLON.Vector3(-1, -2, -1);
      
      this.fillLight.intensity = 0.3;
      this.fillLight.diffuse = new BABYLON.Color3(0.9, 0.95, 1); // 冷色调补光
      
      // 白天背景色
      this.scene.clearColor = new BABYLON.Color4(0.529, 0.808, 0.922, 1); // 天空蓝
      
    } else {
      // 夜晚模式 - 暗淡、冷色调月光
      this.hemiLight.intensity = 0.2;
      this.hemiLight.diffuse = new BABYLON.Color3(0.3, 0.4, 0.6); // 蓝灰色环境光
      this.hemiLight.groundColor = new BABYLON.Color3(0.05, 0.05, 0.1); // 深色地面反射
      
      this.dirLight.intensity = 0.4;
      this.dirLight.diffuse = new BABYLON.Color3(0.6, 0.7, 0.9); // 冷白色月光
      this.dirLight.specular = new BABYLON.Color3(0.5, 0.6, 0.8);
      this.dirLight.position = new BABYLON.Vector3(100, 300, 50); // 更高角度模拟月光
      this.dirLight.direction = new BABYLON.Vector3(-0.5, -1.5, -0.3);
      
      this.fillLight.intensity = 0.15;
      this.fillLight.diffuse = new BABYLON.Color3(0.4, 0.4, 0.5); // 暗蓝色补光
      
      // 夜晚背景色
      this.scene.clearColor = new BABYLON.Color4(0.05, 0.05, 0.15, 1); // 深蓝色夜空
    }

    console.log(`光照模式已切换至: ${mode === 'day' ? '白天' : '夜晚'}`);
  }

  /**
   * 获取当前光照模式
   */
  getLightingMode(): 'day' | 'night' {
    return this.currentLightingMode;
  }

  /**
   * 切换光照模式
   */
  toggleLightingMode(): void {
    const newMode = this.currentLightingMode === 'day' ? 'night' : 'day';
    this.setLightingMode(newMode);
  }

  private setupEnvironment(): void {
    // PBR环境光 (可选，需要环境贴图文件)
    // this.scene.environmentTexture = BABYLON.CubeTexture.CreateFromPrefilteredData(
    //   "assets/environment.env", 
    //   this.scene
    // );
  }

  private setupGrid(): void {
    // 创建横竖交叉的网格线
    const groundSize = 100;
    const gridSpacing = 5; // 每5个单位一条线
    const gridColor = new BABYLON.Color3(0.3, 0.3, 0.3);
    const lines = [];
    const gridY = -0.1; // 稍微降低网格线高度，避免与模型面冲突
    
    // 生成横向线（平行于X轴）
    for (let z = -groundSize / 2; z <= groundSize / 2; z += gridSpacing) {
      lines.push([
        new BABYLON.Vector3(-groundSize / 2, gridY, z),
        new BABYLON.Vector3(groundSize / 2, gridY, z)
      ]);
    }
    
    // 生成纵向线（平行于Z轴）
    for (let x = -groundSize / 2; x <= groundSize / 2; x += gridSpacing) {
      lines.push([
        new BABYLON.Vector3(x, gridY, -groundSize / 2),
        new BABYLON.Vector3(x, gridY, groundSize / 2)
      ]);
    }
    
    // 创建网格线
    const gridSystem = BABYLON.MeshBuilder.CreateLineSystem('gridLines', {
      lines: lines
    }, this.scene);
    gridSystem.color = gridColor;
    gridSystem.isPickable = false;
    // 禁用深度测试，确保网格线始终可见
    gridSystem.renderingGroupId = 1;
    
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
    
    // 深度范围保持固定，避免频繁变化导致深度缓冲区重新分配
    // minZ 足够小以显示细节，maxZ 足够大以显示整体
    this.camera.minZ = 0.1;
    this.camera.maxZ = 10000;
    
    console.log(`[Camera] Model size: ${maxDim}, distance: ${distance}, depth range: [0.1, 10000]`);
    
    // 设置相机 - 使用动画平滑过渡避免闪烁
    const targetRadius = distance;
    
    // 使用动画移动到目标位置
    BABYLON.Animation.CreateAndStartAnimation(
      'cameraRadius',
      this.camera,
      'radius',
      60,
      30,
      this.camera.radius,
      targetRadius,
      BABYLON.Animation.ANIMATIONLOOPMODE_CONSTANT,
      new BABYLON.QuadraticEase()
    );
    
    BABYLON.Animation.CreateAndStartAnimation(
      'cameraTarget',
      this.camera,
      'target',
      60,
      30,
      this.camera.target,
      center,
      BABYLON.Animation.ANIMATIONLOOPMODE_CONSTANT,
      new BABYLON.QuadraticEase()
    );
    
    this.camera.alpha = -Math.PI / 2;
    this.camera.beta = Math.PI / 3;
  }

  resetView(): void {
    this.camera.setPosition(new BABYLON.Vector3(50, 50, 50));
    this.camera.setTarget(BABYLON.Vector3.Zero());
    this.camera.alpha = -Math.PI / 2;
    this.camera.beta = Math.PI / 3;
    this.camera.radius = 100;
    // 重置深度范围到默认值
    this.camera.minZ = 0.1;
    this.camera.maxZ = 1000;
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

  // ==================== 剖切盒子功能 ====================

  /**
   * 创建剖切盒子
   * @param center 盒子中心位置
   * @param size 盒子大小 [width, height, depth]
   */
  createClippingBox(center?: BABYLON.Vector3, size?: BABYLON.Vector3): void {
    // 如果已存在剖切盒子，先移除
    if (this.clippingBox) {
      this.disableClippingBox();
    }

    // 默认使用整个模型的包围盒
    if (!center || !size) {
      const boundingInfo = this.getAllModelsBoundingInfo();
      if (boundingInfo) {
        center = boundingInfo.center;
        size = boundingInfo.size.scale(0.5); // 默认盒子为模型大小的一半
      } else {
        center = new BABYLON.Vector3(0, 10, 0);
        size = new BABYLON.Vector3(20, 20, 20);
      }
    }

    // 创建半透明线框盒子
    this.clippingBox = BABYLON.MeshBuilder.CreateBox('clippingBox', {
      width: size.x,
      height: size.y,
      depth: size.z
    }, this.scene);

    this.clippingBox.position = center;

    // 设置线框材质
    const boxMaterial = new BABYLON.StandardMaterial('clippingBoxMat', this.scene);
    boxMaterial.wireframe = true;
    boxMaterial.diffuseColor = new BABYLON.Color3(1, 1, 0); // 黄色
    boxMaterial.alpha = 0.8;
    this.clippingBox.material = boxMaterial;

    // 创建BoundingBoxGizmo用于调整盒子
    this.clippingBoxGizmo = new BABYLON.BoundingBoxGizmo(
      new BABYLON.Color3(1, 1, 0)
    );
    this.clippingBoxGizmo.attachedMesh = this.clippingBox;

    // 监听变换事件，实时更新剖切
    this.clippingBox.onAfterWorldMatrixUpdateObservable.add(() => {
      if (this.isClippingEnabled) {
        this.updateClippingPlanes();
      }
    });

    // 启用剖切
    this.enableClippingBox();

    console.log('剖切盒子已创建');
  }

  /**
   * 启用剖切盒子
   */
  enableClippingBox(): void {
    if (!this.clippingBox) {
      console.warn('剖切盒子不存在，请先创建');
      return;
    }

    this.isClippingEnabled = true;
    this.updateClippingPlanes();
    console.log('剖切盒子已启用');
  }

  /**
   * 禁用剖切盒子
   */
  disableClippingBox(): void {
    this.isClippingEnabled = false;

    // 恢复所有模型的可见性
    this.models.forEach(model => {
      model.elements.forEach(element => {
        if (element.mesh && element.mesh instanceof BABYLON.Mesh) {
          const mesh = element.mesh as BABYLON.Mesh;
          // 恢复可见性
          mesh.isVisible = true;
          // 恢复原始材质（如果之前被修改过）
          if (this.originalMaterials.has(mesh)) {
            mesh.material = this.originalMaterials.get(mesh)!;
          }
        }
      });
    });

    // 隐藏剖切盒子
    if (this.clippingBox) {
      this.clippingBox.dispose();
      this.clippingBox = null as any;
    }

    if (this.clippingBoxGizmo) {
      this.clippingBoxGizmo.dispose();
      this.clippingBoxGizmo = null as any;
    }

    console.log('剖切盒子已禁用');
  }

  /**
   * 更新剖切 - 通过检查包围盒来显示/隐藏网格
   */
  private updateClippingPlanes(): void {
    if (!this.clippingBox || !this.isClippingEnabled) return;

    const box = this.clippingBox;
    const boxCenter = box.position;
    const boxHalfSize = box.getBoundingInfo().boundingBox.extendSize;

    // 获取盒子的旋转矩阵的逆矩阵，用于将点转换到盒子的本地坐标系
    const boxRotationMatrix = box.getWorldMatrix().getRotationMatrix();
    const boxRotationMatrixInv = BABYLON.Matrix.Invert(boxRotationMatrix);

    // 应用到所有模型
    this.models.forEach(model => {
      model.elements.forEach(element => {
        if (element.mesh && element.mesh instanceof BABYLON.Mesh) {
          const mesh = element.mesh as BABYLON.Mesh;
          const meshCenter = mesh.getBoundingInfo().boundingBox.centerWorld;

          // 将网格中心点转换到盒子的本地坐标系
          const localPoint = BABYLON.Vector3.TransformCoordinates(
            meshCenter,
            boxRotationMatrixInv
          );
          
          // 检查点是否在盒子内（考虑盒子位置）
          const relativePoint = localPoint.subtract(boxCenter);
          
          const isInside = 
            Math.abs(relativePoint.x) <= boxHalfSize.x &&
            Math.abs(relativePoint.y) <= boxHalfSize.y &&
            Math.abs(relativePoint.z) <= boxHalfSize.z;

          // 显示在盒子内的，隐藏盒子外的
          mesh.isVisible = isInside;
        }
      });
    });
  }

  /**
   * 切换剖切盒子显示状态
   */
  toggleClippingBox(): boolean {
    if (this.isClippingEnabled) {
      this.disableClippingBox();
      return false;
    } else {
      this.createClippingBox();
      return true;
    }
  }

  /**
   * 检查剖切盒子是否启用
   */
  isClippingBoxEnabled(): boolean {
    return this.isClippingEnabled;
  }

  /**
   * 获取所有模型的包围盒信息
   */
  private getAllModelsBoundingInfo(): { center: BABYLON.Vector3; size: BABYLON.Vector3 } | null {
    if (this.models.size === 0) return null;

    let min = new BABYLON.Vector3(Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY);
    let max = new BABYLON.Vector3(Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY);

    this.models.forEach(model => {
      model.elements.forEach(element => {
        if (element.mesh && element.mesh.isEnabled()) {
          const boundingInfo = (element.mesh as BABYLON.Mesh).getBoundingInfo();
          min = BABYLON.Vector3.Minimize(min, boundingInfo.minimum);
          max = BABYLON.Vector3.Maximize(max, boundingInfo.maximum);
        }
      });
    });

    const center = BABYLON.Vector3.Center(min, max);
    const size = max.subtract(min);

    return { center, size };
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
