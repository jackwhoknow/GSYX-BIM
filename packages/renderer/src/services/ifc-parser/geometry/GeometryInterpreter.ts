/**
 * Geometry Interpreter
 *
 * Central dispatcher for parsing IFC geometry representations.
 * Routes to appropriate builders based on geometry type.
 */

import { StepParser } from '../step/StepParser';
import { StepFile, StepEntity, MeshData, Matrix4x4 } from '../types';
import { PlacementResolver } from './PlacementResolver';
import { ProfileParser } from './ProfileParser';
import { ExtrusionBuilder } from './builders/ExtrusionBuilder';
import { BooleanBuilder, GeometryBuilder } from './builders/BooleanBuilder';
import { BrepBuilder } from './builders/BrepBuilder';
import { SweepBuilder } from './builders/SweepBuilder';
import {
  createIdentityMatrix,
  multiplyMatrices
} from '../utils/MathUtils';

export interface GeometryResult {
  meshData: MeshData;
  transform?: Matrix4x4;
}

export class GeometryInterpreter implements GeometryBuilder {
  private stepFile: StepFile;
  private placementResolver: PlacementResolver;
  private extrusionBuilder: ExtrusionBuilder;
  private booleanBuilder: BooleanBuilder;
  private brepBuilder: BrepBuilder;
  private sweepBuilder: SweepBuilder;
  private _profileParser!: ProfileParser;

  // Manifold instance for boolean operations
  private _manifold: any = null;

  // Cache for mapped representations
  private mappedItemCache: Map<number, MeshData> = new Map();

  // Geometry building depth (to prevent infinite recursion)
  private buildDepth: number = 0;
  private maxBuildDepth: number = 50;

  constructor(stepFile: StepFile, convertToYUp: boolean = true) {
    this.stepFile = stepFile;
    this.placementResolver = new PlacementResolver(stepFile, convertToYUp);
    this.extrusionBuilder = new ExtrusionBuilder(stepFile, this.placementResolver);
    this.booleanBuilder = new BooleanBuilder(stepFile, this.placementResolver);
    this.brepBuilder = new BrepBuilder(stepFile, this.placementResolver);
    this.sweepBuilder = new SweepBuilder(stepFile, this.placementResolver);
    this._profileParser = new ProfileParser(stepFile);

    // Set up circular reference
    this.booleanBuilder.setGeometryBuilder(this);
  }

  /**
   * Set Manifold instance for boolean operations
   */
  setManifold(manifold: any): void {
    this._manifold = manifold;
    this.booleanBuilder.setManifold(manifold);
  }

  /**
   * Clear caches
   */
  clearCache(): void {
    this.mappedItemCache.clear();
    this.placementResolver.clearCache();
  }

  /**
   * Build geometry from an entity ID
   * Implements GeometryBuilder interface for BooleanBuilder
   */
  buildGeometry(expressID: number): MeshData | null {
    const result = this.interpretGeometry(expressID);
    return result?.meshData || null;
  }

  /**
   * Interpret geometry from a representation item
   */
  interpretGeometry(expressID: number, parentTransform?: Matrix4x4): GeometryResult | null {
    // Prevent infinite recursion
    if (this.buildDepth >= this.maxBuildDepth) {
      console.warn(`Max geometry build depth reached at entity ${expressID}`);
      return null;
    }

    this.buildDepth++;

    try {
      const entity = this.stepFile.entities.get(expressID);
      if (!entity) {
        return null;
      }

      let result: GeometryResult | null = null;

      switch (entity.type) {
        // Extrusion
        case 'IFCEXTRUDEDAREASOLID':
          result = this.handleExtrusion(entity);
          break;

        // Boolean operations
        case 'IFCBOOLEANRESULT':
        case 'IFCBOOLEANCLIPPINGRESULT':
          result = this.handleBoolean(entity);
          break;

        // Brep
        case 'IFCFACETEDBREP':
        case 'IFCFACETEDBREPWITHVOIDS':
        case 'IFCTRIANGULATEDFACESET':
        case 'IFCPOLYGONALFACESET':
        case 'IFCSHELLBASEDSURFACEMODEL':
        case 'IFCFACEBASEDSURFACEMODEL':
          result = this.handleBrep(entity);
          break;

        // Sweep
        case 'IFCSWEPTDISKSOLID':
        case 'IFCREVOLVEDAREASOLID':
        case 'IFCSURFACECURVESWEPTAREASOLID':
          result = this.handleSweep(entity);
          break;

        // Mapped item (instanced geometry)
        case 'IFCMAPPEDITEM':
          result = this.handleMappedItem(entity);
          break;

        // CSG primitives
        case 'IFCBLOCK':
          result = this.handleBlock(entity);
          break;

        case 'IFCRECTANGULARPYRAMID':
          result = this.handlePyramid(entity);
          break;

        case 'IFCRIGHRCIRCULARCONE':
        case 'IFCRIGHTCIRCULARCYLINDER':
          result = this.handleCylinder(entity);
          break;

        case 'IFCSPHERE':
          result = this.handleSphere(entity);
          break;

        default:
          console.warn(`Unsupported geometry type: ${entity.type}`);
          return null;
      }

      // Apply parent transform if provided
      if (result && parentTransform) {
        if (result.transform) {
          result.transform = multiplyMatrices(parentTransform, result.transform);
        } else {
          result.transform = parentTransform;
        }
      }

      return result;
    } finally {
      this.buildDepth--;
    }
  }

