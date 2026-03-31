/**
 * Brep Builder
 *
 * Builds geometry from boundary representation (Brep) entities:
 * - IfcFacetedBrep
 * - IfcTriangulatedFaceSet (IFC4)
 * - IfcPolygonalFaceSet (IFC4)
 */

import { StepParser } from '../../step/StepParser';
import { StepFile, StepEntity, Point3D, MeshData } from '../../types';
import { PlacementResolver } from '../PlacementResolver';
import { triangulatePolygon, computeFaceNormal } from '../../utils/MathUtils';

export interface BrepResult {
  meshData: MeshData;
}

export class BrepBuilder {
  private stepFile: StepFile;
  private placementResolver: PlacementResolver;

  constructor(stepFile: StepFile, placementResolver: PlacementResolver) {
    this.stepFile = stepFile;
    this.placementResolver = placementResolver;
  }

  /**
   * Build mesh from Brep entity
   */
  build(expressID: number): BrepResult | null {
    const entity = this.stepFile.entities.get(expressID);
    if (!entity) return null;

    switch (entity.type) {
      case 'IFCFACETEDBREP':
        return this.buildFacetedBrep(entity);

      case 'IFCFACETEDBREPWITHVOIDS':
        return this.buildFacetedBrepWithVoids(entity);

      case 'IFCTRIANGULATEDFACESET':
        return this.buildTriangulatedFaceSet(entity);

      case 'IFCPOLYGONALFACESET':
        return this.buildPolygonalFaceSet(entity);

      case 'IFCSHELLBASEDSURFACEMODEL':
        return this.buildShellBasedSurfaceModel(entity);

      case 'IFCFACEBASEDSURFACEMODEL':
        return this.buildFaceBasedSurfaceModel(entity);

      default:
        console.warn(`Unsupported Brep type: ${entity.type}`);
        return null;
    }
  }

  /**
   * Build IfcFacetedBrep
   * (Outer)
   */
  private buildFacetedBrep(entity: StepEntity): BrepResult | null {
    const outerID = StepParser.getRefId(entity.attributes[0]);
    if (!outerID) return null;

    const shellEntity = this.stepFile.entities.get(outerID);
    if (!shellEntity || shellEntity.type !== 'IFCCLOSEDSHELL') return null;

    const meshData = this.buildClosedShell(shellEntity);
    return meshData ? { meshData } : null;
  }

  /**
   * Build IfcFacetedBrepWithVoids
   */
  private buildFacetedBrepWithVoids(entity: StepEntity): BrepResult | null {
    // Same as FacetedBrep but with additional void shells
    // For simplicity, just build the outer shell
    return this.buildFacetedBrep(entity);
  }

  /**
   * Build IfcClosedShell
   * (CfsFaces)
   */
  private buildClosedShell(entity: StepEntity): MeshData | null {
    const faceIDs = StepParser.getRefIdArray(entity.attributes[0]);
    if (faceIDs.length === 0) return null;

    const positions: number[] = [];
    const indices: number[] = [];
    const normals: number[] = [];

    for (const faceID of faceIDs) {
      const faceEntity = this.stepFile.entities.get(faceID);
      if (!faceEntity || faceEntity.type !== 'IFCFACE') continue;

      this.buildFace(faceEntity, positions, indices, normals);
    }

    if (positions.length === 0) return null;

    return {
      positions: new Float32Array(positions),
      indices: new Uint32Array(indices),
      normals: new Float32Array(normals)
    };
  }

