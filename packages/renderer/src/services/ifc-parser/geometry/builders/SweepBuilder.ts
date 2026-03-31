/**
 * Sweep Builder
 *
 * Builds geometry from sweep operations:
 * - IfcSweptDiskSolid (pipe-like geometry)
 * - IfcRevolvedAreaSolid (rotational sweep)
 */

import { StepParser } from '../../step/StepParser';
import { StepFile, StepEntity, Point2D, Point3D, Direction3D, MeshData } from '../../types';
import { ProfileParser } from '../ProfileParser';
import { PlacementResolver } from '../PlacementResolver';
import {
  normalizeDirection,
  crossProduct,
  dotProduct,
  scaleVector,
  subtractVectors,
  computeFaceNormal,
  generateCirclePoints
} from '../../utils/MathUtils';
import { CIRCLE_SEGMENTS } from '../../utils/IfcConstants';

export interface SweepResult {
  meshData: MeshData;
}

export class SweepBuilder {
  private stepFile: StepFile;
  private profileParser: ProfileParser;
  private placementResolver: PlacementResolver;
  private circleSegments: number;

  constructor(
    stepFile: StepFile,
    placementResolver: PlacementResolver,
    circleSegments: number = CIRCLE_SEGMENTS.MEDIUM
  ) {
    this.stepFile = stepFile;
    this.placementResolver = placementResolver;
    this.profileParser = new ProfileParser(stepFile, circleSegments);
    this.circleSegments = circleSegments;
  }

  /**
   * Build mesh from sweep entity
   */
  build(expressID: number): SweepResult | null {
    const entity = this.stepFile.entities.get(expressID);
    if (!entity) return null;

    switch (entity.type) {
      case 'IFCSWEPTDISKSOLID':
        return this.buildSweptDiskSolid(entity);

      case 'IFCREVOLVEDAREASOLID':
        return this.buildRevolvedAreaSolid(entity);

      case 'IFCSURFACECURVESWEPTAREASOLID':
        return this.buildSurfaceCurveSweptAreaSolid(entity);

      default:
        console.warn(`Unsupported sweep type: ${entity.type}`);
        return null;
    }
  }

  /**
   * Build IfcSweptDiskSolid
   * (Directrix, Radius, InnerRadius, StartParam, EndParam)
   */
  private buildSweptDiskSolid(entity: StepEntity): SweepResult | null {
    const directrixID = StepParser.getRefId(entity.attributes[0]);
    const radius = StepParser.getNumber(entity.attributes[1]);
    const innerRadius = StepParser.getNumber(entity.attributes[2]);

    if (!directrixID || radius === null || radius <= 0) {
      return null;
    }

    // Parse the directrix curve (path)
    const path = this.parseCurve3D(directrixID);
    if (path.length < 2) {
      return null;
    }

    // Build swept disk mesh
    const meshData = this.buildSweptDisk(
      path,
      radius,
      innerRadius && innerRadius > 0 ? innerRadius : 0
    );

    return meshData ? { meshData } : null;
  }

  /**
   * Build IfcRevolvedAreaSolid
   * (SweptArea, Position, Axis, Angle)
   */
  private buildRevolvedAreaSolid(entity: StepEntity): SweepResult | null {
    const sweptAreaID = StepParser.getRefId(entity.attributes[0]);
    const _positionID = StepParser.getRefId(entity.attributes[1]);
    const axisID = StepParser.getRefId(entity.attributes[2]);
    const angle = StepParser.getNumber(entity.attributes[3]);

    if (!sweptAreaID || angle === null) {
      return null;
    }

    // Parse profile
    const profile = this.profileParser.parseProfile(sweptAreaID);
    if (!profile || profile.outer.length < 3) {
      return null;
    }

    // Parse axis
    let axisPoint: Point3D = { x: 0, y: 0, z: 0 };
    let axisDirection: Direction3D = { x: 0, y: 0, z: 1 };

    if (axisID) {
      const axisEntity = this.stepFile.entities.get(axisID);
      if (axisEntity && axisEntity.type === 'IFCAXIS1PLACEMENT') {
        // IfcAxis1Placement(Location, Axis)
        const locationID = StepParser.getRefId(axisEntity.attributes[0]);
        const dirID = StepParser.getRefId(axisEntity.attributes[1]);

        if (locationID) {
          axisPoint = this.placementResolver.parseCartesianPoint(locationID);
        }
        if (dirID) {
          axisDirection = this.placementResolver.parseDirection(dirID);
        }
      }
    }

    // Convert angle to radians (IFC uses radians, but sometimes degrees)
    const angleRad = angle > Math.PI * 2 ? angle * Math.PI / 180 : angle;

    // Build revolved mesh
    const meshData = this.buildRevolvedMesh(
      profile.outer,
      axisPoint,
      normalizeDirection(axisDirection),
      angleRad
    );

    return meshData ? { meshData } : null;
  }

