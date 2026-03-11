import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { IFCElement, IFCModel, ToolType } from '../types';

export class SceneManager {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private container: HTMLElement;
  private models: Map<string, IFCModel> = new Map();
  private selectedElements: Set<number> = new Set();
  private raycaster: THREE.Raycaster;
  private mouse: THREE.Vector2;
  private currentTool: ToolType = 'orbit';
  private selectionBox: THREE.Box3Helper | null = null;
  private onSelectionChange?: (elements: IFCElement[]) => void;

  constructor(container: HTMLElement) {
    this.container = container;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera();
    this.renderer = new THREE.WebGLRenderer();
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();

    this.init();
  }

  private init(): void {
    // 设置场景背景
    this.scene.background = new THREE.Color(0x1a1a1a);

    // 设置相机
    const aspect = this.container.clientWidth / this.container.clientHeight;
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 10000);
    this.camera.position.set(50, 50, 50);
    this.camera.lookAt(0, 0, 0);

    // 设置渲染器
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // 设置控制器
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 1;
    this.controls.maxDistance = 5000;

    // 添加灯光
    this.setupLights();

    // 添加网格
    this.setupGrid();

    // 绑定事件
    this.bindEvents();

    // 开始渲染循环
    this.animate();
  }

  private setupLights(): void {
    // 环境光
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambientLight);

    // 方向光
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(100, 200, 100);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    this.scene.add(directionalLight);

    // 补光
    const fillLight = new THREE.DirectionalLight(0xffffff, 0.3);
    fillLight.position.set(-100, 50, -100);
    this.scene.add(fillLight);
  }

  private setupGrid(): void {
    const gridHelper = new THREE.GridHelper(100, 50, 0x444444, 0x333333);
    this.scene.add(gridHelper);

    // 坐标轴
    const axesHelper = new THREE.AxesHelper(10);
    this.scene.add(axesHelper);
  }

  private bindEvents(): void {
    // 窗口大小变化
    window.addEventListener('resize', () => {
      this.onWindowResize();
    });

    // 鼠标事件
    this.renderer.domElement.addEventListener('click', (event) => {
      this.onMouseClick(event);
    });

    this.renderer.domElement.addEventListener('mousemove', (event) => {
      this.onMouseMove(event);
    });
  }

  private onWindowResize(): void {
    const aspect = this.container.clientWidth / this.container.clientHeight;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
  }

  private onMouseClick(event: MouseEvent): void {
    if (this.currentTool !== 'select') return;

    // 计算鼠标位置
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    // 射线检测
    this.raycaster.setFromCamera(this.mouse, this.camera);
    
    const meshes: THREE.Mesh[] = [];
    this.models.forEach(model => {
      model.scene.traverse(child => {
        if (child instanceof THREE.Mesh) {
          meshes.push(child);
        }
      });
    });

    const intersects = this.raycaster.intersectObjects(meshes);

    if (intersects.length > 0) {
      const object = intersects[0].object;
      const expressID = object.userData.expressID;
      
      if (expressID) {
        this.selectElement(expressID);
      }
    } else {
      this.clearSelection();
    }
  }

  private onMouseMove(event: MouseEvent): void {
    // 可以在这里实现悬停效果
  }

  private selectElement(expressID: number): void {
    // 清除之前的选择
    this.clearSelection();

    // 添加新选择
    this.selectedElements.add(expressID);

    // 高亮选中的构件
    this.models.forEach(model => {
      const element = model.elements.find(e => e.expressID === expressID);
      if (element && element.mesh) {
        const material = element.mesh.material as THREE.MeshPhongMaterial;
        material.emissive.setHex(0x444444);
        
        // 显示选择框
        this.showSelectionBox(element);
      }
    });

    // 触发选择变更回调
    if (this.onSelectionChange) {
      const selectedElements = this.getSelectedElements();
      this.onSelectionChange(selectedElements);
    }
  }

  private clearSelection(): void {
    this.selectedElements.forEach(id => {
      this.models.forEach(model => {
        const element = model.elements.find(e => e.expressID === id);
        if (element && element.mesh) {
          const material = element.mesh.material as THREE.MeshPhongMaterial;
          material.emissive.setHex(0x000000);
        }
      });
    });

    this.selectedElements.clear();

    // 移除选择框
    if (this.selectionBox) {
      this.scene.remove(this.selectionBox);
      this.selectionBox = null;
    }

    if (this.onSelectionChange) {
      this.onSelectionChange([]);
    }
  }

  private showSelectionBox(element: IFCElement): void {
    if (!element.boundingBox) return;

    if (this.selectionBox) {
      this.scene.remove(this.selectionBox);
    }

    this.selectionBox = new THREE.Box3Helper(element.boundingBox, 0xffff00);
    this.scene.add(this.selectionBox);
  }

  private animate(): void {
    requestAnimationFrame(() => this.animate());
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  // 公共方法

  addModel(model: IFCModel): void {
    this.models.set(model.id, model);
    this.scene.add(model.scene);
    this.fitView();
  }

  removeModel(modelId: string): void {
    const model = this.models.get(modelId);
    if (model) {
      this.scene.remove(model.scene);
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
        this.controls.enabled = true;
        this.controls.enableRotate = true;
        this.controls.enablePan = false;
        break;
      case 'pan':
        this.controls.enabled = true;
        this.controls.enableRotate = false;
        this.controls.enablePan = true;
        break;
      case 'select':
        this.controls.enabled = true;
        break;
      default:
        this.controls.enabled = true;
    }
  }

  fitView(): void {
    if (this.models.size === 0) return;

    const box = new THREE.Box3();
    this.models.forEach(model => {
      box.expandByObject(model.scene);
    });

    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    const fov = this.camera.fov * (Math.PI / 180);
    const cameraZ = Math.abs(maxDim / 2 / Math.tan(fov / 2)) * 1.5;

    this.camera.position.set(center.x + cameraZ, center.y + cameraZ, center.z + cameraZ);
    this.camera.lookAt(center);
    this.controls.target.copy(center);
    this.controls.update();
  }

  resetView(): void {
    this.camera.position.set(50, 50, 50);
    this.camera.lookAt(0, 0, 0);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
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
        const radians = (angle * Math.PI) / 180;
        switch (axis) {
          case 'x':
            element.mesh.rotation.x += radians;
            break;
          case 'y':
            element.mesh.rotation.y += radians;
            break;
          case 'z':
            element.mesh.rotation.z += radians;
            break;
        }
        
        // 更新包围盒
        element.boundingBox = new THREE.Box3().setFromObject(element.mesh);
        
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
        element.mesh.position.x += x;
        element.mesh.position.y += y;
        element.mesh.position.z += z;
        
        // 更新包围盒
        element.boundingBox = new THREE.Box3().setFromObject(element.mesh);
        
        // 更新选择框
        if (this.selectedElements.has(expressID)) {
          this.showSelectionBox(element);
        }
      }
    });
  }

  dispose(): void {
    this.renderer.dispose();
    this.controls.dispose();
    this.container.removeChild(this.renderer.domElement);
  }
}