  /**
   * Get placement matrix for a product
   */
  getProductPlacement(placementID: number | undefined): Matrix4x4 {
    return this.placementResolver.getProductPlacement(placementID);
  }

  /**
   * Handle extrusion geometry
   */
  private handleExtrusion(entity: StepEntity): GeometryResult | null {
    const result = this.extrusionBuilder.build(entity.id);
    if (!result) return null;

    return {
      meshData: result.meshData,
      transform: result.localTransform
    };
  }

  /**
   * Handle boolean geometry
   */
  private handleBoolean(entity: StepEntity): GeometryResult | null {
    const result = this.booleanBuilder.build(entity.id);
    if (!result) return null;

    return { meshData: result.meshData };
  }

  /**
   * Handle Brep geometry
   */
  private handleBrep(entity: StepEntity): GeometryResult | null {
    const result = this.brepBuilder.build(entity.id);
    if (!result) return null;

    return { meshData: result.meshData };
  }

  /**
   * Handle sweep geometry
   */
  private handleSweep(entity: StepEntity): GeometryResult | null {
    const result = this.sweepBuilder.build(entity.id);
    if (!result) return null;

    return { meshData: result.meshData };
  }

  /**
   * Handle mapped item (instanced geometry)
   * (MappingSource, MappingTarget)
   */
  private handleMappedItem(entity: StepEntity): GeometryResult | null {
    const sourceID = StepParser.getRefId(entity.attributes[0]);
    const targetID = StepParser.getRefId(entity.attributes[1]);

    if (!sourceID) return null;

    const sourceEntity = this.stepFile.entities.get(sourceID);
    if (!sourceEntity || sourceEntity.type !== 'IFCREPRESENTATIONMAP') {
      return null;
    }

    // IfcRepresentationMap(MappingOrigin, MappedRepresentation)
    const originID = StepParser.getRefId(sourceEntity.attributes[0]);
    const representationID = StepParser.getRefId(sourceEntity.attributes[1]);

    if (!representationID) return null;

    // Check cache
    let meshData = this.mappedItemCache.get(representationID);

    if (!meshData) {
      // Parse the mapped representation
      const repEntity = this.stepFile.entities.get(representationID);
      if (!repEntity) return null;

      // Get items from representation
      const itemIDs = StepParser.getRefIdArray(repEntity.attributes[3]);

      if (itemIDs.length === 0) return null;

      // Build geometry from first item (or merge all)
      const firstMesh = this.buildGeometry(itemIDs[0]);
      if (!firstMesh) return null;

      meshData = firstMesh;

      if (itemIDs.length > 1) {
        // Merge additional items
        for (let i = 1; i < itemIDs.length; i++) {
          const additionalMesh = this.buildGeometry(itemIDs[i]);
          if (additionalMesh) {
            meshData = this.mergeMeshData(meshData, additionalMesh);
          }
        }
      }

      this.mappedItemCache.set(representationID, meshData);
    }

    if (!meshData) return null;

    // Get transformation
    let transform: Matrix4x4 = createIdentityMatrix();

    if (originID) {
      const originEntity = this.stepFile.entities.get(originID);
      if (originEntity && originEntity.type === 'IFCAXIS2PLACEMENT3D') {
        transform = this.placementResolver.parseAxis2Placement3D(originEntity);
      }
    }

    if (targetID) {
      const targetEntity = this.stepFile.entities.get(targetID);
      if (targetEntity) {
        const targetTransform = this.parseCartesianTransformOperator(targetEntity);
        if (targetTransform) {
          transform = multiplyMatrices(transform, targetTransform);
        }
      }
    }

    return { meshData, transform };
  }

