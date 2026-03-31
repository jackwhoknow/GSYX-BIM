/**
 * Boolean Builder
 *
 * Builds geometry from IfcBooleanResult and IfcBooleanClippingResult entities.
 * Uses Manifold library for robust boolean operations.
 */

import { StepParser } from '../../step/StepParser';
import { StepFile, StepEntity, MeshData, Point3D } from '../../types';
import { PlacementResolver } from '../PlacementResolver';

// Forward declare GeometryInterpreter to avoid circular dependency
export interface GeometryBuilder {
  buildGeometry(expressID: number): MeshData | null;
}

export interface BooleanResult {
  meshData: MeshData;
}

export class BooleanBuilder {
  private stepFile: StepFile;
  private placementResolver: PlacementResolver;
  private geometryBuilder: GeometryBuilder | null = null;
  private manifold: any = null;

  constructor(stepFile: StepFile, placementResolver: PlacementResolver) {
    this.stepFile = stepFile;
    this.placementResolver = placementResolver;
  }

  /**
   * Set the geometry builder (to resolve operands)
   */
  setGeometryBuilder(builder: GeometryBuilder): void {
    this.geometryBuilder = builder;
  }

  /**
   * Set the Manifold instance for boolean operations
   */
  setManifold(manifold: any): void {
    this.manifold = manifold;
  }

  /**
   * Build mesh from IfcBooleanResult
   * (Operator, FirstOperand, SecondOperand)
   */
  build(expressID: number): BooleanResult | null {
    const entity = this.stepFile.entities.get(expressID);
    if (!entity) return null;

    if (entity.type === 'IFCBOOLEANCLIPPINGRESULT') {
      return this.buildClippingResult(entity);
    } else if (entity.type === 'IFCBOOLEANRESULT') {
      return this.buildBooleanResult(entity);
    }

    return null;
  }

  /**
   * Build IfcBooleanResult
   */
  private buildBooleanResult(entity: StepEntity): BooleanResult | null {
    const operatorEnum = StepParser.getEnumValue(entity.attributes[0]);
    const firstOpID = StepParser.getRefId(entity.attributes[1]);
    const secondOpID = StepParser.getRefId(entity.attributes[2]);

    if (!firstOpID || !secondOpID) {
      console.warn('Boolean result missing operands');
      return null;
    }

    // Get operand meshes
    const firstMesh = this.resolveOperand(firstOpID);
    const secondMesh = this.resolveOperand(secondOpID);

    if (!firstMesh) {
      console.warn('Boolean first operand could not be resolved');
      return null;
    }

    if (!secondMesh) {
      // Return first operand if second fails
      return { meshData: firstMesh };
    }

    // Perform boolean operation
    const result = this.performBoolean(firstMesh, secondMesh, operatorEnum || 'DIFFERENCE');

    return result ? { meshData: result } : null;
  }

  /**
   * Build IfcBooleanClippingResult (always DIFFERENCE)
   */
  private buildClippingResult(entity: StepEntity): BooleanResult | null {
    // IfcBooleanClippingResult has same structure as IfcBooleanResult
    // but Operator is always DIFFERENCE
    const firstOpID = StepParser.getRefId(entity.attributes[1]);
    const secondOpID = StepParser.getRefId(entity.attributes[2]);

    if (!firstOpID || !secondOpID) {
      console.warn('Clipping result missing operands');
      return null;
    }

    const firstMesh = this.resolveOperand(firstOpID);
    const secondMesh = this.resolveOperand(secondOpID);

    if (!firstMesh) {
      return null;
    }

    if (!secondMesh) {
      return { meshData: firstMesh };
    }

    const result = this.performBoolean(firstMesh, secondMesh, 'DIFFERENCE');

    return result ? { meshData: result } : null;
  }

  /**
   * Resolve a boolean operand (recursively if needed)
   */
  private resolveOperand(expressID: number): MeshData | null {
    const entity = this.stepFile.entities.get(expressID);
    if (!entity) return null;

    // Check if it's another boolean operation
    if (entity.type === 'IFCBOOLEANRESULT' || entity.type === 'IFCBOOLEANCLIPPINGRESULT') {
      const result = this.build(expressID);
      return result?.meshData || null;
    }

    // Check if it's a half space
    if (entity.type === 'IFCHALFSPACESOLID' || entity.type === 'IFCPOLYGONALBOUNDEDHALFSPACE') {
      return this.buildHalfSpace(entity);
    }

    // Otherwise, use the geometry builder
    if (this.geometryBuilder) {
      return this.geometryBuilder.buildGeometry(expressID);
    }

    return null;
  }

