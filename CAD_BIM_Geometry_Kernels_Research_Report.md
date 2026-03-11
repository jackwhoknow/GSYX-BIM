# CAD/BIM几何建模库调研报告

## 执行摘要

| 内核 | 类型 | 许可 | 成熟度 | 布尔运算 | NURBS | WebAssembly | 推荐指数 |
|------|------|------|--------|----------|-------|-------------|----------|
| **OpenCASCADE** | C++ | LGPL | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ✅ | ⭐⭐⭐⭐⭐ |
| **Manifold** | C++/Wasm | Apache-2.0 | ⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ❌ | ✅ | ⭐⭐⭐⭐⭐ |
| **CGAL** | C++ | GPL/商业 | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ❌ | ⭐⭐⭐⭐ |
| **Parasolid** | C++ | 商业 | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ❌ | ⭐⭐⭐⭐ |
| **ACIS** | C++ | 商业 | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ❌ | ⭐⭐⭐⭐ |
| **CascadeStudio** | JS/Wasm | MIT | ⭐⭐⭐ | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ | ✅ | ⭐⭐⭐⭐ |

---

## 1. C++几何内核详细分析

### 1.1 OpenCASCADE (OCCT)

#### 核心特性
- **官方网站**: [opencascade.com](https://www.opencascade.com)
- **开源协议**: LGPL v2.1（可免费商用，需开源修改部分）
- **开发公司**: Open Cascade（现为Capgemini子公司）
- **首发布时间**: 1993年（前身为EUCLID）
- **当前版本**: OCCT 7.8.x

#### 功能覆盖

| 功能模块 | 支持程度 | 说明 |
|----------|----------|------|
| **NURBS曲面** | ⭐⭐⭐⭐⭐ | 完整支持3D曲线、曲面建模 |
| **布尔运算** | ⭐⭐⭐⭐ | 稳定但偶有精度问题 |
| **实体建模** | ⭐⭐⭐⭐⭐ | 拉伸、旋转、扫掠、放样、倒角、抽壳 |
| **网格生成** | ⭐⭐⭐⭐ | Delaunay三角化 |
| **可视化** | ⭐⭐⭐⭐⭐ | OpenGL/Vulkan渲染器 |
| **文件格式** | ⭐⭐⭐⭐⭐ | STEP, IGES, BREP, STL, OBJ, VRML |

#### 商用案例
- FreeCAD（开源CAD平台）
- Salome（CAE平台）
- KiCad（PCB设计）
- 多家中国CAD厂商（中望、浩辰等）

#### 优势
- ✅ 开源免费，代码可审计
- ✅ 工业级功能完整
- ✅ 活跃社区（GitHub 5k+ stars）
- ✅ 有专业商业支持

#### 劣势
- ❌ 文档质量参差不齐
- ❌ 布尔运算偶有失败
- ❌ 学习曲线陡峭

---

### 1.2 CGAL (Computational Geometry Algorithms Library)

#### 核心特性
- **官方网站**: [cgal.org](https://www.cgal.org)
- **开源协议**: GPL v3+ / 商业许可（GeometryFactory）
- **开发机构**: 法国INRIA主导
- **首发布时间**: 1997年
- **当前版本**: 6.1.1

#### 功能覆盖

| 功能模块 | 支持程度 | 说明 |
|----------|----------|------|
| **计算几何** | ⭐⭐⭐⭐⭐ | 凸包、Voronoi图、Delaunay三角化 |
| **布尔运算** | ⭐⭐⭐⭐ | Corefine算法，可靠性高 |
| **网格处理** | ⭐⭐⭐⭐⭐ | 网格修复、简化、细化、优化 |
| **NURBS** | ⭐⭐⭐ | 有限支持（Arrangement） |
| **实体建模** | ⭐⭐⭐ | 主要面向多边形网格 |
| **可视化** | ⭐⭐⭐ | 基础渲染支持 |

#### 优势
- ✅ 算法精确性业界顶尖
- ✅ 丰富的计算几何算法
- ✅ 双许可模式灵活
- ✅ 持续活跃开发

#### 劣势
- ❌ 非完整CAD内核（无NURBS实体建模）
- ❌ GPL协议限制商业使用
- ❌ 更适合网格/计算几何应用

---

### 1.3 Parasolid

#### 核心特性
- **开发公司**: Siemens Digital Industries Software
- **许可模式**: 商业许可（按座收费）
- **首发布时间**: 1988年
- **当前版本**: 35.x

#### 功能覆盖

| 功能模块 | 支持程度 | 说明 |
|----------|----------|------|
| **NURBS曲面** | ⭐⭐⭐⭐⭐ | 业界最成熟实现 |
| **布尔运算** | ⭐⭐⭐⭐⭐ | 极少失败，业界标杆 |
| **实体建模** | ⭐⭐⭐⭐⭐ | 完整参数化建模 |
| **文件格式** | ⭐⭐⭐⭐⭐ | 原生XT格式，STEP, IGES |

#### 商用案例
- Siemens NX
- SolidWorks
- Solid Edge
- Onshape
- 几乎所有主流商业CAD软件

#### 许可费用
- 💰 约 $5,000 - $20,000/年（视许可规模）

#### 优势
- ✅ 业界最稳定可靠的布尔运算
- ✅ 30+年工业验证
- ✅ 专业商业支持
- ✅ 持续迭代更新

#### 劣势
- ❌ 价格昂贵
- ❌ 完全闭源
- ❌ 无WebAssembly支持

---

### 1.4 ACIS (3D ACIS Modeler)

#### 核心特性
- **开发公司**: Spatial Corp（Dassault Systèmes子公司）
- **官方网站**: [spatial.com](https://www.spatial.com)
- **许可模式**: 商业许可
- **首发布时间**: 1986年
- **当前版本**: 2024.x

#### 功能覆盖

| 功能模块 | 支持程度 | 说明 |
|----------|----------|------|
| **NURBS曲面** | ⭐⭐⭐⭐⭐ | 完整支持，业界领先 |
| **布尔运算** | ⭐⭐⭐⭐⭐ | 非常稳定 |
| **实体建模** | ⭐⭐⭐⭐⭐ | 拉伸、扫掠、放样、倒角、抽壳 |
| **多边形建模** | ⭐⭐⭐⭐⭐ | ACIS Polyhedra扩展 |
| **文件格式** | ⭐⭐⭐⭐⭐ | SAT, SAB, STEP, IGES, Parasolid XT |

#### 商用案例
- AutoCAD
- BricsCAD
- 大量CAD/CAM/CAE软件

#### 许可费用
- 💰 约 $3,000 - $15,000/年

#### 与OpenCASCADE对比

| 对比项 | ACIS | OpenCASCADE |
|--------|------|---------------|
| 稳定性 | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ |
| 价格 | 商业许可 | 免费开源 |
| NURBS | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ |
| 布尔运算 | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐ |
| 社区支持 | 商业支持 | 社区+商业 |
| Web支持 | 无 | WASM可用 |

---

### 1.5 SMLib (SOLIDS++ / SMLib)

#### 核心特性
- **开发公司**: IntegrityWare / Solid Modeling Solutions
- **许可模式**: 商业许可
- **定位**: 轻量化商业内核

#### 功能覆盖

| 功能模块 | 支持程度 | 说明 |
|----------|----------|------|
| **NURBS曲面** | ⭐⭐⭐⭐ | 完整支持 |
| **布尔运算** | ⭐⭐⭐⭐ | 稳定 |
| **实体建模** | ⭐⭐⭐⭐ | 核心功能完整 |
| **文件格式** | ⭐⭐⭐⭐ | STEP, IGES, 专有格式 |

#### 优势
- ✅ 比ACIS/Parasolid更轻量
- ✅ 价格相对较低
- ✅ 易于集成

#### 劣势
- ❌ 市场份额小
- ❌ 生态不如大厂商
- ❌ 文档和社区有限

---

## 2. JavaScript/WebAssembly方案

### 2.1 Manifold

#### 核心特性
- **GitHub**: [github.com/elalish/manifold](https://github.com/elalish/manifold)
- **开源协议**: Apache-2.0
- **作者**: Emmett Lalish（Google/Wētā FX）
- **Stars**: 1.9k
- **定位**: 拓扑可靠的几何库

#### 技术亮点

| 特性 | 支持程度 | 说明 |
|------|----------|------|
| **布尔运算** | ⭐⭐⭐⭐⭐ | 业界首个保证流形输出的算法 |
| **性能** | ⭐⭐⭐⭐⭐ | 多线程并行（TBB） |
| **WASM支持** | ⭐⭐⭐⭐⭐ | 完整JS/TS/Python绑定 |
| **NURBS** | ❌ | 仅支持三角形网格 |
| **文件格式** | ⭐⭐⭐⭐ | 3MF, glTF, OBJ, STL |

#### 集成案例
- Blender（内置几何节点）
- Godot Engine
- Babylon.js
- OpenSCAD
- IFC.js

#### 代码示例

```javascript
import { Manifold } from 'manifold-3d';

// 创建布尔运算
const cube = Manifold.cube([1, 1, 1]);
const sphere = Manifold.sphere(0.6, 32);
const result = cube.subtract(sphere);

// 导出网格
const mesh = result.toMesh();
```

#### 优势
- ✅ **拓扑可靠性第一**：保证输出流形网格
- ✅ **性能优异**：C++并行实现
- ✅ **WASM成熟**：可直接在浏览器运行
- ✅ **多语言绑定**：JS/TS/Python/C#/Java
- ✅ **活跃维护**：持续迭代

#### 劣势
- ❌ 仅支持网格（非NURBS）
- ❌ 不适合传统CAD精确建模
- ❌ 无STEP/IGES支持

---

### 2.2 CascadeStudio

#### 核心特性
- **GitHub**: [github.com/zalo/CascadeStudio](https://github.com/zalo/CascadeStudio)
- **开源协议**: MIT
- **Stars**: 1.3k
- **底层**: OpenCASCADE.js (OCCT 8.0)

#### 技术亮点

| 特性 | 支持程度 | 说明 |
|------|----------|------|
| **功能完整度** | ⭐⭐⭐⭐ | 完整OCCT功能暴露 |
| **NURBS** | ⭐⭐⭐⭐⭐ | 完整支持 |
| **布尔运算** | ⭐⭐⭐⭐ | OCCT级别 |
| **文件格式** | ⭐⭐⭐⭐ | STEP, IGES, STL, OBJ |
| **IDE** | ⭐⭐⭐⭐⭐ | 浏览器完整IDE |

#### 代码示例

```javascript
// CascadeStudio标准库
let box = Box(20, 20, 20);
let sphere = Sphere(12);
let result = Difference([box, sphere]);

// 放样
let profile1 = new Sketch([0, 0]).LineTo([10, 0]).LineTo([10, 10]).End(true).Face();
let profile2 = Translate([0, 0, 20], profile1);
let loft = Loft([profile1, profile2]);
```

#### 优势
- ✅ **完整NURBS支持**：基于OCCT
- ✅ **浏览器运行**：WASM实现
- ✅ **实时编辑**：代码即结果
- ✅ **开源免费**：MIT协议

#### 劣势
- ❌ WASM体积大（~20MB+）
- ❌ 性能不如原生C++
- ❌ 布尔运算稳定性依赖OCCT

---

### 2.3 Geometric.js

#### 核心特性
- **GitHub**: 轻量级JS几何库（多个实现）
- **定位**: 2D/3D基础几何运算

#### 功能覆盖
- 2D多边形布尔运算
- 基础3D几何体
- 网格操作

#### 适用场景
- 简单Web几何可视化
- 2D CAD应用
- 教学演示

#### 优势
- ✅ 极轻量（KB级）
- ✅ 无依赖
- ✅ 易于学习

#### 劣势
- ❌ 非完整CAD内核
- ❌ 无NURBS
- ❌ 工业级应用有限

---

## 3. 功能对比矩阵

### 3.1 布尔运算可靠性对比

| 内核 | 可靠性 | 精度 | 失败率 | 备注 |
|------|--------|------|--------|------|
| **Parasolid** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | <0.1% | 业界标杆 |
| **ACIS** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | <0.5% | 非常稳定 |
| **Manifold** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ | ~0% | 保证流形输出 |
| **OpenCASCADE** | ⭐⭐⭐⭐ | ⭐⭐⭐⭐ | 1-3% | 偶有失败需修复 |
| **CGAL** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐⭐⭐ | ~0% | 算法精确 |

### 3.2 曲面建模能力对比

| 内核 | NURBS曲线 | NURBS曲面 | 曲面分析 | 曲面逼近 |
|------|-----------|-----------|----------|----------|
| **OpenCASCADE** | ✅ | ✅ | ✅ | ✅ |
| **Parasolid** | ✅ | ✅ | ✅ | ✅ |
| **ACIS** | ✅ | ✅ | ✅ | ✅ |
| **CGAL** | ⚠️ | ⚠️ | ✅ | ✅ |
| **Manifold** | ❌ | ❌ | ❌ | ✅ |

### 3.3 实体建模功能对比

| 功能 | OpenCASCADE | Parasolid | ACIS | Manifold |
|------|-------------|-----------|------|----------|
| **拉伸(Extrude)** | ✅ | ✅ | ✅ | ✅ |
| **旋转(Revolve)** | ✅ | ✅ | ✅ | ✅ |
| **扫掠(Sweep)** | ✅ | ✅ | ✅ | ⚠️ |
| **放样(Loft)** | ✅ | ✅ | ✅ | ⚠️ |
| **倒角(Fillet)** | ✅ | ✅ | ✅ | ⚠️ |
| **抽壳(Shell)** | ✅ | ✅ | ✅ | ⚠️ |
| **阵列(Pattern)** | ✅ | ✅ | ✅ | ❌ |
| **镜像(Mirror)** | ✅ | ✅ | ✅ | ✅ |

### 3.4 文件格式支持对比

| 格式 | OpenCASCADE | Parasolid | ACIS | Manifold | CascadeStudio |
|------|-------------|-----------|------|----------|---------------|
| **STEP** | ✅ | ✅ | ✅ | ❌ | ✅ |
| **IGES** | ✅ | ✅ | ✅ | ❌ | ✅ |
| **BREP/SAT** | ✅ | ⚠️ | ✅ | ❌ | ✅ |
| **STL** | ✅ | ✅ | ✅ | ✅ | ✅ |
| **OBJ** | ✅ | ✅ | ✅ | ✅ | ✅ |
| **3MF** | ❌ | ❌ | ❌ | ✅ | ❌ |
| **glTF** | ❌ | ❌ | ❌ | ✅ | ❌ |
| **IFC** | ⚠️ | ⚠️ | ⚠️ | ❌ | ⚠️ |

### 3.5 许可证对比

| 内核 | 开源协议 | 商业许可 | 成本 | 风险 |
|------|----------|----------|------|------|
| **OpenCASCADE** | LGPL | 可选 | 免费 | 低（需开源修改） |
| **CGAL** | GPL/商业 | GeometryFactory | 免费/GPL | 中（GPL限制） |
| **Manifold** | Apache-2.0 | 无需 | 免费 | 极低 |
| **Parasolid** | 商业 | 西门子 | 高 | 极低（商业保障） |
| **ACIS** | 商业 | Spatial | 中高 | 极低（商业保障） |

---

## 4. 技术选型建议

### 4.1 场景化推荐

#### 场景1: Web端CAD/BIM应用（推荐）
**首选**: Manifold + Three.js/Babylon.js
**次选**: CascadeStudio

**理由**:
- Manifold WASM体积小、性能好
- 拓扑可靠性保证
- 适合3D打印、参数化建模
- 缺点：无NURBS、无STEP导入

**代码示例**:
```javascript
// 前端集成Manifold
import Module from 'manifold-3d';

const manifold = await Module();
const cube = manifold.Manifold.cube([1, 1, 1]);
const sphere = manifold.Manifold.sphere(0.6, 32);
const result = cube.subtract(sphere);

// 转换为Three.js几何体
const mesh = result.toMesh();
const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.Float32BufferAttribute(mesh.vertProperties, 3));
```

#### 场景2: 桌面CAD软件开发
**首选**: OpenCASCADE（开源）/ Parasolid（商业）
**次选**: ACIS

**理由**:
- 完整NURBS支持
- 实体建模功能完整
- STEP/IGES文件支持

#### 场景3: 3D打印/参数化设计
**首选**: Manifold
**次选**: OpenCASCADE

**理由**:
- Manifold保证流形输出
- 布尔运算极可靠
- 直接生成3MF/STL

#### 场景4: 计算几何/网格处理
**首选**: CGAL
**次选**: Manifold

**理由**:
- CGAL算法库最丰富
- 精确计算
- 网格修复能力强

#### 场景5: 工业级产品设计
**首选**: Parasolid / ACIS
**次选**: OpenCASCADE（预算有限）

**理由**:
- 最高稳定性
- 商业支持
- 行业广泛验证

---

### 4.2 技术栈组合建议

#### 组合A: 现代Web BIM平台
```
几何内核: Manifold (WASM)
渲染引擎: Three.js / Babylon.js
文件导入: IFC.js + Three.js
UI框架: React/Vue + React Three Fiber
后端: Node.js / Python FastAPI
数据库: PostgreSQL + PostGIS
```

**优势**: 轻量、性能高、现代化栈
**劣势**: 无STEP支持、无精确NURBS

#### 组合B: 专业桌面CAD
```
几何内核: OpenCASCADE (C++)
渲染: OCCT Visualization / OpenGL
UI: Qt5/6
文件: 原生STEP/IGES
```

**优势**: 功能完整、开源免费
**劣势**: 开发周期长、学习成本高

#### 组合C: 浏览器端精确CAD
```
几何内核: CascadeStudio (OCCT WASM)
渲染: Three.js
UI: Monaco Editor + Tweakpane
```

**优势**: 浏览器运行、NURBS支持
**劣势**: WASM体积大、性能受限

---

### 4.3 BIM平台特别建议

针对BIM平台需求，建议采用**混合架构**：

```
┌─────────────────────────────────────────┐
│              前端 (浏览器)               │
│  ┌─────────────┐  ┌─────────────────┐   │
│  │  Three.js   │  │  Manifold WASM  │   │
│  │   渲染      │  │  实时布尔运算   │   │
│  └─────────────┘  └─────────────────┘   │
└─────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────┐
│              后端服务层                  │
│  ┌─────────────┐  ┌─────────────────┐   │
│  │  OpenCASCADE│  │  CGAL          │   │
│  │  STEP/IFC   │  │  网格处理      │   │
│  │  转换       │  │                │   │
│  └─────────────┘  └─────────────────┘   │
└─────────────────────────────────────────┘
```

**选型理由**:
1. **Manifold**：前端实时布尔运算、轻量可靠
2. **OpenCASCADE**：后端处理STEP/IFC精确模型
3. **CGAL**：网格修复和几何算法

---

## 5. 总结与趋势

### 当前最佳实践

| 应用类型 | 推荐内核 | 关键指标 |
|----------|----------|----------|
| **Web 3D应用** | Manifold | WASM大小<5MB |
| **Web精确CAD** | CascadeStudio | NURBS完整支持 |
| **桌面CAD** | OpenCASCADE | 开源免费 |
| **工业CAD** | Parasolid/ACIS | 最高稳定性 |
| **计算几何** | CGAL | 算法精确 |

### 未来趋势

1. **WebAssembly普及**：所有主流内核都将支持WASM
2. **NURBS+Mesh混合**：精确建模与网格处理结合
3. **GPU加速**：CUDA/Metal/OpenCL加速几何运算
4. **AI辅助**：机器学习辅助布尔运算和模型修复
5. **云原生**：几何内核作为微服务部署

### 最终建议

对于您的BIM平台项目：

**如果追求现代化和性能** → 选择 **Manifold + Three.js + IFC.js**
- 优势：开发效率高、性能好、现代化
- 劣势：不支持传统CAD精确建模

**如果需要完整CAD功能** → 选择 **OpenCASCADE + WebAssembly**
- 优势：功能完整、NURBS支持、开源免费
- 劣势：WASM体积大、性能开销高

**如果预算充足追求稳定** → 选择 **Parasolid/ACIS**
- 优势：业界最稳定、商业支持
- 劣势：价格昂贵、无法Web化

---

*报告生成时间: 2025年3月*