  /**
   * Parse IfcCartesianTransformationOperator3D
   */
  private parseCartesianTransformOperator(entity: StepEntity): Matrix4x4 | null {
    if (entity.type !== 'IFCCARTESIANTRANSFORMATIONOPERATOR3D' &&
        entity.type !== 'IFCCARTESIANTRANSFORMATIONOPERATOR3DNONUNIFORM') {
      return null;
    }

    // Use PlacementResolver's implementation indirectly
    return this.placementResolver.resolvePlacement(entity.id);
  }

  /**
   * Handle IfcBlock CSG primitive
   */
  private handleBlock(entity: StepEntity): GeometryResult | null {
    // IfcBlock(Position, XLength, YLength, ZLength)
    const positionID = StepParser.getRefId(entity.attributes[0]);
    const xLength = StepParser.getNumber(entity.attributes[1]) ?? 1;
    const yLength = StepParser.getNumber(entity.attributes[2]) ?? 1;
    const zLength = StepParser.getNumber(entity.attributes[3]) ?? 1;

    const meshData = this.extrusionBuilder.buildBox(xLength, yLength, zLength);

    let transform: Matrix4x4 | undefined;
    if (positionID) {
      const posEntity = this.stepFile.entities.get(positionID);
      if (posEntity) {
        transform = this.placementResolver.parseAxis2Placement3D(posEntity);
      }
    }

    return { meshData, transform };
  }

  /**
   * Handle IfcRectangularPyramid CSG primitive
   */
  private handlePyramid(entity: StepEntity): GeometryResult | null {
    // IfcRectangularPyramid(Position, XLength, YLength, Height)
    const positionID = StepParser.getRefId(entity.attributes[0]);
    const xLength = StepParser.getNumber(entity.attributes[1]) ?? 1;
    const yLength = StepParser.getNumber(entity.attributes[2]) ?? 1;
    const height = StepParser.getNumber(entity.attributes[3]) ?? 1;

    const meshData = this.buildPyramidMesh(xLength, yLength, height);

    let transform: Matrix4x4 | undefined;
    if (positionID) {
      const posEntity = this.stepFile.entities.get(positionID);
      if (posEntity) {
        transform = this.placementResolver.parseAxis2Placement3D(posEntity);
      }
    }

    return { meshData, transform };
  }

  /**
   * Build a pyramid mesh
   */
  private buildPyramidMesh(xLength: number, yLength: number, height: number): MeshData {
    const hx = xLength / 2;
    const hy = yLength / 2;

    const positions = new Float32Array([
      // Base (4 vertices)
      -hx, -hy, 0,
      hx, -hy, 0,
      hx, hy, 0,
      -hx, hy, 0,
      // Apex
      0, 0, height
    ]);

    const indices = new Uint32Array([
      // Base
      0, 2, 1,
      0, 3, 2,
      // Sides
      0, 1, 4,
      1, 2, 4,
      2, 3, 4,
      3, 0, 4
    ]);

    // Simple normals
    const normals = new Float32Array([
      0, 0, -1,
      0, 0, -1,
      0, 0, -1,
      0, 0, -1,
      0, 0, 1
    ]);

    return { positions, indices, normals };
  }

  /**
   * Handle cylinder/cone CSG primitive
   */
  private handleCylinder(entity: StepEntity): GeometryResult | null {
    // IfcRightCircularCylinder(Position, Height, Radius)
    const positionID = StepParser.getRefId(entity.attributes[0]);
    const height = StepParser.getNumber(entity.attributes[1]) ?? 1;
    const radius = StepParser.getNumber(entity.attributes[2]) ?? 0.5;

    const meshData = this.buildCylinderMesh(radius, height);

    let transform: Matrix4x4 | undefined;
    if (positionID) {
      const posEntity = this.stepFile.entities.get(positionID);
      if (posEntity) {
        transform = this.placementResolver.parseAxis2Placement3D(posEntity);
      }
    }

    return { meshData, transform };
  }

