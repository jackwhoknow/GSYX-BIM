/**
 * Placement Resolver
 *
 * Resolves IFC local placement chains to final transformation matrices.
 * IFC uses a hierarchical placement system where each element's placement
 * may be relative to a parent placement.
 */

import { StepParser } from '../step/StepParser';
import { StepFile, StepEntity, Point3D, Direction3D, Matrix4x4, Axis2Placement3D } from '../types';
import {
  createIdentityMatrix,
  createMatrixFromPlacement3D,
  multiplyMatrices,
  createZToYUpMatrix
} from '../utils/MathUtils';

export class PlacementResolver {
  private stepFile: StepFile;
  private placementCache: Map<number, Matrix4x4> = new Map();
  private convertToYUp: boolean;
  private yUpMatrix: Matrix4x4;

  constructor(stepFile: StepFile, convertToYUp: boolean = true) {
    this.stepFile = stepFile;
    this.convertToYUp = convertToYUp;
    this.yUpMatrix = createZToYUpMatrix();
  }

  /**
   * Clear the placement cache
   */
  clearCache(): void {
    this.placementCache.clear();
  }

  /**
   * Resolve a local placement to a world transformation matrix
   */
  resolvePlacement(placementID: number): Matrix4x4 {
    // Check cache
    const cached = this.placementCache.get(placementID);
    if (cached) {
      return cached;
    }

    const entity = this.stepFile.entities.get(placementID);
    if (!entity) {
      return createIdentityMatrix();
    }

    let matrix: Matrix4x4;

    if (entity.type === 'IFCLOCALPLACEMENT') {
      matrix = this.resolveLocalPlacement(entity);
    } else if (entity.type === 'IFCAXIS2PLACEMENT3D') {
      matrix = this.parseAxis2Placement3D(entity);
    } else if (entity.type === 'IFCAXIS2PLACEMENT2D') {
      matrix = this.parseAxis2Placement2D(entity);
    } else if (entity.type === 'IFCCARTESIANTRANSFORMATIONOPERATOR3D' ||
               entity.type === 'IFCCARTESIANTRANSFORMATIONOPERATOR3DNONUNIFORM') {
      matrix = this.parseCartesianTransformationOperator3D(entity);
    } else {
      matrix = createIdentityMatrix();
    }

    // Apply Z-up to Y-up conversion if needed
    if (this.convertToYUp) {
      matrix = multiplyMatrices(this.yUpMatrix, matrix);
    }

    this.placementCache.set(placementID, matrix);
    return matrix;
  }

  /**
   * Resolve IfcLocalPlacement
   * IfcLocalPlacement(PlacementRelTo, RelativePlacement)
   */
  private resolveLocalPlacement(entity: StepEntity): Matrix4x4 {
    // Get relative-to placement
    const relativeToID = StepParser.getRefId(entity.attributes[0]);
    const relativePlacementID = StepParser.getRefId(entity.attributes[1]);

    // Get local placement matrix
    let localMatrix = createIdentityMatrix();
    if (relativePlacementID) {
      const relPlacement = this.stepFile.entities.get(relativePlacementID);
      if (relPlacement) {
        if (relPlacement.type === 'IFCAXIS2PLACEMENT3D') {
          localMatrix = this.parseAxis2Placement3D(relPlacement);
        } else if (relPlacement.type === 'IFCAXIS2PLACEMENT2D') {
          localMatrix = this.parseAxis2Placement2D(relPlacement);
        }
      }
    }

    // If there's a parent placement, multiply
    if (relativeToID) {
      // Don't use cache here to avoid double Y-up conversion
      const parentEntity = this.stepFile.entities.get(relativeToID);
      if (parentEntity && parentEntity.type === 'IFCLOCALPLACEMENT') {
        const parentMatrix = this.resolveLocalPlacementRaw(parentEntity);
        return multiplyMatrices(parentMatrix, localMatrix);
      }
    }

    return localMatrix;
  }

  /**
   * Resolve local placement without Y-up conversion (for chain resolution)
   */
  private resolveLocalPlacementRaw(entity: StepEntity): Matrix4x4 {
    const relativeToID = StepParser.getRefId(entity.attributes[0]);
    const relativePlacementID = StepParser.getRefId(entity.attributes[1]);

    let localMatrix = createIdentityMatrix();
    if (relativePlacementID) {
      const relPlacement = this.stepFile.entities.get(relativePlacementID);
      if (relPlacement) {
        if (relPlacement.type === 'IFCAXIS2PLACEMENT3D') {
          localMatrix = this.parseAxis2Placement3D(relPlacement);
        } else if (relPlacement.type === 'IFCAXIS2PLACEMENT2D') {
          localMatrix = this.parseAxis2Placement2D(relPlacement);
        }
      }
    }

    if (relativeToID) {
      const parentEntity = this.stepFile.entities.get(relativeToID);
      if (parentEntity && parentEntity.type === 'IFCLOCALPLACEMENT') {
        const parentMatrix = this.resolveLocalPlacementRaw(parentEntity);
        return multiplyMatrices(parentMatrix, localMatrix);
      }
    }

    return localMatrix;
  }

  /**
   * Parse IfcAxis2Placement3D
   * IfcAxis2Placement3D(Location, Axis, RefDirection)
   */
  parseAxis2Placement3D(entity: StepEntity): Matrix4x4 {
    const placement = this.extractAxis2Placement3D(entity);
    return createMatrixFromPlacement3D(placement);
  }

