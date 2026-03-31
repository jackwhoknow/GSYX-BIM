/**
 * Math Utilities
 *
 * Mathematical utilities for IFC geometry processing
 */

import { Point2D, Point3D, Direction3D, Matrix4x4, Axis2Placement3D } from '../types';

/**
 * Create an identity 4x4 matrix
 */
export function createIdentityMatrix(): Matrix4x4 {
  return new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    0, 0, 0, 1
  ]);
}

/**
 * Create a translation matrix
 */
export function createTranslationMatrix(x: number, y: number, z: number): Matrix4x4 {
  return new Float32Array([
    1, 0, 0, 0,
    0, 1, 0, 0,
    0, 0, 1, 0,
    x, y, z, 1
  ]);
}

/**
 * Create a matrix from axis vectors and origin
 * This creates a coordinate system transformation matrix
 */
export function createMatrixFromAxes(
  origin: Point3D,
  axisZ: Direction3D,
  axisX: Direction3D
): Matrix4x4 {
  // Normalize Z axis
  const zLen = Math.sqrt(axisZ.x * axisZ.x + axisZ.y * axisZ.y + axisZ.z * axisZ.z);
  const nz = {
    x: axisZ.x / zLen,
    y: axisZ.y / zLen,
    z: axisZ.z / zLen
  };

  // Normalize X axis
  const xLen = Math.sqrt(axisX.x * axisX.x + axisX.y * axisX.y + axisX.z * axisX.z);
  let nx = {
    x: axisX.x / xLen,
    y: axisX.y / xLen,
    z: axisX.z / xLen
  };

  // Compute Y axis as cross product of Z and X
  let ny = {
    x: nz.y * nx.z - nz.z * nx.y,
    y: nz.z * nx.x - nz.x * nx.z,
    z: nz.x * nx.y - nz.y * nx.x
  };

  // Normalize Y
  const yLen = Math.sqrt(ny.x * ny.x + ny.y * ny.y + ny.z * ny.z);
  ny = {
    x: ny.x / yLen,
    y: ny.y / yLen,
    z: ny.z / yLen
  };

  // Recompute X to ensure orthogonality
  nx = {
    x: ny.y * nz.z - ny.z * nz.y,
    y: ny.z * nz.x - ny.x * nz.z,
    z: ny.x * nz.y - ny.y * nz.x
  };

  // Column-major order for OpenGL/Babylon.js
  return new Float32Array([
    nx.x, nx.y, nx.z, 0,
    ny.x, ny.y, ny.z, 0,
    nz.x, nz.y, nz.z, 0,
    origin.x, origin.y, origin.z, 1
  ]);
}

/**
 * Create a matrix from Axis2Placement3D
 */
export function createMatrixFromPlacement3D(placement: Axis2Placement3D): Matrix4x4 {
  const origin = placement.location;
  const axisZ = placement.axis || { x: 0, y: 0, z: 1 };
  const axisX = placement.refDirection || { x: 1, y: 0, z: 0 };

  return createMatrixFromAxes(origin, axisZ, axisX);
}

/**
 * Multiply two 4x4 matrices (A * B)
 */
export function multiplyMatrices(a: Matrix4x4, b: Matrix4x4): Matrix4x4 {
  const result = new Float32Array(16);

  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      result[j * 4 + i] =
        a[0 * 4 + i] * b[j * 4 + 0] +
        a[1 * 4 + i] * b[j * 4 + 1] +
        a[2 * 4 + i] * b[j * 4 + 2] +
        a[3 * 4 + i] * b[j * 4 + 3];
    }
  }

  return result;
}

/**
 * Transform a point by a matrix
 */
export function transformPoint(point: Point3D, matrix: Matrix4x4): Point3D {
  const w = matrix[3] * point.x + matrix[7] * point.y + matrix[11] * point.z + matrix[15];

  return {
    x: (matrix[0] * point.x + matrix[4] * point.y + matrix[8] * point.z + matrix[12]) / w,
    y: (matrix[1] * point.x + matrix[5] * point.y + matrix[9] * point.z + matrix[13]) / w,
    z: (matrix[2] * point.x + matrix[6] * point.y + matrix[10] * point.z + matrix[14]) / w
  };
}

/**
 * Transform a direction (no translation) by a matrix
 */