  /**
   * Build IfcFace
   * (Bounds)
   */
  private buildFace(
    entity: StepEntity,
    positions: number[],
    indices: number[],
    normals: number[]
  ): void {
    const boundIDs = StepParser.getRefIdArray(entity.attributes[0]);
    if (boundIDs.length === 0) return;

    let outerLoop: Point3D[] | null = null;
    const innerLoops: Point3D[][] = [];

    for (const boundID of boundIDs) {
      const boundEntity = this.stepFile.entities.get(boundID);
      if (!boundEntity) continue;

      // IfcFaceBound or IfcFaceOuterBound
      // (Bound, Orientation)
      const loopID = StepParser.getRefId(boundEntity.attributes[0]);
      const orientation = boundEntity.attributes[1] !== false;

      if (!loopID) continue;

      const loop = this.parseLoop(loopID);
      if (loop.length < 3) continue;

      // Reverse if orientation is false
      const finalLoop = orientation ? loop : [...loop].reverse();

      if (boundEntity.type === 'IFCFACEOUTERBOUND' || outerLoop === null) {
        outerLoop = finalLoop;
      } else {
        innerLoops.push(finalLoop);
      }
    }

    if (!outerLoop || outerLoop.length < 3) return;

    // Triangulate the face
    this.triangulateFace(outerLoop, innerLoops, positions, indices, normals);
  }

  /**
   * Parse IfcPolyLoop or IfcEdgeLoop
   */
  private parseLoop(expressID: number): Point3D[] {
    const entity = this.stepFile.entities.get(expressID);
    if (!entity) return [];

    if (entity.type === 'IFCPOLYLOOP') {
      // (Polygon)
      const pointIDs = StepParser.getRefIdArray(entity.attributes[0]);
      return pointIDs.map(id => this.placementResolver.parseCartesianPoint(id));
    }

    if (entity.type === 'IFCEDGELOOP') {
      // (EdgeList) - more complex, extract start points
      const edgeIDs = StepParser.getRefIdArray(entity.attributes[0]);
      const points: Point3D[] = [];

      for (const edgeID of edgeIDs) {
        const edgeEntity = this.stepFile.entities.get(edgeID);
        if (!edgeEntity || edgeEntity.type !== 'IFCORIENTEDEDGE') continue;

        // IfcOrientedEdge(EdgeElement, Orientation)
        const edgeElementID = StepParser.getRefId(edgeEntity.attributes[2]);
        if (!edgeElementID) continue;

        const edgeElement = this.stepFile.entities.get(edgeElementID);
        if (!edgeElement) continue;

        // IfcEdgeCurve(EdgeStart, EdgeEnd, EdgeGeometry, SameSense)
        const startVertexID = StepParser.getRefId(edgeElement.attributes[0]);
        if (startVertexID) {
          const vertexEntity = this.stepFile.entities.get(startVertexID);
          if (vertexEntity && vertexEntity.type === 'IFCVERTEXPOINT') {
            const ptID = StepParser.getRefId(vertexEntity.attributes[0]);
            if (ptID) {
              points.push(this.placementResolver.parseCartesianPoint(ptID));
            }
          }
        }
      }

      return points;
    }

    return [];
  }

  /**
   * Triangulate a face with optional holes
   */
  private triangulateFace(
    outer: Point3D[],
    holes: Point3D[][],
    positions: number[],
    indices: number[],
    normals: number[]
  ): void {
    // Compute face normal from first 3 vertices
    const normal = computeFaceNormal(outer[0], outer[1], outer[2]);

    // Find the dominant axis to project to 2D
    const absX = Math.abs(normal.x);
    const absY = Math.abs(normal.y);
    const absZ = Math.abs(normal.z);

    let projectTo2D: (p: Point3D) => { x: number; y: number };

    if (absZ >= absX && absZ >= absY) {
      projectTo2D = p => ({ x: p.x, y: p.y });
    } else if (absY >= absX && absY >= absZ) {
      projectTo2D = p => ({ x: p.x, y: p.z });
    } else {
      projectTo2D = p => ({ x: p.y, y: p.z });
    }

    // Project outer loop to 2D
    const outer2D = outer.map(projectTo2D);

    // Triangulate (simple case without holes)
    const triIndices = triangulatePolygon(outer2D);

    // Add vertices and triangles
    const baseIndex = positions.length / 3;

    for (const p of outer) {
      positions.push(p.x, p.y, p.z);
      normals.push(normal.x, normal.y, normal.z);
    }

    for (let i = 0; i < triIndices.length; i += 3) {
      indices.push(
        baseIndex + triIndices[i],
        baseIndex + triIndices[i + 1],
        baseIndex + triIndices[i + 2]
      );
    }
  }