  /**
   * Build IfcSurfaceCurveSweptAreaSolid
   */
  private buildSurfaceCurveSweptAreaSolid(entity: StepEntity): SweepResult | null {
    // (SweptArea, Position, Directrix, StartParam, EndParam, ReferenceSurface)
    const sweptAreaID = StepParser.getRefId(entity.attributes[0]);
    const directrixID = StepParser.getRefId(entity.attributes[2]);

    if (!sweptAreaID || !directrixID) {
      return null;
    }

    // Parse profile
    const profile = this.profileParser.parseProfile(sweptAreaID);
    if (!profile || profile.outer.length < 3) {
      return null;
    }

    // Parse path
    const path = this.parseCurve3D(directrixID);
    if (path.length < 2) {
      return null;
    }

    // Build swept profile along path
    const meshData = this.buildSweptProfile(path, profile.outer);

    return meshData ? { meshData } : null;
  }

  /**
   * Build swept disk (circular cross-section along path)
   */
  private buildSweptDisk(
    path: Point3D[],
    outerRadius: number,
    innerRadius: number
  ): MeshData | null {
    const n = path.length;
    const segments = this.circleSegments;

    // Generate circle profile
    const circle = generateCirclePoints(outerRadius, segments);

    // Calculate tangent frames along the path
    const frames = this.calculateFrenetFrames(path);

    const positions: number[] = [];
    const indices: number[] = [];
    const normals: number[] = [];

    // Generate vertices for each path point
    for (let i = 0; i < n; i++) {
      const p = path[i];
      const frame = frames[i];

      for (let j = 0; j < segments; j++) {
        const cp = circle[j];

        // Transform circle point to path frame
        const x = p.x + cp.x * frame.right.x + cp.y * frame.up.x;
        const y = p.y + cp.x * frame.right.y + cp.y * frame.up.y;
        const z = p.z + cp.x * frame.right.z + cp.y * frame.up.z;

        positions.push(x, y, z);

        // Normal points outward from center
        const nx = cp.x * frame.right.x + cp.y * frame.up.x;
        const ny = cp.x * frame.right.y + cp.y * frame.up.y;
        const nz = cp.x * frame.right.z + cp.y * frame.up.z;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz);

        normals.push(nx / len, ny / len, nz / len);
      }
    }

