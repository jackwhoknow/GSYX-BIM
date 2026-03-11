# BIM领域专用工具和库调研报告

## 一、IFC处理工具

### 1. web-ifc / IFC.js (engine_web-ifc)

**最新进展**
- 已重命名为 `engine_web-ifc`，由 ThatOpen Company 维护
- 当前版本 v0.77 (2026年3月发布)
- GitHub Stars: 903
- 技术栈: TypeScript (71.8%) + C++ (28.0%)

**核心特性**
- WebAssembly 编译的 IFC 读写引擎，接近原生性能
- 支持 IFC2x3, IFC4, IFC4.3
- 浏览器和 Node.js 双环境支持
- 多线程 WASM (web-ifc-mt.wasm)

**技术架构亮点**
```
┌─────────────────────────────────────────┐
│  WebIFC API (TypeScript)                │
├─────────────────────────────────────────┤
│  WASM Bridge                            │
├─────────────────────────────────────────┤
│  C++ Core (Emscripten编译)              │
│  - IFC Schema Parser                    │
│  - Geometry Engine                      │
│  - Memory Manager                       │
└─────────────────────────────────────────┘
```

**性能特点**
- 支持超大模型处理（通过streaming）
- 增量解析能力
- 内存管理优化

---

### 2. IfcOpenShell

**最新进展**
- 版本 v0.8.0 (稳定版)
- GitHub Stars: 2.4k
- 技术栈: C++ (74.9%) + Python (21.1%)

**生态系统**
| 工具 | 功能 | 用途 |
|------|------|------|
| Bonsai | Blender IFC 插件 | 可视化编辑 |
| IfcConvert | CLI 转换工具 | 格式转换 |
| ifcopenshell-python | Python 库 | 数据处理 |
| ifcclash | 碰撞检测 | 模型检查 |
| ifcdiff | 模型对比 | 版本管理 |
| ifccsv | 数据导入导出 | 报表生成 |

**技术架构**
```
IfcOpenShell 架构:
├── ifcparse     - IFC 文件解析器
├── ifcgeom      - 几何处理引擎
├── ifcwrap      - Python 绑定
├── serializers  - 多格式序列化
└── bonsai       - Blender 集成
```

**支持标准**
- IFC2x3 TC1, IFC4 Add2 TC1
- IFC4x1, IFC4x2, IFC4x3 Add2
- BCF, IDS, bSDD

---

### 3. IFC Engine (商业库)

**基本信息**
- 商业产品，由 RDF Ltd 开发
- 提供 C/C++ API
- 支持 IFC2x3, IFC4

**特点**
- 成熟的商业级实现
- 高性能几何引擎
- 完整的技术支持
- 授权费用较高

---

### 4. xeokit-sdk

**最新进展**
- 专业 BIM/AEC WebGL 渲染引擎
- AGPL-3.0 开源协议
- 由 Creoox AG 维护

**核心能力**
- 超紧凑 XKT 格式（IFC 压缩比可达 30:1）
- 双精度坐标渲染（GIS 级别精度）
- 秒级加载数十万构件

**技术栈**
```
xeokit 技术架构:
├── xeokit-sdk          - WebGL 渲染核心
├── xeokit-bim-viewer   - 开箱即用查看器
├── xeokit-convert      - 格式转换工具
│   └── IFC → XKT (通过 cxConverter)
├── cxConverter         - 高性能 IFC→GLB 转换器
└── Plugins:
    ├── WebIFCLoaderPlugin
    ├── BCFViewpointsPlugin
    ├── SectionPlanesPlugin
    ├── DistanceMeasurementsPlugin
    └── TreeViewPlugin
```

**独特优势**
- 自研 WebGL 引擎（非 Three.js）
- 专为 BIM 优化的渲染管线
- 支持构件级交互
- 内存占用优化

---

## 二、BIM 可视化平台

### 1. Speckle

**平台定位**
开源设计协作平台，替代文件交换模式

**核心功能**
- 实时数据连接（Connectors）
- 云端版本控制
- 3D Web 查看器
- Speckle Intelligence 数据分析