  /**
   * Build IfcTriangulatedFaceSet (IFC4)
   * (Coordinates, Normals, Closed, CoordIndex, NormalIndex)
   */
  private buildTriangulatedFaceSet(entity: StepEntity): BrepResult | null {
    // Get coordinates
    const coordsID = StepParser.getRefId(entity.attributes[0]);
    if (!coordsID) return null;

    const coordsEntity = this.stepFile.entities.get(coordsID);
    if (!coordsEntity || coordsEntity.type !== 'IFCCARTESIANPOINTLIST3D') return null;

    // IfcCartesianPointList3D(CoordList)
    const coordList = StepParser.getArray(coordsEntity.attributes[0]);
    const positions: number[] = [];

    for (const coords of coordList) {
      const arr = StepParser.getNumberArray(coords);
      positions.push(arr[0] ?? 0, arr[1] ?? 0, arr[2] ?? 0);
    }

    // Get triangle indices (CoordIndex)
    // In IFC4, this can be attribute 3 or 4 depending on version
    let coordIndex = entity.attributes[3];
    if (!Array.isArray(coordIndex) || coordIndex.length === 0) {
      coordIndex = entity.attributes[4];
    }

    if (!Array.isArray(coordIndex) || coordIndex.length === 0) {
      return null;
    }

    const indices: number[] = [];

    for (const tri of coordIndex) {
      const arr = StepParser.getNumberArray(tri);
      if (arr.length >= 3) {
        // IFC indices are 1-based
        indices.push(arr[0] - 1, arr[1] - 1, arr[2] - 1);
      }
    }

    // Compute normals if not provided
    const normalsArr = this.computeVertexNormals(
      new Float32Array(positions),
      new Uint32Array(indices)
    );

    return {
      meshData: {
        positions: new Float32Array(positions),
        indices: new Uint32Array(indices),
        normals: normalsArr
      }
    };
  }

  /**
   * Build IfcPolygonalFaceSet (IFC4)
   * (Coordinates, Closed, Faces, PnIndex)
   */
  private buildPolygonalFaceSet(entity: StepEntity): BrepResult | null {
    // Get coordinates
    const coordsID = StepParser.getRefId(entity.attributes[0]);
    if (!coordsID) return null;

    const coordsEntity = this.stepFile.entities.get(coordsID);
    if (!coordsEntity || coordsEntity.type !== 'IFCCARTESIANPOINTLIST3D') return null;

    const coordList = StepParser.getArray(coordsEntity.attributes[0]);
    const vertexPositions: Point3D[] = [];

    for (const coords of coordList) {
      const arr = StepParser.getNumberArray(coords);
      vertexPositions.push({ x: arr[0] ?? 0, y: arr[1] ?? 0, z: arr[2] ?? 0 });
    }

    // Get faces
    const faceRefs = StepParser.getRefIdArray(entity.attributes[2]);
    if (faceRefs.length === 0) return null;

    const positions: number[] = [];
    const indices: number[] = [];
    const normals: number[] = [];

    for (const faceID of faceRefs) {
      const faceEntity = this.stepFile.entities.get(faceID);
      if (!faceEntity || faceEntity.type !== 'IFCINDEXEDPOLYGONALFACE') continue;

      // IfcIndexedPolygonalFace(CoordIndex)
      const coordIndices = StepParser.getNumberArray(faceEntity.attributes[0]);
      if (coordIndices.length < 3) continue;

      // Get face vertices (1-based indexing)
      const faceVertices = coordIndices.map(i => vertexPositions[i - 1]);

      // Project to 2D and triangulate
      const normal = computeFaceNormal(faceVertices[0], faceVertices[1], faceVertices[2]);

      const absX = Math.abs(normal.x);
      const absY = Math.abs(normal.y);
      const absZ = Math.abs(normal.z);

      let projectTo2D: (p: Point3D) => { x: number; y: number };

      if (absZ >= absX && absZ >= absY) {
        projectTo2D = p => ({ x: p.x, y: p.y });
      } else if (absY >= absX && absY >= absZ) {
        projectTo2D = p => ({ x: p.x, y: p.z });
      } else {
        projectTo2D = p => ({ x: p.y, y: p.z });
      }

      const face2D = faceVertices.map(projectTo2D);
      const triIndices = triangulatePolygon(face2D);

      const baseIndex = positions.length / 3;

      for (const v of faceVertices) {
        positions.push(v.x, v.y, v.z);
        normals.push(normal.x, normal.y, normal.z);
      }

      for (let i = 0; i < triIndices.length; i += 3) {
        indices.push(
          baseIndex + triIndices[i],
          baseIndex + triIndices[i + 1],
          baseIndex + triIndices[i + 2]
        );
      }
    }

    if (positions.length === 0) return null;

    return {
      meshData: {
        positions: new Float32Array(positions),
        indices: new Uint32Array(indices),
        normals: new Float32Array(normals)
      }
    };
  }