export function transformDirection(dir: Direction3D, matrix: Matrix4x4): Direction3D {
  return {
    x: matrix[0] * dir.x + matrix[4] * dir.y + matrix[8] * dir.z,
    y: matrix[1] * dir.x + matrix[5] * dir.y + matrix[9] * dir.z,
    z: matrix[2] * dir.x + matrix[6] * dir.y + matrix[10] * dir.z
  };
}

/**
 * Normalize a direction vector
 */
export function normalizeDirection(dir: Direction3D): Direction3D {
  const len = Math.sqrt(dir.x * dir.x + dir.y * dir.y + dir.z * dir.z);
  if (len < 1e-10) {
    return { x: 0, y: 0, z: 1 };
  }
  return {
    x: dir.x / len,
    y: dir.y / len,
    z: dir.z / len
  };
}

/**
 * Cross product of two vectors
 */
export function crossProduct(a: Direction3D, b: Direction3D): Direction3D {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  };
}

/**
 * Dot product of two vectors
 */
export function dotProduct(a: Direction3D, b: Direction3D): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/**
 * Vector subtraction
 */
export function subtractVectors(a: Point3D, b: Point3D): Direction3D {
  return {
    x: a.x - b.x,
    y: a.y - b.y,
    z: a.z - b.z
  };
}

/**
 * Vector addition
 */
export function addVectors(a: Point3D, b: Direction3D): Point3D {
  return {
    x: a.x + b.x,
    y: a.y + b.y,
    z: a.z + b.z
  };
}

/**
 * Scale a vector
 */
export function scaleVector(v: Direction3D, s: number): Direction3D {
  return {
    x: v.x * s,
    y: v.y * s,
    z: v.z * s
  };
}

/**
 * Create a Z-up to Y-up conversion matrix (IFC uses Z-up, Babylon uses Y-up)
 */
export function createZToYUpMatrix(): Matrix4x4 {
  return new Float32Array([
    1, 0, 0, 0,
    0, 0, 1, 0,
    0, -1, 0, 0,
    0, 0, 0, 1
  ]);
}

/**
 * Apply Z-up to Y-up transformation to positions array
 */
export function convertPositionsZUpToYUp(positions: Float32Array): Float32Array {
  const result = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    result[i] = positions[i];       // X stays the same
    result[i + 1] = positions[i + 2]; // Z becomes Y
    result[i + 2] = -positions[i + 1]; // -Y becomes Z
  }
  return result;
}

/**
 * Calculate distance between two 3D points
 */
