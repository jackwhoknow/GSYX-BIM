# BIM-Platform 开发计划

## 项目概述

**项目名称**: BIM-Platform  
**开发周期**: 12周 (Phase 1)  
**目标**: 构建支持Windows/Web双平台的BIM建模系统，预留企业级扩展接口

### 核心特性
- ✅ 多平台支持：Windows(桌面) / Web(浏览器)
- ✅ 多格式支持：IFC导入导出，预留STEP/GLTF接口
- ✅ 几何建模：直墙/弧形墙、门窗、楼板
- ✅ 渲染引擎：Babylon.js 8.0 (WebGPU)
- ✅ 插件系统：预留商业库对接接口
- ✅ 存储抽象：本地/云端存储预留

---

## 技术栈

### 前端
- **框架**: React 18 + TypeScript 5
- **渲染**: Babylon.js 8.0 (WebGPU优先)
- **UI组件**: Ant Design 5.x
- **构建**: Vite 5.x

### 几何计算
- **Web端**: Manifold WASM (多边形建模)
- **桌面端**: OpenCASCADE Node Addon (NURBS精确建模)
- **精度**: 毫米级 (弦高误差 ≤ 1mm)

### 数据
- **IFC处理**: web-ifc
- **存储**: 本地JSON文件 (预留云端接口)
- **序列化**: Protobuf (预留)

---

## 架构设计

```
┌─────────────────────────────────────────────────────────────┐
│                         前端层                               │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐      │
│  │   Desktop    │  │     Web      │  │   Mobile     │      │
│  │  (Electron)  │  │  (Browser)   │  │  (View Only) │      │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘      │
│         │                  │                  │             │
│         └──────────────────┼──────────────────┘             │
│                            │                                │
│  React 18 + TypeScript + Babylon.js (WebGPU)               │
│  • Ant Design UI组件                                       │
│  • 场景管理器 (跨平台兼容)                                  │
│  • 属性面板 + 建模工具栏                                    │
└────────────────────────────┼────────────────────────────────┘
                             │
┌────────────────────────────▼────────────────────────────────┐
│                    服务抽象层                                │
│                                                              │
│  ┌─────────────────────┐  ┌─────────────────────────────┐  │
│  │ IGeometryService    │  │ IStorageService             │  │
│  │ • Manifold (WASM)   │  │ • LocalFileStorage          │  │
│  │ • OpenCASCADE (桌面)│  │ • CloudStorage (预留)       │  │
│  │ • Commercial (预留) │  │                             │  │
│  └─────────────────────┘  └─────────────────────────────┘  │
│                                                              │
│  ┌─────────────────────┐  ┌─────────────────────────────┐  │
│  │ Plugin System       │  │ IFC Service                 │  │
│  │ • 商业库接口预留    │  │ • web-ifc导入导出           │  │
│  │ • 动态加载预留      │  │ • 增量更新预留              │  │
│  └─────────────────────┘  └─────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

---

## Phase 1A: 基础建模系统 (Week 1-8)

### Week 1-2: 框架迁移与渲染引擎

#### 目标
- 从Three.js迁移到Babylon.js 8.0
- 建立PBR材质系统
- 搭建Ant Design UI框架

#### 详细任务

**Day 1-3: 环境搭建**
```bash
# 创建特性分支
git checkout -b feature/phase1-foundation

# 安装Babylon.js
npm install @babylonjs/core@^7.0.0 \
            @babylonjs/materials@^7.0.0 \
            @babylonjs/loaders@^7.0.0 \
            @babylonjs/gui@^7.0.0 \
            @babylonjs/inspector@^7.0.0

# 卸载Three.js
npm uninstall three @types/three
```

**Day 4-7: SceneManager重构**
- 实现BabylonSceneManager类
- 支持WebGPU优先，降级到WebGL2
- 保留与旧API兼容的接口

**关键代码:**
```typescript
export class BabylonSceneManager {
  private engine: BABYLON.Engine;
  private scene: BABYLON.Scene;
  private camera: BABYLON.ArcRotateCamera;
  private highlightLayer: BABYLON.HighlightLayer;
  