  /**
   * Build IfcShellBasedSurfaceModel
   */
  private buildShellBasedSurfaceModel(entity: StepEntity): BrepResult | null {
    // (SbsmBoundary) - set of shells
    const shellRefs = StepParser.getRefIdArray(entity.attributes[0]);
    if (shellRefs.length === 0) return null;

    const allPositions: number[] = [];
    const allIndices: number[] = [];
    const allNormals: number[] = [];

    for (const shellID of shellRefs) {
      const shellEntity = this.stepFile.entities.get(shellID);
      if (!shellEntity) continue;

      const meshData = this.buildClosedShell(shellEntity);
      if (meshData) {
        const indexOffset = allPositions.length / 3;

        for (let i = 0; i < meshData.positions.length; i++) {
          allPositions.push(meshData.positions[i]);
        }

        for (let i = 0; i < meshData.indices.length; i++) {
          allIndices.push(meshData.indices[i] + indexOffset);
        }

        if (meshData.normals) {
          for (let i = 0; i < meshData.normals.length; i++) {
            allNormals.push(meshData.normals[i]);
          }
        }
      }
    }

    if (allPositions.length === 0) return null;

    return {
      meshData: {
        positions: new Float32Array(allPositions),
        indices: new Uint32Array(allIndices),
        normals: new Float32Array(allNormals)
      }
    };
  }

  /**
   * Build IfcFaceBasedSurfaceModel
   */
  private buildFaceBasedSurfaceModel(entity: StepEntity): BrepResult | null {
    // (FbsmFaces) - set of connected face sets
    const faceSetRefs = StepParser.getRefIdArray(entity.attributes[0]);
    if (faceSetRefs.length === 0) return null;

    const positions: number[] = [];
    const indices: number[] = [];
    const normals: number[] = [];

    for (const faceSetID of faceSetRefs) {
      const faceSetEntity = this.stepFile.entities.get(faceSetID);
      if (!faceSetEntity || faceSetEntity.type !== 'IFCCONNECTEDFACESET') continue;

      const faceIDs = StepParser.getRefIdArray(faceSetEntity.attributes[0]);

      for (const faceID of faceIDs) {
        const faceEntity = this.stepFile.entities.get(faceID);
        if (!faceEntity || faceEntity.type !== 'IFCFACE') continue;

        this.buildFace(faceEntity, positions, indices, normals);
      }
    }

    if (positions.length === 0) return null;

    return {
      meshData: {
        positions: new Float32Array(positions),
        indices: new Uint32Array(indices),
        normals: new Float32Array(normals)
      }
    };
  }

  /**
   * Compute vertex normals from positions and indices
   */
  private computeVertexNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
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