**技术架构**
```
Speckle 架构:
┌────────────────────────────────────────┐
│          Connectors Layer              │
│  Revit │ Rhino │ Grasshopper │ Blender │
├────────────────────────────────────────┤
│           Speckle Server               │
│  - GraphQL API                         │
│  - PostgreSQL (数据存储)               │
│  - Redis (缓存)                        │
│  - MinIO/S3 (文件存储)                 │
├────────────────────────────────────────┤
│          Frontend Applications         │
│  Web Viewer │ Dashboards │ Automate   │
└────────────────────────────────────────┘
```

**集成生态**
- Revit, Rhino, Grasshopper, Blender
- ArchiCAD, SketchUp, Navisworks
- Power BI, Databricks, OpenAI

**技术亮点**
- 几何+元数据无损传输
- 增量同步机制
- Webhook 自动化触发
- AI-ready 数据管道

---

### 2. BIMDATA.io

**平台特性**
- 云端 BIM 平台
- 可定制 3D 查看器
- BCF API 支持
- 私有化部署选项

**技术栈**
- 前端: Vue.js + 自研 Design System
- 后端: Python
- 查看器: 基于 xeokit-sdk
- 开源部分: https://github.com/bimdata

---

### 3. Autodesk Platform Services (原 Forge)

**Viewer 特性**
- SVF/SVF2 格式优化
- 120+ 格式支持
- WebGL 2.0 渲染
- 细粒度权限控制

**限制**
- 依赖云服务
- 数据主权问题
- 按量付费模式
- 2026年后 APS 转型

---

### 4. Trimble Connect Web Viewer

**特点**
- 商业产品
- 与 Tekla 深度集成
- 支持 BCF 协作
- 模型联邦能力

---

## 三、开源 BIM 平台

### 1. BIMserver

**基本信息**
- Java 实现 (98.7%)
- AGPL-3.0 协议
- GitHub Stars: 1.7k

**核心概念**
- 不是文件服务器，而是 IFC 对象数据库
- 模型驱动架构 (MDA)
- 支持查询、合并、过滤

**技术架构**
```
BIMserver 架构:
┌───────────────────────────────────────┐
│  Plugin System                        │
│  - Serializers (IFC, CityJSON, etc.)  │
│  - Services (模型检查、合并)           │
├───────────────────────────────────────┤
│  BIMserver Core                       │
│  - Model Store (BerkeleyDB)           │
│  - Query Engine                       │
│  - Version Control                    │
├───────────────────────────────────────┤
│  Interface Layer                      │
│  - JSON API                           │
│  - WebSockets                         │
│  - BIM Protocol                       │
└───────────────────────────────────────┘
```

**特色功能**
- BIMbot: 自动化处理脚本
- 多用户实时协作
- 模型变更通知

---

### 2. xBIM