  constructor(canvas: HTMLCanvasElement) {
    // WebGPU优先
    this.engine = new BABYLON.Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      antialias: true
    });
    
    this.scene = new BABYLON.Scene(this.engine);
    this.setupEnvironment();
  }
  
  // 选择构件高亮
  selectElement(id: string): void {
    const mesh = this.scene.getMeshByName(id);
    if (mesh) {
      this.highlightLayer.addMesh(mesh, BABYLON.Color3.Yellow());
    }
  }
}
```

**Day 8-10: PBR材质系统**
- 实现MaterialManager
- 创建建筑常用材质预设（混凝土、玻璃、钢材）
- 支持金属度/粗糙度参数

**Day 11-14: UI框架**
- 集成Ant Design
- 创建工具栏组件
- 创建视口组件

#### 交付物
- [x] Babylon.js渲染引擎运行
- [x] PBR材质系统
- [x] 基础UI框架

---

### Week 3-4: Manifold WASM集成

#### 目标
- 集成Manifold WASM模块
- 实现几何服务抽象层
- 支持布尔运算和网格简化

#### 详细任务

**Day 15-17: WASM模块初始化**
```typescript
// src/services/manifold/ManifoldLoader.ts
import ManifoldModule from '@manifold3d/manifold';

let manifoldInstance: any = null;

export async function initManifold(): Promise<any> {
  if (manifoldInstance) return manifoldInstance;
  
  const wasmModule = await ManifoldModule();
  manifoldInstance = {
    Manifold: wasmModule.Manifold,
    Mesh: wasmModule.Mesh,
    CrossSection: wasmModule.CrossSection
  };
  
  // 设置毫米级精度
  manifoldInstance.setTolerance?.(0.001);
  
  return manifoldInstance;
}
```

**Day 18-21: 几何服务接口**
```typescript
// src/services/abstract/IGeometryService.ts

export interface IGeometryService {
  createBox(dimensions: Vector3): Promise<MeshData>;
  createCylinder(radius: number, height: number): Promise<MeshData>;
  booleanOperation(operation: BooleanOperation): Promise<MeshData>;
  simplifyMesh(mesh: MeshData, targetTriangles: number): Promise<MeshData>;
  
  // ⚠️ 预留NURBS接口
  // createNurbsSurface?(): Promise<NurbsData>;
}

// 工厂模式
export class GeometryServiceFactory {
  static create(config: GeometryConfig): IGeometryService {
    switch (config.provider) {
      case 'manifold':
        return new ManifoldGeometryService();
      case 'opencascade':
        throw new Error('OpenCASCADE not implemented yet');
      case 'commercial':
        return new CommercialGeometryProxy(config.license);
      default:
        return new ManifoldGeometryService();
    }
  }
}
```

**Day 22-25: 布尔运算实现**
```typescript
export class ManifoldGeometryService implements IGeometryService {
  async booleanOperation(operation: BooleanOperation): Promise<MeshData> {
    const { Manifold } = await initManifold();
    
    const target = this.convertFromMeshData(operation.target);
    const tool = this.convertFromMeshData(operation.tool);
    
    let result;
    switch (operation.type) {
      case 'union':
        result = target.add(tool);
        break;
      case 'subtract':
        result = target.subtract(tool);
        break;
      case 'intersect':
        result = target.intersect(tool);
        break;
    }
    
    return this.convertToMeshData(result);
  }
}
```

**Day 26-28: 弧形细分算法**
```typescript
// 弧形墙多边形逼近 (弦高误差 ≤ 1mm)
private calculateArcSegments(radius: number, sweepAngle: number): number {
  const maxChordHeight = 1.0; // mm
  const sweepRadians = (sweepAngle * Math.PI) / 180;
  
  // θ = 2 * acos(1 - h/r)
  const segmentAngle = 2 * Math.acos(1 - maxChordHeight / radius);
  const segments = Math.ceil(sweepRadians / segmentAngle);
  
  return Math.max(8, Math.min(64, segments));
}
```

#### 交付物
- [x] Manifold WASM集成
- [x] 布尔运算 (并/交/差)
- [x] 弧形细分算法
- [x] 几何服务抽象层

---

### Week 5-6: 基础构件建模

#### 目标
- 实现墙体建模（直墙/弧形墙）
- 实现门窗开洞
- 实现楼板创建

#### 详细任务

**Day 29-31: WallBuilder**
```typescript
// src/modeling/builders/WallBuilder.ts

export interface StraightWallParams {
  type: 'straight';
  startPoint: Vector3;
  endPoint: Vector3;
  height: number;      // mm
  thickness: number;   // mm
}

export interface ArcWallParams {
  type: 'arc';
  center: Vector3;
  radius: number;
  startAngle: number;
  sweepAngle: number;
  height: number;
  thickness: number;
}

export class WallBuilder {
  async createWall(params: WallParams): Promise<BIMElement> {
    switch (params.type) {
      case 'straight':
        return this.createStraightWall(params);
      case 'arc':
        return this.createArcWall(params);
    }
  }
  