    // Generate triangles connecting adjacent rings
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < segments; j++) {
        const j2 = (j + 1) % segments;

        const i0 = i * segments + j;
        const i1 = i * segments + j2;
        const i2 = (i + 1) * segments + j2;
        const i3 = (i + 1) * segments + j;

        indices.push(i0, i1, i2);
        indices.push(i0, i2, i3);
      }
    }

    // Add end caps
    this.addDiskCap(positions, indices, normals, path[0], frames[0], circle, false);
    this.addDiskCap(positions, indices, normals, path[n - 1], frames[n - 1], circle, true);

    return {
      positions: new Float32Array(positions),
      indices: new Uint32Array(indices),
      normals: new Float32Array(normals)
    };
  }

  /**
   * Add a disk cap at the end of the sweep
   */
  private addDiskCap(
    positions: number[],
    indices: number[],
    normals: number[],
    center: Point3D,
    frame: FrenetFrame,
    circle: Point2D[],
    isEnd: boolean
  ): void {
    const baseIndex = positions.length / 3;
    const n = circle.length;

    // Add center vertex
    positions.push(center.x, center.y, center.z);
    const normal = isEnd ? frame.tangent : {
      x: -frame.tangent.x,
      y: -frame.tangent.y,
      z: -frame.tangent.z
    };
    normals.push(normal.x, normal.y, normal.z);

    // Add edge vertices
    for (const cp of circle) {
      const x = center.x + cp.x * frame.right.x + cp.y * frame.up.x;
      const y = center.y + cp.x * frame.right.y + cp.y * frame.up.y;
      const z = center.z + cp.x * frame.right.z + cp.y * frame.up.z;

      positions.push(x, y, z);
      normals.push(normal.x, normal.y, normal.z);
    }

    // Add triangles (fan from center)
    for (let i = 0; i < n; i++) {
      const i2 = (i + 1) % n;

      if (isEnd) {
        indices.push(baseIndex, baseIndex + 1 + i, baseIndex + 1 + i2);
      } else {
        indices.push(baseIndex, baseIndex + 1 + i2, baseIndex + 1 + i);
      }
    }
  }

  /**
   * Build revolved mesh from profile
   */
  private buildRevolvedMesh(
    profile: Point2D[],
    axisPoint: Point3D,
    axisDirection: Direction3D,
    angle: number
  ): MeshData | null {
    const numSteps = Math.max(8, Math.ceil(Math.abs(angle) / (Math.PI / 16)));
    const n = profile.length;

    const positions: number[] = [];
    const indices: number[] = [];
    const normals: number[] = [];

    // Generate vertices by rotating profile around axis
    for (let step = 0; step <= numSteps; step++) {
      const t = step / numSteps;
      const theta = angle * t;

      for (let i = 0; i < n; i++) {
        const p = profile[i];

        // Profile point in 3D (assuming profile is in XY plane, revolution around Y axis)
        const pt: Point3D = { x: p.x, y: p.y, z: 0 };

        // Rotate around axis
        const rotated = this.rotatePointAroundAxis(pt, axisPoint, axisDirection, theta);
        positions.push(rotated.x, rotated.y, rotated.z);

        // Compute normal (radial direction)
        const toAxis = subtractVectors(rotated, axisPoint);
        const alongAxis = scaleVector(axisDirection, dotProduct(toAxis, axisDirection));
        const radial = subtractVectors(toAxis, alongAxis);
        const len = Math.sqrt(radial.x ** 2 + radial.y ** 2 + radial.z ** 2);

        if (len > 1e-6) {
          normals.push(radial.x / len, radial.y / len, radial.z / len);
        } else {
          normals.push(0, 1, 0);
        }
      }
    }

    // Generate triangles
    for (let step = 0; step < numSteps; step++) {
      for (let i = 0; i < n; i++) {
        const i2 = (i + 1) % n;

        const idx0 = step * n + i;
        const idx1 = step * n + i2;
        const idx2 = (step + 1) * n + i2;
        const idx3 = (step + 1) * n + i;

        indices.push(idx0, idx1, idx2);
        indices.push(idx0, idx2, idx3);
      }
    }

    // Add end caps if angle is not full circle
    if (Math.abs(angle - Math.PI * 2) > 0.01) {
      // Add start cap
      const _startCapBase = positions.length / 3;
      this.addProfileCap(positions, indices, normals, profile, axisPoint, axisDirection, 0, false);

      // Add end cap
      const _endCapBase = positions.length / 3;
      this.addProfileCap(positions, indices, normals, profile, axisPoint, axisDirection, angle, true);
    }

    return {
      positions: new Float32Array(positions),
      indices: new Uint32Array(indices),
      normals: new Float32Array(normals)
    };
  }

  /**
   * Add profile cap for partial revolution
   */
  private addProfileCap(
    positions: number[],
    indices: number[],
    normals: number[],
    profile: Point2D[],
    axisPoint: Point3D,
    axisDirection: Direction3D,
    angle: number,
    isEnd: boolean
  ): void {
    const baseIndex = positions.length / 3;
    const n = profile.length;

    // Compute cap normal (perpendicular to both profile and axis)
    const capNormal = isEnd ? crossProduct(axisDirection, { x: 1, y: 0, z: 0 }) :
      crossProduct({ x: 1, y: 0, z: 0 }, axisDirection);

    // Add rotated profile vertices
    for (const p of profile) {
      const pt: Point3D = { x: p.x, y: p.y, z: 0 };
      const rotated = this.rotatePointAroundAxis(pt, axisPoint, axisDirection, angle);
      positions.push(rotated.x, rotated.y, rotated.z);
      normals.push(capNormal.x, capNormal.y, capNormal.z);
    }

    // Triangulate
    const _profile2D = profile.map(p => ({ x: p.x, y: p.y }));

    for (let i = 1; i < n - 1; i++) {
      if (isEnd) {
        indices.push(baseIndex, baseIndex + i, baseIndex + i + 1);
      } else {
        indices.push(baseIndex, baseIndex + i + 1, baseIndex + i);
      }
    }
  }

  /**
   * Rotate a point around an axis
   */
  private rotatePointAroundAxis(
    point: Point3D,
    axisPoint: Point3D,
    axisDirection: Direction3D,
    angle: number
  ): Point3D {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const oneMinusCos = 1 - cos;

    // Translate to origin
    const px = point.x - axisPoint.x;
    const py = point.y - axisPoint.y;
    const pz = point.z - axisPoint.z;

    const ax = axisDirection.x;
    const ay = axisDirection.y;
    const az = axisDirection.z;

    // Rodrigues' rotation formula
    const dot = ax * px + ay * py + az * pz;
    const crossX = ay * pz - az * py;
    const crossY = az * px - ax * pz;
    const crossZ = ax * py - ay * px;

    const rx = px * cos + crossX * sin + ax * dot * oneMinusCos;
    const ry = py * cos + crossY * sin + ay * dot * oneMinusCos;
    const rz = pz * cos + crossZ * sin + az * dot * oneMinusCos;

    return {
      x: rx + axisPoint.x,
      y: ry + axisPoint.y,
      z: rz + axisPoint.z
    };
  }

  /**
   * Build swept profile along path
   */
  private buildSweptProfile(path: Point3D[], profile: Point2D[]): MeshData | null {
    const frames = this.calculateFrenetFrames(path);
    const n = path.length;
    const m = profile.length;

    const positions: number[] = [];
    const indices: number[] = [];
    const normals: number[] = [];

    // Generate vertices
    for (let i = 0; i < n; i++) {
      const p = path[i];
      const frame = frames[i];

      for (let j = 0; j < m; j++) {
        const cp = profile[j];

        const x = p.x + cp.x * frame.right.x + cp.y * frame.up.x;
        const y = p.y + cp.x * frame.right.y + cp.y * frame.up.y;
        const z = p.z + cp.x * frame.right.z + cp.y * frame.up.z;

        positions.push(x, y, z);
        normals.push(0, 0, 1); // Will be computed properly
      }
    }

    // Generate triangles
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < m; j++) {
        const j2 = (j + 1) % m;

        const idx0 = i * m + j;
        const idx1 = i * m + j2;
        const idx2 = (i + 1) * m + j2;
        const idx3 = (i + 1) * m + j;

        indices.push(idx0, idx1, idx2);
        indices.push(idx0, idx2, idx3);
      }
    }

    // Recompute normals
    const normalsComputed = this.computeNormals(
      new Float32Array(positions),
      new Uint32Array(indices)
    );

    return {
      positions: new Float32Array(positions),
      indices: new Uint32Array(indices),
      normals: normalsComputed
    };
  }

  /**
   * Parse a 3D curve into points
   */
  private parseCurve3D(expressID: number): Point3D[] {
    const entity = this.stepFile.entities.get(expressID);
    if (!entity) return [];

    switch (entity.type) {
      case 'IFCPOLYLINE':
        return this.parsePolyline3D(entity);

      case 'IFCCOMPOSITECURVE':
        return this.parseCompositeCurve3D(entity);

      case 'IFCINDEXEDPOLYCURVE':
        return this.parseIndexedPolyCurve3D(entity);

      default:
        console.warn(`Unsupported 3D curve type: ${entity.type}`);
        return [];
    }
  }

  /**
   * Parse IfcPolyline (3D)
   */
  private parsePolyline3D(entity: StepEntity): Point3D[] {
    const pointIDs = StepParser.getRefIdArray(entity.attributes[0]);
    return pointIDs.map(id => this.placementResolver.parseCartesianPoint(id));
  }

  /**
   * Parse IfcCompositeCurve (3D)
   */
  private parseCompositeCurve3D(entity: StepEntity): Point3D[] {
    const segmentIDs = StepParser.getRefIdArray(entity.attributes[0]);
    const points: Point3D[] = [];

    for (const segID of segmentIDs) {
      const segEntity = this.stepFile.entities.get(segID);
      if (!segEntity || segEntity.type !== 'IFCCOMPOSITECURVESEGMENT') continue;

      const curveID = StepParser.getRefId(segEntity.attributes[2]);
      if (!curveID) continue;

      const curvePoints = this.parseCurve3D(curveID);

      for (let i = 0; i < curvePoints.length; i++) {
        if (points.length === 0 || i > 0) {
          points.push(curvePoints[i]);
        }
      }
    }

    return points;
  }

  /**
   * Parse IfcIndexedPolyCurve (3D)
   */
  private parseIndexedPolyCurve3D(entity: StepEntity): Point3D[] {
    const pointsID = StepParser.getRefId(entity.attributes[0]);
    if (!pointsID) return [];

    const pointsEntity = this.stepFile.entities.get(pointsID);
    if (!pointsEntity || pointsEntity.type !== 'IFCCARTESIANPOINTLIST3D') return [];

    const coordList = StepParser.getArray(pointsEntity.attributes[0]);
    return coordList.map(coords => {
      const arr = StepParser.getNumberArray(coords);
      return { x: arr[0] ?? 0, y: arr[1] ?? 0, z: arr[2] ?? 0 };
    });
  }

  /**
   * Calculate Frenet frames along a path
   */
  private calculateFrenetFrames(path: Point3D[]): FrenetFrame[] {
    const n = path.length;
    const frames: FrenetFrame[] = [];

    for (let i = 0; i < n; i++) {
      let tangent: Direction3D;

      if (i === 0) {
        tangent = normalizeDirection(subtractVectors(path[1], path[0]));
      } else if (i === n - 1) {
        tangent = normalizeDirection(subtractVectors(path[n - 1], path[n - 2]));
      } else {
        const t1 = subtractVectors(path[i], path[i - 1]);
        const t2 = subtractVectors(path[i + 1], path[i]);
        tangent = normalizeDirection({
          x: t1.x + t2.x,
          y: t1.y + t2.y,
          z: t1.z + t2.z
        });
      }

      // Choose an arbitrary up vector that's not parallel to tangent
      let up: Direction3D;
      if (Math.abs(tangent.z) < 0.9) {
        up = { x: 0, y: 0, z: 1 };
      } else {
        up = { x: 1, y: 0, z: 0 };
      }

      // Compute right and adjust up
      const right = normalizeDirection(crossProduct(tangent, up));
      up = normalizeDirection(crossProduct(right, tangent));

      frames.push({ tangent, right, up });
    }

    return frames;
  }

  /**
   * Compute vertex normals
   */
  private computeNormals(positions: Float32Array, indices: Uint32Array): Float32Array {
    const numVertices = positions.length / 3;
    const normals = new Float32Array(numVertices * 3);

    for (let i = 0; i < indices.length; i += 3) {
      const i0 = indices[i];
      const i1 = indices[i + 1];
      const i2 = indices[i + 2];

      const v0 = {
        x: positions[i0 * 3],
        y: positions[i0 * 3 + 1],
        z: positions[i0 * 3 + 2]
      };
      const v1 = {
        x: positions[i1 * 3],
        y: positions[i1 * 3 + 1],
        z: positions[i1 * 3 + 2]
      };
      const v2 = {
        x: positions[i2 * 3],
        y: positions[i2 * 3 + 1],
        z: positions[i2 * 3 + 2]
      };

      const faceNormal = computeFaceNormal(v0, v1, v2);

      for (const idx of [i0, i1, i2]) {
        normals[idx * 3] += faceNormal.x;
        normals[idx * 3 + 1] += faceNormal.y;
        normals[idx * 3 + 2] += faceNormal.z;
      }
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

interface FrenetFrame {
  tangent: Direction3D;
  right: Direction3D;
  up: Direction3D;
}