**基本信息**
- .NET 实现 (C#)
- 由 xBIM Team 维护

**核心库**
- Xbim.Ifc: IFC 数据访问
- Xbim.Geometry: 几何引擎
- Xbim.ModelGeometry: 3D 可视化
- Xbim.COBie: COBie 支持

**适用场景**
- Windows/.NET 生态
- 桌面应用开发
- 与 Microsoft 技术栈集成

---

### 3. BimSPace (WebBIM)

**说明**
这是一个中文项目，需要进一步确认具体指代。
可能指:
- 国内 WebBIM 开源框架
- 或特定厂商的产品

建议关注更成熟的开源方案如:
- ThatOpen Components
- xeokit

---

## 四、技术方案对比

### IFC 处理性能对比

| 工具 | 语言 | 浏览器支持 | 大模型支持 | 开源协议 |
|------|------|------------|------------|----------|
| web-ifc | C++/WASM | ✅ | 中等 | MPL-2.0 |
| IfcOpenShell | C++/Python | ❌ | 优秀 | LGPL-3.0 |
| xeokit | JavaScript | ✅ | 优秀 | AGPL-3.0 |
| IFC Engine | C++ | ❌ | 优秀 | 商业 |

### 可视化引擎对比

| 特性 | xeokit | Three.js | Autodesk Viewer |
|------|--------|----------|-----------------|
| BIM专用优化 | ✅ 深度 | ❌ 通用 | ✅ 深度 |
| 双精度坐标 | ✅ | ❌ | ✅ |
| 加载速度 | 极快 | 一般 | 快 |
| 内存占用 | 低 | 高 | 中 |
| 自主可控 | ✅ | ✅ | ❌ |

---

## 五、可借鉴的技术方案

### 1. 推荐技术栈组合

**方案 A: 纯 Web 方案（轻量化）**
```
IFC解析: web-ifc (WASM)
渲染引擎: xeokit-sdk 或 Three.js
后端: Node.js + PostgreSQL
前端: React/Vue + TypeScript
```

**方案 B: 混合方案（高性能）**
```
IFC解析: IfcOpenShell (Python/C++)
格式转换: xeokit-convert (XKT)
渲染引擎: xeokit-sdk
后端: Python FastAPI + Redis
前端: Vue.js
```

**方案 C: 企业级方案（完整功能）**
```
数据平台: BIMserver (Java)
IFC处理: IfcOpenShell
渲染引擎: xeokit-sdk
前端: React + Speckle Connectors
```

### 2. 关键技术借鉴点

#### 2.1 文件格式优化 (XKT 方案)
```
IFC (49MB) 
  → cxConverter (IFC→GLB) 
  → xeokit-convert (GLB→XKT 1.5MB)
  → 浏览器加载 (~2-3秒)
```
**压缩原理:**
- 几何数据二进制化
- 实例化重复构件
- 元数据索引优化

#### 2.2 WebAssembly 架构
借鉴 web-ifc 的做法:
- C++ 核心逻辑
- Emscripten 编译为 WASM
- TypeScript 封装 API
- 多线程 Worker 支持

#### 2.3 数据流架构 (Speckle 模式)
```
Desktop App (Revit/Rhino)
  → Connector (增量提取)
  → Speckle Server (版本存储)
  → Web Viewer (实时同步)
  → Custom App (API消费)
```

#### 2.4 模块化插件系统 (BIMserver)
- 基于接口的插件架构
- 序列化器插件
- 服务插件
- 事件驱动机制

### 3. 性能优化策略

**大模型处理:**
- 八叉树空间分割
- LOD (Level of Detail) 层级
- 视锥体裁剪
- 实例化渲染

**内存管理:**
- 对象池复用
- 按需加载 (On-demand loading)
- 纹理图集 (Texture Atlas)
- GPU Instancing

**网络传输:**
- 二进制格式 (非 JSON)
- Gzip/Brotli 压缩
- HTTP/2 Server Push
- CDN 边缘缓存

### 4. 开发建议

**短期 (1-3个月):**
1. 集成 web-ifc 实现基础 IFC 查看
2. 使用 Three.js 快速搭建原型
3. 实现基本的构件选择和属性展示

**中期 (3-6个月):**
1. 引入 xeokit-sdk 替换渲染层
2. 搭建 IFC→XKT 转换服务
3. 实现 BCF 协作功能

**长期 (6-12个月):**
1. 自研 IFC 解析器优化
2. 实现 Web Worker 多线程
3. 数据版本控制系统
4. 自动化规则引擎

### 5. 开源合规注意

| 项目 | 协议 | 使用限制 |
|------|------|----------|
| xeokit-sdk | AGPL-3.0 | 商业需购买授权 |
| BIMserver | AGPL-3.0 | 修改需开源 |
| web-ifc | MPL-2.0 | 可商业使用 |
| IfcOpenShell | LGPL-3.0 | 修改需开源 |
| Speckle | MIT/Apache | 商业友好 |

---

## 六、总结

**当前最佳实践:**
1. **IFC 解析**: web-ifc (Web) + IfcOpenShell (Server)
2. **3D 渲染**: xeokit-sdk (专业) 或 Three.js (通用)
3. **数据平台**: Speckle (现代) 或 BIMserver (传统)
4. **格式转换**: XKT (xeokit) 或 glTF (通用)

**技术趋势:**
- WASM 成为浏览器端 IFC 处理标准
- XKT 格式在 BIM 领域逐渐普及
- 实时代码协作成为标配
- AI/ML 与 BIM 数据结合加深

**建议路线:**
- 项目初期使用 web-ifc + Three.js 快速验证
- 生产环境考虑 xeokit-sdk + 商业授权
- 数据交换参考 Speckle 的 Connector 架构
- 长期维护建议贡献开源社区

---

*报告生成时间: 2026年3月*
*数据来源: GitHub, 官方文档, 社区反馈*
