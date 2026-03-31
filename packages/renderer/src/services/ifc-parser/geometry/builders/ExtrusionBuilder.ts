/**
 * Extrusion Builder
 *
 * Builds geometry from IfcExtrudedAreaSolid entities.
 * This is the most common geometry type for walls, slabs, columns, etc.
 */

import { StepParser } from '../../step/StepParser';
import { StepFile, Point2D, Point3D, Direction3D, MeshData, Matrix4x4 } from '../../types';
import { ProfileParser } from '../ProfileParser';
import { PlacementResolver } from '../PlacementResolver';
import {
  normalizeDirection,
  computeFaceNormal,
  triangulatePolygon,
  ensureCCW
} from '../../utils/MathUtils';

export interface ExtrusionResult {
  meshData: MeshData;
  localTransform?: Matrix4x4;
}

export class ExtrusionBuilder {
  private stepFile: StepFile;
  private profileParser: ProfileParser;
  private placementResolver: PlacementResolver;

  constructor(stepFile: StepFile, placementResolver: PlacementResolver) {
    this.stepFile = stepFile;
    this.placementResolver = placementResolver;
    this.profileParser = new ProfileParser(stepFile);
  }

  /**
   * Build mesh from IfcExtrudedAreaSolid
   * (SweptArea, Position, ExtrudedDirection, Depth)
   */
  build(expressID: number): ExtrusionResult | null {
    const entity = this.stepFile.entities.get(expressID);
    if (!entity || entity.type !== 'IFCEXTRUDEDAREASOLID') {
      return null;
    }

    const sweptAreaID = StepParser.getRefId(entity.attributes[0]);
    const positionID = StepParser.getRefId(entity.attributes[1]);
    const directionID = StepParser.getRefId(entity.attributes[2]);
    const depth = StepParser.getNumber(entity.attributes[3]);

    if (!sweptAreaID || !depth) {
      return null;
    }

    // Parse profile
    const profile = this.profileParser.parseProfile(sweptAreaID);
    if (!profile || profile.outer.length < 3) {
      return null;
    }

    // Parse extrusion direction
    let direction: Direction3D = { x: 0, y: 0, z: 1 };
    if (directionID) {
      direction = this.placementResolver.parseDirection(directionID);
    }
    direction = normalizeDirection(direction);

    // Get local transform
    let localTransform: Matrix4x4 | undefined;
    if (positionID) {
      localTransform = this.placementResolver.parseAxis2Placement3D(
        this.stepFile.entities.get(positionID)!
      );
    }

    // Build the extrusion mesh
    const meshData = this.buildExtrusionMesh(profile.outer, profile.holes, direction, depth);

    return { meshData, localTransform };
  }

  /**
   * Build extrusion mesh from profile, direction, and depth
   */
  buildExtrusionMesh(
    outer: Point2D[],
    holes: Point2D[][],
    direction: Direction3D,
    depth: number
  ): MeshData {
    // Ensure counter-clockwise winding for outer profile
    const outerCCW = ensureCCW(outer);

    // Holes should be clockwise (reverse of outer)
    const holesCW = holes.map(hole => {
      const ccw = ensureCCW(hole);
      return [...ccw].reverse();
    });

    // Calculate totals
    const numOuterPoints = outerCCW.length;
    const numHolePoints = holesCW.reduce((sum, h) => sum + h.length, 0);
    const _totalProfilePoints = numOuterPoints + numHolePoints;

    // Vertices: 2 caps + side faces
    // Each profile point has 2 vertices (top and bottom)
    // Plus additional vertices for proper normals on side faces
    const positions: number[] = [];
    const indices: number[] = [];
    const normals: number[] = [];

    // Direction vector scaled by depth
    const extrudeVec = {
      x: direction.x * depth,
      y: direction.y * depth,
      z: direction.z * depth
    };

    // Build bottom cap (at z=0 in profile space)
    const bottomCapStart = positions.length / 3;
    this.addCapVertices(positions, normals, outerCCW, holesCW, { x: 0, y: 0, z: 0 }, direction, false);
    this.triangulateCap(indices, outerCCW, holesCW, bottomCapStart, false);

    // Build top cap (at z=depth in profile space)
    const topCapStart = positions.length / 3;
    this.addCapVertices(positions, normals, outerCCW, holesCW, extrudeVec, direction, true);
    this.triangulateCap(indices, outerCCW, holesCW, topCapStart, true);

    // Build side faces for outer profile
    this.addSideFaces(positions, indices, normals, outerCCW, extrudeVec, true);

    // Build side faces for holes (inverted winding)
    for (const hole of holesCW) {
      this.addSideFaces(positions, indices, normals, hole, extrudeVec, false);
    }

    return {
      positions: new Float32Array(positions),
      indices: new Uint32Array(indices),
      normals: new Float32Array(normals)
    };
  }