  private async createArcWall(params: ArcWallParams): Promise<BIMElement> {
    const segments = this.calculateArcSegments(params.radius, params.sweepAngle);
    
    // 生成圆弧轮廓
    const profile = [];
    for (let i = 0; i <= segments; i++) {
      const angle = params.startAngle + (params.sweepAngle * i / segments);
      const rad = (angle * Math.PI) / 180;
      profile.push([
        params.center.x + params.radius * Math.cos(rad),
        params.center.z + params.radius * Math.sin(rad)
      ]);
    }
    
    // 拉伸成墙体
    const crossSection = new CrossSection(profile, true);
    const wall = crossSection.extrude(params.height);
    
    return {
      id: generateUUID(),
      type: 'wall',
      subtype: 'arc',
      geometry: { mesh: this.convertToMeshData(wall) },
      parameters: params
    };
  }
}
```

**Day 32-35: OpeningBuilder（门窗）**
```typescript
export class OpeningBuilder {
  async createOpening(wall: BIMElement, params: OpeningParams) {
    // 1. 创建洞口几何
    const opening = await this.geometryService.createBox({
      x: params.width,
      y: params.height,
      z: wall.parameters.thickness + 10 // 确保穿透
    });
    
    // 2. 布尔减法
    const wallWithOpening = await this.geometryService.booleanOperation({
      type: 'subtract',
      target: wall.geometry.mesh,
      tool: opening
    });
    
    // 3. 返回更新后的墙体和门窗构件
    return {
      wall: { ...wall, geometry: { mesh: wallWithOpening } },
      opening: {
        id: generateUUID(),
        type: params.type, // 'window' | 'door'
        geometry: { mesh: opening }
      }
    };
  }
}
```

**Day 36-38: SlabBuilder（楼板）**
```typescript
export interface SlabParams {
  boundary: Vector3[];  // 多边形边界
  thickness: number;    // mm
  elevation: number;    // mm，顶部标高
}

export class SlabBuilder {
  async createSlab(params: SlabParams): Promise<BIMElement> {
    // 2D截面
    const profile = params.boundary.map(p => [p.x, p.z]);
    const crossSection = new CrossSection(profile, true);
    
    // 向下拉伸
    const slab = crossSection.extrude(-params.thickness);
    
    return {
      id: generateUUID(),
      type: 'slab',
      geometry: { mesh: this.convertToMeshData(slab) },
      parameters: params
    };
  }
}
```

**Day 39-42: ColumnBuilder & 集成**

#### 交付物
- [x] 直墙/弧形墙建模
- [x] 门窗开洞（布尔运算）
- [x] 楼板创建
- [x] 构件变换（移动/旋转）

---

### Week 7-8: IFC集成与UI完善

#### 目标
- 实现IFC导入/导出
- 完善属性面板
- 集成测试

#### 详细任务

**Day 43-45: IFC导入**
```typescript
// src/services/ifc/IFCImporter.ts
import * as WebIFC from 'web-ifc';

export class IFCImporter {
  private ifcAPI: WebIFC.IfcAPI;
  
  async import(buffer: ArrayBuffer): Promise<BIMModel> {
    const modelID = await this.ifcAPI.OpenModel(buffer, {
      COORDINATE_TO_ORIGIN: true
    });
    
    const elements: BIMElement[] = [];
    const products = await this.ifcAPI.GetLineIDsWithType(modelID, 1072426053);
    
    for (let i = 0; i < products.size(); i++) {
      const expressID = products.get(i);
      const element = await this.parseElement(modelID, expressID);
      if (element) elements.push(element);
    }
    
    this.ifcAPI.CloseModel(modelID);
    return { id: generateUUID(), elements };
  }
}
```

**Day 46-49: IFC导出**
- 将BIMElement转换为IFC格式
- 支持增量导出

**Day 50-52: 属性面板**
```tsx
// src/components/PropertyPanel.tsx
export const PropertyPanel: React.FC = () => {
  const { selectedElement, updateElement } = useBIMStore();
  
  if (!selectedElement) {
    return <Empty description="请选择一个构件" />;
  }
  
  return (
    <Card title={selectedElement.name}>
      <Tabs>
        <Tabs.TabPane tab="几何" key="geometry">
          <GeometryEditor 
            element={selectedElement}
            onChange={updateElement}
          />
        </Tabs.TabPane>
        <Tabs.TabPane tab="材质" key="material">
          <MaterialSelector element={selectedElement} />
        </Tabs.TabPane>
      </Tabs>
    </Card>
  );
};
```

**Day 53-56: 集成测试**
- 端到端测试
- 性能测试（1000构件）
- Bug修复

#### 交付物
- [x] IFC导入/导出
- [x] 属性面板
- [x] 建模工具栏
- [x] 基础测试覆盖

---

## Phase 1B: 企业级接口预留 (Week 9-12)

### Week 9-10: 插件系统框架

#### 目标
- 设计插件系统架构
- 预留商业库对接接口
- 实现插件管理器

#### 详细任务

**Day 57-60: 插件接口设计**
```typescript
// src/core/plugin-system/interfaces/IPlugin.ts