  /**
   * Build a cylinder mesh
   */
  private buildCylinderMesh(radius: number, height: number, segments: number = 32): MeshData {
    const positions: number[] = [];
    const indices: number[] = [];
    const normals: number[] = [];

    // Generate circle points
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;

      // Bottom
      positions.push(x, y, 0);
      normals.push(x / radius, y / radius, 0);

      // Top
      positions.push(x, y, height);
      normals.push(x / radius, y / radius, 0);
    }

    // Side faces
    for (let i = 0; i < segments; i++) {
      const i2 = (i + 1) % segments;

      const b0 = i * 2;
      const b1 = i2 * 2;
      const t0 = i * 2 + 1;
      const t1 = i2 * 2 + 1;

      indices.push(b0, b1, t1);
      indices.push(b0, t1, t0);
    }

    // Bottom cap
    const bottomCenter = positions.length / 3;
    positions.push(0, 0, 0);
    normals.push(0, 0, -1);

    for (let i = 0; i < segments; i++) {
      const i2 = (i + 1) % segments;
      indices.push(bottomCenter, i2 * 2, i * 2);
    }

    // Top cap
    const topCenter = positions.length / 3;
    positions.push(0, 0, height);
    normals.push(0, 0, 1);

    for (let i = 0; i < segments; i++) {
      const i2 = (i + 1) % segments;
      indices.push(topCenter, i * 2 + 1, i2 * 2 + 1);
    }

    return {
      positions: new Float32Array(positions),
      indices: new Uint32Array(indices),
      normals: new Float32Array(normals)
    };
  }

  /**
   * Handle sphere CSG primitive
   */
  private handleSphere(entity: StepEntity): GeometryResult | null {
    // IfcSphere(Position, Radius)
    const positionID = StepParser.getRefId(entity.attributes[0]);
    const radius = StepParser.getNumber(entity.attributes[1]) ?? 0.5;

    const meshData = this.buildSphereMesh(radius);

    let transform: Matrix4x4 | undefined;
    if (positionID) {
      const posEntity = this.stepFile.entities.get(positionID);
      if (posEntity) {
        transform = this.placementResolver.parseAxis2Placement3D(posEntity);
      }
    }

    return { meshData, transform };
  }

  /**
   * Build a sphere mesh
   */
  private buildSphereMesh(radius: number, segments: number = 16): MeshData {
    const positions: number[] = [];
    const indices: number[] = [];
    const normals: number[] = [];

    const rings = segments;
    const slices = segments * 2;

    // Generate vertices
    for (let ring = 0; ring <= rings; ring++) {
      const phi = (ring / rings) * Math.PI;
      const sinPhi = Math.sin(phi);
      const cosPhi = Math.cos(phi);

      for (let slice = 0; slice <= slices; slice++) {
        const theta = (slice / slices) * Math.PI * 2;
        const sinTheta = Math.sin(theta);
        const cosTheta = Math.cos(theta);

        const x = sinPhi * cosTheta;
        const y = sinPhi * sinTheta;
        const z = cosPhi;

        positions.push(x * radius, y * radius, z * radius);
        normals.push(x, y, z);
      }
    }

    // Generate indices
    for (let ring = 0; ring < rings; ring++) {
      for (let slice = 0; slice < slices; slice++) {
        const first = ring * (slices + 1) + slice;
        const second = first + slices + 1;

        indices.push(first, second, first + 1);
        indices.push(second, second + 1, first + 1);
      }
    }

    return {
      positions: new Float32Array(positions),
      indices: new Uint32Array(indices),
      normals: new Float32Array(normals)
    };
  }

  /**
   * Merge two MeshData objects
   */
  private mergeMeshData(a: MeshData, b: MeshData): MeshData {
    const positionsA = a.positions;
    const positionsB = b.positions;
    const indicesA = a.indices;
    const indicesB = b.indices;

    const numVerticesA = positionsA.length / 3;

    // Merge positions
    const positions = new Float32Array(positionsA.length + positionsB.length);
    positions.set(positionsA);
    positions.set(positionsB, positionsA.length);

    // Merge indices (offset B indices)
    const indices = new Uint32Array(indicesA.length + indicesB.length);
    indices.set(indicesA);
    for (let i = 0; i < indicesB.length; i++) {
      indices[indicesA.length + i] = indicesB[i] + numVerticesA;
    }

    // Merge normals
    let normals: Float32Array | undefined;
    if (a.normals && b.normals) {
      normals = new Float32Array(a.normals.length + b.normals.length);
      normals.set(a.normals);
      normals.set(b.normals, a.normals.length);
    }

    return { positions, indices, normals };
  }
}