  /**
   * Add cap vertices with proper normals
   */
  private addCapVertices(
    positions: number[],
    normals: number[],
    outer: Point2D[],
    holes: Point2D[][],
    offset: Point3D,
    direction: Direction3D,
    isTop: boolean
  ): void {
    // Normal is direction for top, -direction for bottom
    const normal = isTop ? direction : { x: -direction.x, y: -direction.y, z: -direction.z };

    // Add outer vertices
    for (const pt of outer) {
      positions.push(pt.x + offset.x, pt.y + offset.y, offset.z);
      normals.push(normal.x, normal.y, normal.z);
    }

    // Add hole vertices
    for (const hole of holes) {
      for (const pt of hole) {
        positions.push(pt.x + offset.x, pt.y + offset.y, offset.z);
        normals.push(normal.x, normal.y, normal.z);
      }
    }
  }

  /**
   * Triangulate a cap face (with holes)
   */
  private triangulateCap(
    indices: number[],
    outer: Point2D[],
    holes: Point2D[][],
    startIndex: number,
    isTop: boolean
  ): void {
    if (holes.length === 0) {
      // Simple polygon triangulation
      const triIndices = triangulatePolygon(outer);

      for (let i = 0; i < triIndices.length; i += 3) {
        if (isTop) {
          indices.push(
            startIndex + triIndices[i],
            startIndex + triIndices[i + 1],
            startIndex + triIndices[i + 2]
          );
        } else {
          // Reverse winding for bottom cap
          indices.push(
            startIndex + triIndices[i],
            startIndex + triIndices[i + 2],
            startIndex + triIndices[i + 1]
          );
        }
      }
    } else {
      // For profiles with holes, we need constrained triangulation
      // Simplified approach: triangulate outer, then cut out holes
      // This is a simplification - proper implementation would use earcut or similar

      const triIndices = triangulatePolygon(outer);

      for (let i = 0; i < triIndices.length; i += 3) {
        if (isTop) {
          indices.push(
            startIndex + triIndices[i],
            startIndex + triIndices[i + 1],
            startIndex + triIndices[i + 2]
          );
        } else {
          indices.push(
            startIndex + triIndices[i],
            startIndex + triIndices[i + 2],
            startIndex + triIndices[i + 1]
          );
        }
      }

      // TODO: Proper constrained triangulation for holes
      // For now, holes are represented only on side faces
    }
  }

  /**
   * Add side faces connecting top and bottom profiles
   */
  private addSideFaces(
    positions: number[],
    indices: number[],
    normals: number[],
    profile: Point2D[],
    extrudeVec: Point3D,
    isOuter: boolean
  ): void {
    const n = profile.length;

    for (let i = 0; i < n; i++) {
      const i2 = (i + 1) % n;

      const p0 = profile[i];
      const p1 = profile[i2];

      // Four corners of the side quad
      const v0: Point3D = { x: p0.x, y: p0.y, z: 0 };
      const v1: Point3D = { x: p1.x, y: p1.y, z: 0 };
      const v2: Point3D = { x: p1.x + extrudeVec.x, y: p1.y + extrudeVec.y, z: extrudeVec.z };
      const v3: Point3D = { x: p0.x + extrudeVec.x, y: p0.y + extrudeVec.y, z: extrudeVec.z };

      // Calculate face normal
      const faceNormal = computeFaceNormal(v0, v1, v2);

      // For holes (inner faces), flip the normal
      const normal = isOuter ? faceNormal : {
        x: -faceNormal.x,
        y: -faceNormal.y,
        z: -faceNormal.z
      };

      // Add vertices
      const baseIdx = positions.length / 3;

      positions.push(v0.x, v0.y, v0.z);
      positions.push(v1.x, v1.y, v1.z);
      positions.push(v2.x, v2.y, v2.z);
      positions.push(v3.x, v3.y, v3.z);

      normals.push(normal.x, normal.y, normal.z);
      normals.push(normal.x, normal.y, normal.z);
      normals.push(normal.x, normal.y, normal.z);
      normals.push(normal.x, normal.y, normal.z);

      // Add triangles (two per quad)
      if (isOuter) {
        // CCW winding when viewed from outside
        indices.push(baseIdx, baseIdx + 1, baseIdx + 2);
        indices.push(baseIdx, baseIdx + 2, baseIdx + 3);
      } else {
        // Reverse for inner faces
        indices.push(baseIdx, baseIdx + 2, baseIdx + 1);
        indices.push(baseIdx, baseIdx + 3, baseIdx + 2);
      }
    }
  }

  /**
   * Build a simple box extrusion (for fallback)
   */
  buildBox(width: number, height: number, depth: number): MeshData {
    const profile: Point2D[] = [
      { x: -width / 2, y: -height / 2 },
      { x: width / 2, y: -height / 2 },
      { x: width / 2, y: height / 2 },
      { x: -width / 2, y: height / 2 }
    ];

    return this.buildExtrusionMesh(profile, [], { x: 0, y: 0, z: 1 }, depth);
  }
}