export function distance3D(a: Point3D, b: Point3D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/**
 * Calculate distance between two 2D points
 */
export function distance2D(a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Compute the area of a 2D polygon (signed, positive for CCW)
 */
export function polygonArea2D(points: Point2D[]): number {
  if (points.length < 3) return 0;

  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    area += points[i].x * points[j].y;
    area -= points[j].x * points[i].y;
  }

  return area / 2;
}

/**
 * Check if polygon points are in counter-clockwise order
 */
export function isPolygonCCW(points: Point2D[]): boolean {
  return polygonArea2D(points) > 0;
}

/**
 * Ensure polygon is in counter-clockwise order
 */
export function ensureCCW(points: Point2D[]): Point2D[] {
  if (isPolygonCCW(points)) {
    return points;
  }
  return [...points].reverse();
}

/**
 * Ensure polygon is in clockwise order
 */
export function ensureCW(points: Point2D[]): Point2D[] {
  if (!isPolygonCCW(points)) {
    return points;
  }
  return [...points].reverse();
}

/**
 * Simple ear clipping triangulation for convex or simple concave polygons
 */
export function triangulatePolygon(points: Point2D[]): number[] {
  if (points.length < 3) return [];
  if (points.length === 3) return [0, 1, 2];

  // Ensure CCW winding
  const poly = ensureCCW([...points]);
  const indices: number[] = [];
  const remaining = poly.map((_, i) => i);

  // Simple ear clipping
  let iterations = 0;
  const maxIterations = poly.length * poly.length;

  while (remaining.length > 3 && iterations < maxIterations) {
    iterations++;
    let earFound = false;

    for (let i = 0; i < remaining.length; i++) {
      const prev = remaining[(i - 1 + remaining.length) % remaining.length];
      const curr = remaining[i];
      const next = remaining[(i + 1) % remaining.length];

      // Check if this is a convex vertex (ear candidate)
      if (isConvex(poly[prev], poly[curr], poly[next])) {
        // Check if any other point is inside this triangle
        let isEar = true;
        for (let j = 0; j < remaining.length; j++) {
          if (j === i || remaining[j] === prev || remaining[j] === curr || remaining[j] === next) {
            continue;
          }
          if (pointInTriangle(poly[remaining[j]], poly[prev], poly[curr], poly[next])) {
            isEar = false;
            break;
          }
        }

        if (isEar) {
          indices.push(prev, curr, next);
          remaining.splice(i, 1);
          earFound = true;
          break;
        }
      }
    }

    if (!earFound) {
      // Fallback: use fan triangulation
      break;
    }
  }

  // Add remaining triangle
  if (remaining.length === 3) {
    indices.push(remaining[0], remaining[1], remaining[2]);
  } else if (remaining.length > 3) {
    // Fallback to fan triangulation
    for (let i = 1; i < remaining.length - 1; i++) {
      indices.push(remaining[0], remaining[i], remaining[i + 1]);
    }
  }

  return indices;
}

/**
 * Check if vertex B is convex (left turn from A-B to B-C)
 */
function isConvex(a: Point2D, b: Point2D, c: Point2D): boolean {
  return (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y) > 0;
}

/**
 * Check if point P is inside triangle ABC
 */
function pointInTriangle(p: Point2D, a: Point2D, b: Point2D, c: Point2D): boolean {
  const sign = (p1: Point2D, p2: Point2D, p3: Point2D) =>
    (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y);

  const d1 = sign(p, a, b);
  const d2 = sign(p, b, c);
  const d3 = sign(p, c, a);

  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;

  return !(hasNeg && hasPos);
}

/**
 * Compute face normal from three vertices
 */
export function computeFaceNormal(v0: Point3D, v1: Point3D, v2: Point3D): Direction3D {
  const edge1 = subtractVectors(v1, v0);
  const edge2 = subtractVectors(v2, v0);
  return normalizeDirection(crossProduct(edge1, edge2));
}

/**
 * Generate a circle as a polygon of points
 */
export function generateCirclePoints(radius: number, segments: number = 32): Point2D[] {
  const points: Point2D[] = [];
  for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    points.push({
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius
    });
  }
  return points;
}

/**
 * Generate an ellipse as a polygon of points
 */
export function generateEllipsePoints(semiAxis1: number, semiAxis2: number, segments: number = 32): Point2D[] {
  const points: Point2D[] = [];
  for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    points.push({
      x: Math.cos(angle) * semiAxis1,
      y: Math.sin(angle) * semiAxis2
    });
  }
  return points;
}

/**
 * Generate a rectangle as points
 */
export function generateRectanglePoints(width: number, height: number): Point2D[] {
  const hw = width / 2;
  const hh = height / 2;
  return [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh }
  ];
}

/**
 * Offset a 2D profile (simplified, works best for convex shapes)
 */
export function offsetProfile(points: Point2D[], offset: number): Point2D[] {
  if (points.length < 3 || Math.abs(offset) < 1e-10) {
    return points;
  }

  const result: Point2D[] = [];

  for (let i = 0; i < points.length; i++) {
    const prev = points[(i - 1 + points.length) % points.length];
    const curr = points[i];
    const next = points[(i + 1) % points.length];

    // Compute edge normals
    const edge1 = { x: curr.x - prev.x, y: curr.y - prev.y };
    const edge2 = { x: next.x - curr.x, y: next.y - curr.y };

    const len1 = Math.sqrt(edge1.x * edge1.x + edge1.y * edge1.y);
    const len2 = Math.sqrt(edge2.x * edge2.x + edge2.y * edge2.y);

    // Perpendicular normals (left side for CCW)
    const n1 = { x: -edge1.y / len1, y: edge1.x / len1 };
    const n2 = { x: -edge2.y / len2, y: edge2.x / len2 };

    // Average normal
    const avgN = {
      x: (n1.x + n2.x) / 2,
      y: (n1.y + n2.y) / 2
    };
    const avgLen = Math.sqrt(avgN.x * avgN.x + avgN.y * avgN.y);

    if (avgLen > 1e-10) {
      result.push({
        x: curr.x + (avgN.x / avgLen) * offset,
        y: curr.y + (avgN.y / avgLen) * offset
      });
    } else {
      result.push(curr);
    }
  }

  return result;
}