  /**
   * Extract Axis2Placement3D data
   */
  extractAxis2Placement3D(entity: StepEntity): Axis2Placement3D {
    const locationID = StepParser.getRefId(entity.attributes[0]);
    const axisID = StepParser.getRefId(entity.attributes[1]);
    const refDirID = StepParser.getRefId(entity.attributes[2]);

    let location: Point3D = { x: 0, y: 0, z: 0 };
    let axis: Direction3D | undefined;
    let refDirection: Direction3D | undefined;

    if (locationID) {
      location = this.parseCartesianPoint(locationID);
    }

    if (axisID) {
      axis = this.parseDirection(axisID);
    }

    if (refDirID) {
      refDirection = this.parseDirection(refDirID);
    }

    return { location, axis, refDirection };
  }

  /**
   * Parse IfcAxis2Placement2D (returns 4x4 matrix with Z=0)
   */
  private parseAxis2Placement2D(entity: StepEntity): Matrix4x4 {
    const locationID = StepParser.getRefId(entity.attributes[0]);
    const refDirID = StepParser.getRefId(entity.attributes[1]);

    let location: Point3D = { x: 0, y: 0, z: 0 };
    let refDirection: Direction3D = { x: 1, y: 0, z: 0 };

    if (locationID) {
      const loc2D = this.parseCartesianPoint(locationID);
      location = { x: loc2D.x, y: loc2D.y, z: 0 };
    }

    if (refDirID) {
      const dir2D = this.parseDirection(refDirID);
      refDirection = { x: dir2D.x, y: dir2D.y, z: 0 };
    }

    return createMatrixFromPlacement3D({
      location,
      axis: { x: 0, y: 0, z: 1 },
      refDirection
    });
  }

  /**
   * Parse IfcCartesianTransformationOperator3D
   */
  private parseCartesianTransformationOperator3D(entity: StepEntity): Matrix4x4 {
    // IfcCartesianTransformationOperator3D(Axis1, Axis2, LocalOrigin, Scale, Axis3)
    // Axis1: X direction
    // Axis2: Y direction
    // Axis3: Z direction (if non-uniform)

    const axis1ID = StepParser.getRefId(entity.attributes[0]);
    const axis2ID = StepParser.getRefId(entity.attributes[1]);
    const originID = StepParser.getRefId(entity.attributes[2]);
    const scale = StepParser.getNumber(entity.attributes[3]) ?? 1.0;
    const axis3ID = entity.attributes.length > 4 ? StepParser.getRefId(entity.attributes[4]) : null;

    let origin: Point3D = { x: 0, y: 0, z: 0 };
    let axisX: Direction3D = { x: 1, y: 0, z: 0 };
    let axisY: Direction3D = { x: 0, y: 1, z: 0 };
    let axisZ: Direction3D = { x: 0, y: 0, z: 1 };

    if (originID) {
      origin = this.parseCartesianPoint(originID);
    }

    if (axis1ID) {
      axisX = this.parseDirection(axis1ID);
    }

    if (axis2ID) {
      axisY = this.parseDirection(axis2ID);
    }

    if (axis3ID) {
      axisZ = this.parseDirection(axis3ID);
    }

    // Build matrix with scale
    const matrix = createMatrixFromPlacement3D({
      location: origin,
      axis: axisZ,
      refDirection: axisX
    });

    // Apply uniform scale
    if (Math.abs(scale - 1.0) > 1e-6) {
      matrix[0] *= scale;
      matrix[1] *= scale;
      matrix[2] *= scale;
      matrix[4] *= scale;
      matrix[5] *= scale;
      matrix[6] *= scale;
      matrix[8] *= scale;
      matrix[9] *= scale;
      matrix[10] *= scale;
    }

    return matrix;
  }

  /**
   * Parse IfcCartesianPoint
   */
  parseCartesianPoint(expressID: number): Point3D {
    const entity = this.stepFile.entities.get(expressID);
    if (!entity || entity.type !== 'IFCCARTESIANPOINT') {
      return { x: 0, y: 0, z: 0 };
    }

    const coords = StepParser.getNumberArray(entity.attributes[0]);
    return {
      x: coords[0] ?? 0,
      y: coords[1] ?? 0,
      z: coords[2] ?? 0
    };
  }

  /**
   * Parse IfcDirection
   */
  parseDirection(expressID: number): Direction3D {
    const entity = this.stepFile.entities.get(expressID);
    if (!entity || entity.type !== 'IFCDIRECTION') {
      return { x: 0, y: 0, z: 1 };
    }

    const ratios = StepParser.getNumberArray(entity.attributes[0]);
    return {
      x: ratios[0] ?? 0,
      y: ratios[1] ?? 0,
      z: ratios[2] ?? 0
    };
  }

  /**
   * Parse IfcVector
   */
  parseVector(expressID: number): { direction: Direction3D; magnitude: number } {
    const entity = this.stepFile.entities.get(expressID);
    if (!entity || entity.type !== 'IFCVECTOR') {
      return { direction: { x: 0, y: 0, z: 1 }, magnitude: 1 };
    }

    const dirID = StepParser.getRefId(entity.attributes[0]);
    const magnitude = StepParser.getNumber(entity.attributes[1]) ?? 1;

    let direction: Direction3D = { x: 0, y: 0, z: 1 };
    if (dirID) {
      direction = this.parseDirection(dirID);
    }

    return { direction, magnitude };
  }

  /**
   * Parse a list of IfcCartesianPoint references into Point3D array
   */
  parseCartesianPointList(refs: number[]): Point3D[] {
    return refs.map(id => this.parseCartesianPoint(id));
  }

  /**
   * Get placement for a product (resolves the ObjectPlacement attribute)
   */
  getProductPlacement(placementID: number | undefined): Matrix4x4 {
    if (!placementID) {
      return this.convertToYUp ? this.yUpMatrix : createIdentityMatrix();
    }
    return this.resolvePlacement(placementID);
  }
}