  /**
   * Perform boolean operation using Manifold
   */
  private performBoolean(
    meshA: MeshData,
    meshB: MeshData,
    operator: string
  ): MeshData | null {
    // If Manifold is not available, return first mesh as fallback
    if (!this.manifold) {
      console.warn('Manifold not available, skipping boolean operation');
      return meshA;
    }

    try {
      // Convert to Manifold meshes
      const manifoldA = this.meshDataToManifold(meshA);
      const manifoldB = this.meshDataToManifold(meshB);

      if (!manifoldA || !manifoldB) {
        return meshA;
      }

      let result: any;

      switch (operator.toUpperCase()) {
        case 'UNION':
          result = manifoldA.add(manifoldB);
          break;
        case 'INTERSECTION':
          result = manifoldA.intersect(manifoldB);
          break;
        case 'DIFFERENCE':
        default:
          result = manifoldA.subtract(manifoldB);
          break;
      }

      if (!result) {
        return meshA;
      }

      return this.manifoldToMeshData(result);
    } catch (error) {
      console.warn('Boolean operation failed:', error);
      return meshA;
    }
  }

  /**
   * Convert MeshData to Manifold mesh
   */
  private meshDataToManifold(meshData: MeshData): any | null {
    if (!this.manifold) return null;

    try {
      const { Manifold, Mesh } = this.manifold;

      // Create vertex array for Manifold (x, y, z for each vertex)
      const _numVertices = meshData.positions.length / 3;
      const vertProperties = new Float32Array(meshData.positions);

      // Create triangle indices
      const triVerts = new Uint32Array(meshData.indices);

      const mesh = new Mesh({
        numProp: 3,
        vertProperties,
        triVerts
      });

      return new Manifold(mesh);
    } catch (error) {
      console.warn('Failed to create Manifold mesh:', error);
      return null;
    }
  }

  /**
   * Convert Manifold mesh back to MeshData
   */
  private manifoldToMeshData(manifold: any): MeshData | null {
    try {
      const mesh = manifold.getMesh();

      const positions = new Float32Array(mesh.vertProperties);
      const indices = new Uint32Array(mesh.triVerts);

      // Compute normals
      const normals = this.computeNormals(positions, indices);

      return { positions, indices, normals };
    } catch (error) {
      console.warn('Failed to extract Manifold mesh:', error);
      return null;
    }
  }

  /**
   * Build half space solid for clipping
   */
  private buildHalfSpace(entity: StepEntity): MeshData | null {
    if (entity.type === 'IFCPOLYGONALBOUNDEDHALFSPACE') {
      return this.buildPolygonalBoundedHalfSpace(entity);
    } else if (entity.type === 'IFCHALFSPACESOLID') {
      return this.buildHalfSpaceSolid(entity);
    }
    return null;
  }

  /**
   * Build IfcHalfSpaceSolid
   * Creates a large box representing the half space
   */
  private buildHalfSpaceSolid(entity: StepEntity): MeshData | null {
    // IfcHalfSpaceSolid(BaseSurface, AgreementFlag)
    const baseSurfaceID = StepParser.getRefId(entity.attributes[0]);
    const agreementFlag = entity.attributes[1] !== false;

    if (!baseSurfaceID) return null;

    const surfaceEntity = this.stepFile.entities.get(baseSurfaceID);
    if (!surfaceEntity || surfaceEntity.type !== 'IFCPLANE') return null;

    // IfcPlane(Position)
    const positionID = StepParser.getRefId(surfaceEntity.attributes[0]);
    const placement = positionID
      ? this.placementResolver.extractAxis2Placement3D(this.stepFile.entities.get(positionID)!)
      : { location: { x: 0, y: 0, z: 0 } };

    // Create a large box (10000 units in each dimension)
    const size = 10000;
    const depth = size;

    const points = [
      { x: -size, y: -size, z: 0 },
      { x: size, y: -size, z: 0 },
      { x: size, y: size, z: 0 },
      { x: -size, y: size, z: 0 }
    ];

    // Extrude in Z direction (negative if agreementFlag is true)
    const extrudeDir = agreementFlag ? -depth : depth;

    return this.createExtrudedBox(points, extrudeDir, placement.location);
  }

  /**
   * Build IfcPolygonalBoundedHalfSpace
   */
  private buildPolygonalBoundedHalfSpace(entity: StepEntity): MeshData | null {
    // IfcPolygonalBoundedHalfSpace(BaseSurface, AgreementFlag, Position, PolygonalBoundary)
    const _baseSurfaceID = StepParser.getRefId(entity.attributes[0]);
    const agreementFlag = entity.attributes[1] !== false;
    const positionID = StepParser.getRefId(entity.attributes[2]);
    const boundaryID = StepParser.getRefId(entity.attributes[3]);

    if (!boundaryID) return null;

    // Parse boundary polygon
    const boundaryEntity = this.stepFile.entities.get(boundaryID);
    if (!boundaryEntity) return null;

    const points = this.parseBoundaryPolyline(boundaryEntity);
    if (points.length < 3) return null;

    // Get position
    const placement = positionID
      ? this.placementResolver.extractAxis2Placement3D(this.stepFile.entities.get(positionID)!)
      : { location: { x: 0, y: 0, z: 0 } };

    // Create extruded polygon
    const depth = 10000;
    const extrudeDir = agreementFlag ? -depth : depth;

    return this.createExtrudedPolygon(points, extrudeDir, placement.location);
  }