export interface IPlugin {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  readonly type: 'geometry' | 'renderer' | 'io' | 'analysis';
  
  // 生命周期
  initialize(context: PluginContext): Promise<void>;
  activate(): Promise<void>;
  deactivate(): Promise<void>;
  
  // 能力声明
  readonly capabilities: PluginCapability[];
}

export interface PluginCapability {
  readonly type: string;
  readonly priority: number;  // 高优先级覆盖低优先级
}

// 具体能力接口预留
export interface IBooleanOperationCapability {
  readonly type: 'boolean-operation';
  perform(operation: BooleanOperation): Promise<MeshData>;
}

export interface INurbsCapability {
  readonly type: 'nurbs-surface';
  createSurface(controlPoints: Vector3[][], degree: number): Promise<any>;
}
```

**插件管理器:**
```typescript
export class PluginManager {
  private plugins: Map<string, IPlugin> = new Map();
  
  async registerPlugin(plugin: IPlugin): Promise<void> {
    await plugin.initialize(this.createContext());
    this.plugins.set(plugin.id, plugin);
  }
  
  // ⚠️ 预留：动态加载
  async loadPluginFromURL(url: string): Promise<void> {
    throw new Error('Dynamic plugin loading not implemented');
  }
  
  // ⚠️ 预留：授权验证
  async verifyLicense(pluginId: string): Promise<boolean> {
    return true; // Phase 2实现
  }
}
```

#### 交付物
- [x] 插件系统框架
- [x] 商业库接口预留
- [x] 能力注册机制

---

### Week 11: 存储抽象层

#### 目标
- 设计存储服务接口
- 实现本地文件存储
- 预留云端存储接口

#### 详细任务

**存储接口:**
```typescript
// src/services/storage/interfaces/IStorageService.ts

export interface IStorageService {
  saveModel(model: BIMModel): Promise<string>;
  loadModel(id: string): Promise<BIMModel>;
  deleteModel(id: string): Promise<void>;
  listModels(): Promise<ModelListItem[]>;
  
  // ⚠️ 预留：版本管理
  // createVersion(id: string, comment: string): Promise<string>;
  
  // ⚠️ 预留：云端同步
  // syncToCloud(id: string): Promise<void>;
}

// 本地实现
export class LocalFileStorage implements IStorageService {
  async saveModel(model: BIMModel): Promise<string> {
    const filePath = `${this.basePath}/${model.id}.json`;
    await fs.writeFile(filePath, JSON.stringify(model));
    return model.id;
  }
}

// ⚠️ 预留：云端实现
export class CloudObjectStorage implements IStorageService {
  async saveModel(model: BIMModel): Promise<string> {
    throw new Error('Cloud storage not implemented');
  }
}
```

#### 交付物
- [x] 存储服务接口
- [x] 本地文件存储实现
- [x] 云端存储接口预留

---

### Week 12: API抽象与部署准备

#### 目标
- 预留云端服务接口
- 配置构建系统
- 编写文档

#### 详细任务

**Day 61-63: 云端服务接口**
```typescript
// src/services/cloud/interfaces/ICloudService.ts

// ⚠️ 预留：云端几何计算
export interface ICloudGeometryService {
  performBoolean(meshA: MeshData, meshB: MeshData, operation: string): Promise<MeshData>;
  simplifyMesh(mesh: MeshData, ratio: number): Promise<MeshData>;
}

// ⚠️ 预留：多人协作
export interface ICollaborationService {
  joinSession(sessionId: string): Promise<void>;
  broadcastChange(change: ModelChange): Promise<void>;
}

// ⚠️ 预留：授权服务
export interface ILicenseService {
  validateLicense(product: string, key: string): Promise<boolean>;
}
```

**Day 64-66: 构建配置**
```json
// package.json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "build:desktop": "npm run build && electron-builder",
    "build:wasm": "cd wasm && ./build.sh",
    "test": "vitest",
    "lint": "eslint src --ext .ts,.tsx"
  }
}
```

**Day 67-70: 文档编写**
- API文档 (TypeDoc)
- 架构设计文档
- 部署指南
- 插件开发指南

#### 交付物
- [x] 云端服务接口预留
- [x] 构建配置
- [x] 开发文档

---

## 性能指标

| 指标 | 目标值 | 测试方法 |
|------|--------|----------|
| 模型加载 | 1000构件 < 3秒 | 加载标准测试模型 |
| 布尔运算 | 简单开洞 < 100ms | 墙面开洞测试 |
| 渲染帧率 | > 30fps | 中等复杂度场景 |
| 内存占用 | < 500MB | 1000构件场景 |
| WASM加载 | < 2秒 | 首次加载时间 |

---

## 目录结构

```
bim-platform/
├── docs/                           # 文档
│   └── development-plan.md         # 本文件
├── packages/
│   ├── renderer/                   # React前端
│   │   ├── src/
│   │   │   ├── components/         # UI组件
│   │   │   │   ├── Toolbar.tsx
│   │   │   │   ├── PropertyPanel.tsx
│   │   │   │   └── Viewport.tsx
│   │   │   ├── services/           # 核心服务
│   │   │   │   ├── BabylonSceneManager.ts
│   │   │   │   ├── MaterialManager.ts
│   │   │   │   ├── abstract/       # 抽象接口
│   │   │   │   │   ├── IGeometryService.ts
│   │   │   │   │   └── IStorageService.ts
│   │   │   │   ├── manifold/       # Manifold实现
│   │   │   │   │   ├── ManifoldLoader.ts
│   │   │   │   │   └── ManifoldGeometryService.ts
│   │   │   │   ├── ifc/            # IFC处理
│   │   │   │   │   ├── IFCImporter.ts
│   │   │   │   │   └── IFCExporter.ts
│   │   │   │   └── storage/        # 存储实现
│   │   │   │       ├── LocalFileStorage.ts
│   │   │   │       └── CloudStorage.ts
│   │   │   ├── modeling/           # 建模工具
│   │   │   │   ├── builders/
│   │   │   │   │   ├── WallBuilder.ts
│   │   │   │   │   ├── OpeningBuilder.ts
│   │   │   │   │   └── SlabBuilder.ts
│   │   │   │   └── GeometryServiceFactory.ts
│   │   │   ├── core/               # 核心系统
│   │   │   │   └── plugin-system/  # 插件系统
│   │   │   │       ├── interfaces/
│   │   │   │       │   └── IPlugin.ts
│   │   │   │       ├── PluginManager.ts
│   │   │   │       └── capabilities/
│   │   │   │           ├── IBooleanOperationCapability.ts
│   │   │   │           └── INurbsCapability.ts
│   │   │   ├── types/              # TypeScript类型
│   │   │   │   ├── model.ts
│   │   │   │   └── geometry.ts
│   │   │   ├── store/              # 状态管理
│   │   │   ├── App.tsx
│   │   │   └── main.tsx
│   │   ├── package.json
│   │   └── vite.config.ts
│   └── main/                       # Electron主进程
│       └── src/
│           └── index.ts
├── scripts/                        # 构建脚本
│   └── build-wasm.sh
├── tests/                          # 测试
├── package.json
└── README.md
```

---

## 风险与应对

| 风险 | 可能性 | 影响 | 应对措施 |
|------|--------|------|----------|
| Manifold WASM性能不足 | 中 | 高 | 预留OpenCASCADE回退方案 |
| Babylon.js迁移困难 | 低 | 中 | 保留Three.js兼容层 |
| IFC导入格式兼容性 | 中 | 中 | 支持多种IFC版本，预留转换服务 |
| WebGPU浏览器支持 | 低 | 高 | 自动降级到WebGL2 |
| 团队C++经验不足 | 中 | 中 | Phase 2前提供培训，使用成熟封装 |

---

## 里程碑

| 里程碑 | 时间 | 关键交付 |
|--------|------|----------|
| **M1** | Week 4 | 渲染引擎迁移完成，Manifold集成 |
| **M2** | Week 8 | 基础建模功能完成，IFC导入导出 |
| **M3** | Week 12 | 企业级接口预留，文档完善 |

---

## 下一步行动

1. **创建特性分支**: `git checkout -b feature/phase1-foundation`
2. **Week 1开始**: 安装Babylon.js依赖
3. **代码审查**: 每3天提交一次进度
4. **测试覆盖**: 目标>70%单元测试覆盖率

---

**文档版本**: 1.0  
**创建日期**: 2026-03-11  
**最后更新**: 2026-03-11  
**作者**: AI Assistant