  /**
   * Parse boundary polyline
   */
  private parseBoundaryPolyline(entity: StepEntity): { x: number; y: number }[] {
    if (entity.type === 'IFCPOLYLINE') {
      const pointIDs = StepParser.getRefIdArray(entity.attributes[0]);
      return pointIDs.map(id => {
        const pt = this.stepFile.entities.get(id);
        if (!pt || pt.type !== 'IFCCARTESIANPOINT') return { x: 0, y: 0 };
        const coords = StepParser.getNumberArray(pt.attributes[0]);
        return { x: coords[0] ?? 0, y: coords[1] ?? 0 };
      });
    }
    return [];
  }

  /**
   * Create extruded box mesh
   */
  private createExtrudedBox(
    corners: { x: number; y: number; z: number }[],
    depth: number,
    offset: Point3D
  ): MeshData {
    const positions: number[] = [];
    const indices: number[] = [];
    const normals: number[] = [];

    // Bottom face
    for (const c of corners) {
      positions.push(c.x + offset.x, c.y + offset.y, c.z + offset.z);
      normals.push(0, 0, -1);
    }

    // Top face
    for (const c of corners) {
      positions.push(c.x + offset.x, c.y + offset.y, c.z + offset.z + depth);
      normals.push(0, 0, 1);
    }

    // Bottom face triangles
    indices.push(0, 2, 1);
    indices.push(0, 3, 2);

    // Top face triangles
    indices.push(4, 5, 6);
    indices.push(4, 6, 7);

    // Side faces (4 sides)
    for (let i = 0; i < 4; i++) {
      const i2 = (i + 1) % 4;
      const baseIdx = positions.length / 3;

      // Add side quad vertices
      const c0 = corners[i];
      const c1 = corners[i2];

      positions.push(c0.x + offset.x, c0.y + offset.y, c0.z + offset.z);
      positions.push(c1.x + offset.x, c1.y + offset.y, c1.z + offset.z);
      positions.push(c1.x + offset.x, c1.y + offset.y, c1.z + offset.z + depth);
      positions.push(c0.x + offset.x, c0.y + offset.y, c0.z + offset.z + depth);

      // Compute normal
      const dx = c1.x - c0.x;
      const dy = c1.y - c0.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      const nx = -dy / len;
      const ny = dx / len;

      for (let j = 0; j < 4; j++) {
        normals.push(nx, ny, 0);
      }

      indices.push(baseIdx, baseIdx + 1, baseIdx + 2);
      indices.push(baseIdx, baseIdx + 2, baseIdx + 3);
    }

    return {
      positions: new Float32Array(positions),
      indices: new Uint32Array(indices),
      normals: new Float32Array(normals)
    };
  }

  /**
   * Create extruded polygon mesh
   */
  private createExtrudedPolygon(
    points: { x: number; y: number }[],
    depth: number,
    offset: Point3D
  ): MeshData {
    const corners = points.map(p => ({ x: p.x, y: p.y, z: 0 }));
    return this.createExtrudedBox(corners, depth, offset);
  }

  /**
   * Compute vertex normals from positions and indices
   */
  private computeNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
    const numVertices = positions.length / 3;
    const normals = new Float32Array(numVertices * 3);

    // Accumulate face normals
    for (let i = 0; i < indices.length; i += 3) {
      const i0 = indices[i];
      const i1 = indices[i + 1];
      const i2 = indices[i + 2];

      const v0x = positions[i0 * 3];
      const v0y = positions[i0 * 3 + 1];
      const v0z = positions[i0 * 3 + 2];

      const v1x = positions[i1 * 3];
      const v1y = positions[i1 * 3 + 1];
      const v1z = positions[i1 * 3 + 2];

      const v2x = positions[i2 * 3];
      const v2y = positions[i2 * 3 + 1];
      const v2z = positions[i2 * 3 + 2];

      const e1x = v1x - v0x;
      const e1y = v1y - v0y;
      const e1z = v1z - v0z;

      const e2x = v2x - v0x;
      const e2y = v2y - v0y;
      const e2z = v2z - v0z;

      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;

      normals[i0 * 3] += nx;
      normals[i0 * 3 + 1] += ny;
      normals[i0 * 3 + 2] += nz;

      normals[i1 * 3] += nx;
      normals[i1 * 3 + 1] += ny;
      normals[i1 * 3 + 2] += nz;

      normals[i2 * 3] += nx;
      normals[i2 * 3 + 1] += ny;
      normals[i2 * 3 + 2] += nz;
    }

    // Normalize
    for (let i = 0; i < numVertices; i++) {
      const x = normals[i * 3];
      const y = normals[i * 3 + 1];
      const z = normals[i * 3 + 2];
      const len = Math.sqrt(x * x + y * y + z * z);
      if (len > 0) {
        normals[i * 3] /= len;
        normals[i * 3 + 1] /= len;
        normals[i * 3 + 2] /= len;
      }
    }

    return normals;
  }
}
