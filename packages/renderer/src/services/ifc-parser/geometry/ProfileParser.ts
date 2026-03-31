/**
 * Profile Parser
 *
 * Parses IFC profile definitions into 2D point arrays that can be used
 * for extrusion and other solid operations.
 */

import { StepParser } from '../step/StepParser';
import { StepFile, StepEntity, Point2D } from '../types';
import {
  generateCirclePoints,
  generateEllipsePoints,
  generateRectanglePoints
} from '../utils/MathUtils';
import { CIRCLE_SEGMENTS } from '../utils/IfcConstants';

export class ProfileParser {
  private stepFile: StepFile;
  private circleSegments: number;

  constructor(stepFile: StepFile, circleSegments: number = CIRCLE_SEGMENTS.MEDIUM) {
    this.stepFile = stepFile;
    this.circleSegments = circleSegments;
  }

  /**
   * Parse any profile definition into a list of 2D points
   */
  parseProfile(expressID: number): { outer: Point2D[]; holes: Point2D[][] } | null {
    const entity = this.stepFile.entities.get(expressID);
    if (!entity) return null;

    switch (entity.type) {
      case 'IFCRECTANGLEPROFILEDEF':
        return { outer: this.parseRectangleProfile(entity), holes: [] };

      case 'IFCRECTANGLEHOLLOWPROFILEDEF':
        return this.parseRectangleHollowProfile(entity);

      case 'IFCCIRCLEPROFILEDEF':
        return { outer: this.parseCircleProfile(entity), holes: [] };

      case 'IFCCIRCLEHOLLOWPROFILEDEF':
        return this.parseCircleHollowProfile(entity);

      case 'IFCELLIPSEPROFILEDEF':
        return { outer: this.parseEllipseProfile(entity), holes: [] };

      case 'IFCISHAPEPROFILEDEF':
        return { outer: this.parseIShapeProfile(entity), holes: [] };

      case 'IFCLSHAPEPROFILEDEF':
        return { outer: this.parseLShapeProfile(entity), holes: [] };

      case 'IFCTSHAPEPROFILEDEF':
        return { outer: this.parseTShapeProfile(entity), holes: [] };

      case 'IFCUSHAPEPROFILEDEF':
        return { outer: this.parseUShapeProfile(entity), holes: [] };

      case 'IFCCSHAPEPROFILEDEF':
        return { outer: this.parseCShapeProfile(entity), holes: [] };

      case 'IFCTRAPEZIUMPROFILEDEF':
        return { outer: this.parseTrapeziumProfile(entity), holes: [] };

      case 'IFCARBITRARYCLOSEDPROFILEDEF':
        return { outer: this.parseArbitraryClosedProfile(entity), holes: [] };

      case 'IFCARBITRARYPROFILEDEFWITHVOIDS':
        return this.parseArbitraryProfileWithVoids(entity);

      case 'IFCCOMPOSITEPROFILEDEF':
        return this.parseCompositeProfile(entity);

      case 'IFCDERIVEDPROFILEDEF':
        return this.parseDerivedProfile(entity);

      default:
        console.warn(`Unsupported profile type: ${entity.type}`);
        return null;
    }
  }

  /**
   * Parse position from a profile (Axis2Placement2D)
   */
  private parsePosition(positionID: number | null): { x: number; y: number; angle: number } {
    if (!positionID) {
      return { x: 0, y: 0, angle: 0 };
    }

    const entity = this.stepFile.entities.get(positionID);
    if (!entity || entity.type !== 'IFCAXIS2PLACEMENT2D') {
      return { x: 0, y: 0, angle: 0 };
    }

    // IfcAxis2Placement2D(Location, RefDirection)
    const locationID = StepParser.getRefId(entity.attributes[0]);
    const refDirID = StepParser.getRefId(entity.attributes[1]);

    let x = 0, y = 0, angle = 0;

    if (locationID) {
      const locEntity = this.stepFile.entities.get(locationID);
      if (locEntity && locEntity.type === 'IFCCARTESIANPOINT') {
        const coords = StepParser.getNumberArray(locEntity.attributes[0]);
        x = coords[0] ?? 0;
        y = coords[1] ?? 0;
      }
    }

    if (refDirID) {
      const dirEntity = this.stepFile.entities.get(refDirID);
      if (dirEntity && dirEntity.type === 'IFCDIRECTION') {
        const ratios = StepParser.getNumberArray(dirEntity.attributes[0]);
        angle = Math.atan2(ratios[1] ?? 0, ratios[0] ?? 1);
      }
    }

    return { x, y, angle };
  }

  /**
   * Transform points by position
   */
  private transformPoints(points: Point2D[], pos: { x: number; y: number; angle: number }): Point2D[] {
    if (pos.x === 0 && pos.y === 0 && pos.angle === 0) {
      return points;
    }

    const cos = Math.cos(pos.angle);
    const sin = Math.sin(pos.angle);

    return points.map(p => ({
      x: p.x * cos - p.y * sin + pos.x,
      y: p.x * sin + p.y * cos + pos.y
    }));
  }

  /**
   * Parse IfcRectangleProfileDef
   * (ProfileType, ProfileName, Position, XDim, YDim)
   */
  private parseRectangleProfile(entity: StepEntity): Point2D[] {
    const positionID = StepParser.getRefId(entity.attributes[2]);
    const xDim = StepParser.getNumber(entity.attributes[3]) ?? 1;
    const yDim = StepParser.getNumber(entity.attributes[4]) ?? 1;

    const pos = this.parsePosition(positionID);
    const points = generateRectanglePoints(xDim, yDim);

    return this.transformPoints(points, pos);
  }

  /**
   * Parse IfcRectangleHollowProfileDef
   * (ProfileType, ProfileName, Position, XDim, YDim, WallThickness, InnerFilletRadius, OuterFilletRadius)
   */
  private parseRectangleHollowProfile(entity: StepEntity): { outer: Point2D[]; holes: Point2D[][] } {
    const positionID = StepParser.getRefId(entity.attributes[2]);
    const xDim = StepParser.getNumber(entity.attributes[3]) ?? 1;
    const yDim = StepParser.getNumber(entity.attributes[4]) ?? 1;
    const wallThickness = StepParser.getNumber(entity.attributes[5]) ?? 0.1;

    const pos = this.parsePosition(positionID);

    const outer = this.transformPoints(generateRectanglePoints(xDim, yDim), pos);
    const innerWidth = xDim - 2 * wallThickness;
    const innerHeight = yDim - 2 * wallThickness;

    if (innerWidth > 0 && innerHeight > 0) {
      const hole = this.transformPoints(generateRectanglePoints(innerWidth, innerHeight), pos);
      return { outer, holes: [hole] };
    }

    return { outer, holes: [] };
  }

  /**
   * Parse IfcCircleProfileDef
   * (ProfileType, ProfileName, Position, Radius)
   */
  private parseCircleProfile(entity: StepEntity): Point2D[] {
    const positionID = StepParser.getRefId(entity.attributes[2]);
    const radius = StepParser.getNumber(entity.attributes[3]) ?? 1;

    const pos = this.parsePosition(positionID);
    const points = generateCirclePoints(radius, this.circleSegments);

    return this.transformPoints(points, pos);
  }

  /**
   * Parse IfcCircleHollowProfileDef
   * (ProfileType, ProfileName, Position, Radius, WallThickness)
   */
  private parseCircleHollowProfile(entity: StepEntity): { outer: Point2D[]; holes: Point2D[][] } {
    const positionID = StepParser.getRefId(entity.attributes[2]);
    const radius = StepParser.getNumber(entity.attributes[3]) ?? 1;
    const wallThickness = StepParser.getNumber(entity.attributes[4]) ?? 0.1;

    const pos = this.parsePosition(positionID);

    const outer = this.transformPoints(
      generateCirclePoints(radius, this.circleSegments),
      pos
    );

    const innerRadius = radius - wallThickness;
    if (innerRadius > 0) {
      const hole = this.transformPoints(
        generateCirclePoints(innerRadius, this.circleSegments),
        pos
      );
      return { outer, holes: [hole] };
    }

    return { outer, holes: [] };
  }

  /**
   * Parse IfcEllipseProfileDef
   * (ProfileType, ProfileName, Position, SemiAxis1, SemiAxis2)
   */
  private parseEllipseProfile(entity: StepEntity): Point2D[] {
    const positionID = StepParser.getRefId(entity.attributes[2]);
    const semiAxis1 = StepParser.getNumber(entity.attributes[3]) ?? 1;
    const semiAxis2 = StepParser.getNumber(entity.attributes[4]) ?? 0.5;

    const pos = this.parsePosition(positionID);
    const points = generateEllipsePoints(semiAxis1, semiAxis2, this.circleSegments);

    return this.transformPoints(points, pos);
  }

  /**
   * Parse IfcIShapeProfileDef
   * (ProfileType, ProfileName, Position, OverallWidth, OverallDepth, WebThickness, FlangeThickness, FilletRadius)
   */
  private parseIShapeProfile(entity: StepEntity): Point2D[] {
    const positionID = StepParser.getRefId(entity.attributes[2]);
    const overallWidth = StepParser.getNumber(entity.attributes[3]) ?? 1;
    const overallDepth = StepParser.getNumber(entity.attributes[4]) ?? 1;
    const webThickness = StepParser.getNumber(entity.attributes[5]) ?? 0.1;
    const flangeThickness = StepParser.getNumber(entity.attributes[6]) ?? 0.1;

    const pos = this.parsePosition(positionID);

    const hw = overallWidth / 2;
    const hd = overallDepth / 2;
    const hweb = webThickness / 2;

    // I-shape profile (16 points)
    const points: Point2D[] = [
      // Bottom flange (left to right)
      { x: -hw, y: -hd },
      { x: hw, y: -hd },
      { x: hw, y: -hd + flangeThickness },
      // Right side web bottom
      { x: hweb, y: -hd + flangeThickness },
      { x: hweb, y: hd - flangeThickness },
      // Top flange (right to left)
      { x: hw, y: hd - flangeThickness },
      { x: hw, y: hd },
      { x: -hw, y: hd },
      { x: -hw, y: hd - flangeThickness },
      // Left side web top
      { x: -hweb, y: hd - flangeThickness },
      { x: -hweb, y: -hd + flangeThickness },
      // Back to bottom flange
      { x: -hw, y: -hd + flangeThickness }
    ];

    return this.transformPoints(points, pos);
  }

  /**
   * Parse IfcLShapeProfileDef
   * (ProfileType, ProfileName, Position, Depth, Width, Thickness, FilletRadius, EdgeRadius, LegSlope)
   */
  private parseLShapeProfile(entity: StepEntity): Point2D[] {
    const positionID = StepParser.getRefId(entity.attributes[2]);
    const depth = StepParser.getNumber(entity.attributes[3]) ?? 1;
    const width = StepParser.getNumber(entity.attributes[4]) ?? 1;
    const thickness = StepParser.getNumber(entity.attributes[5]) ?? 0.1;

    const pos = this.parsePosition(positionID);

    // L-shape centered at centroid (approximate)
    const cx = (width - thickness / 2) / 2;
    const cy = (depth - thickness / 2) / 2;

    const points: Point2D[] = [
      { x: -cx, y: -cy },
      { x: -cx + width, y: -cy },
      { x: -cx + width, y: -cy + thickness },
      { x: -cx + thickness, y: -cy + thickness },
      { x: -cx + thickness, y: -cy + depth },
      { x: -cx, y: -cy + depth }
    ];

    return this.transformPoints(points, pos);
  }

  /**
   * Parse IfcTShapeProfileDef
   */
  private parseTShapeProfile(entity: StepEntity): Point2D[] {
    const positionID = StepParser.getRefId(entity.attributes[2]);
    const depth = StepParser.getNumber(entity.attributes[3]) ?? 1;
    const flangeWidth = StepParser.getNumber(entity.attributes[4]) ?? 1;
    const webThickness = StepParser.getNumber(entity.attributes[5]) ?? 0.1;
    const flangeThickness = StepParser.getNumber(entity.attributes[6]) ?? 0.1;

    const pos = this.parsePosition(positionID);

    const hw = flangeWidth / 2;
    const hweb = webThickness / 2;
    const hd = depth / 2;

    const points: Point2D[] = [
      { x: -hweb, y: -hd },
      { x: hweb, y: -hd },
      { x: hweb, y: hd - flangeThickness },
      { x: hw, y: hd - flangeThickness },
      { x: hw, y: hd },
      { x: -hw, y: hd },
      { x: -hw, y: hd - flangeThickness },
      { x: -hweb, y: hd - flangeThickness }
    ];

    return this.transformPoints(points, pos);
  }

  /**
   * Parse IfcUShapeProfileDef
   */
  private parseUShapeProfile(entity: StepEntity): Point2D[] {
    const positionID = StepParser.getRefId(entity.attributes[2]);
    const depth = StepParser.getNumber(entity.attributes[3]) ?? 1;
    const flangeWidth = StepParser.getNumber(entity.attributes[4]) ?? 0.5;
    const webThickness = StepParser.getNumber(entity.attributes[5]) ?? 0.1;
    const flangeThickness = StepParser.getNumber(entity.attributes[6]) ?? 0.1;

    const pos = this.parsePosition(positionID);

    const hd = depth / 2;
    const hw = flangeWidth;

    const points: Point2D[] = [
      { x: 0, y: -hd },
      { x: hw, y: -hd },
      { x: hw, y: hd },
      { x: hw - flangeThickness, y: hd },
      { x: hw - flangeThickness, y: -hd + webThickness },
      { x: webThickness, y: -hd + webThickness },
      { x: webThickness, y: hd },
      { x: 0, y: hd }
    ];

    return this.transformPoints(points, pos);
  }

  /**
   * Parse IfcCShapeProfileDef
   */
  private parseCShapeProfile(entity: StepEntity): Point2D[] {
    const positionID = StepParser.getRefId(entity.attributes[2]);
    const depth = StepParser.getNumber(entity.attributes[3]) ?? 1;
    const width = StepParser.getNumber(entity.attributes[4]) ?? 0.5;
    const wallThickness = StepParser.getNumber(entity.attributes[5]) ?? 0.1;
    const girth = StepParser.getNumber(entity.attributes[6]) ?? 0.15;

    const pos = this.parsePosition(positionID);

    const hd = depth / 2;

    const points: Point2D[] = [
      { x: 0, y: -hd },
      { x: width, y: -hd },
      { x: width, y: -hd + girth },
      { x: wallThickness, y: -hd + girth },
      { x: wallThickness, y: hd - girth },
      { x: width, y: hd - girth },
      { x: width, y: hd },
      { x: 0, y: hd }
    ];

    return this.transformPoints(points, pos);
  }

  /**
   * Parse IfcTrapeziumProfileDef
   * (ProfileType, ProfileName, Position, BottomXDim, TopXDim, YDim, TopXOffset)
   */
  private parseTrapeziumProfile(entity: StepEntity): Point2D[] {
    const positionID = StepParser.getRefId(entity.attributes[2]);
    const bottomXDim = StepParser.getNumber(entity.attributes[3]) ?? 1;
    const topXDim = StepParser.getNumber(entity.attributes[4]) ?? 0.5;
    const yDim = StepParser.getNumber(entity.attributes[5]) ?? 1;
    const topXOffset = StepParser.getNumber(entity.attributes[6]) ?? 0;

    const pos = this.parsePosition(positionID);

    const hBot = bottomXDim / 2;
    const hy = yDim / 2;

    const points: Point2D[] = [
      { x: -hBot, y: -hy },
      { x: hBot, y: -hy },
      { x: -hBot + topXOffset + topXDim, y: hy },
      { x: -hBot + topXOffset, y: hy }
    ];

    return this.transformPoints(points, pos);
  }

  /**
   * Parse IfcArbitraryClosedProfileDef
   * (ProfileType, ProfileName, OuterCurve)
   */
  private parseArbitraryClosedProfile(entity: StepEntity): Point2D[] {
    const curveID = StepParser.getRefId(entity.attributes[2]);
    if (!curveID) return [];

    return this.parseCurve2D(curveID);
  }

  /**
   * Parse IfcArbitraryProfileDefWithVoids
   * (ProfileType, ProfileName, OuterCurve, InnerCurves)
   */
  private parseArbitraryProfileWithVoids(entity: StepEntity): { outer: Point2D[]; holes: Point2D[][] } {
    const outerCurveID = StepParser.getRefId(entity.attributes[2]);
    const innerCurveIDs = StepParser.getRefIdArray(entity.attributes[3]);

    const outer = outerCurveID ? this.parseCurve2D(outerCurveID) : [];
    const holes = innerCurveIDs.map(id => this.parseCurve2D(id));

    return { outer, holes };
  }

  /**
   * Parse IfcCompositeProfileDef
   * (ProfileType, ProfileName, Profiles, Label)
   */
  private parseCompositeProfile(entity: StepEntity): { outer: Point2D[]; holes: Point2D[][] } {
    const profileIDs = StepParser.getRefIdArray(entity.attributes[2]);

    // Combine all profiles - first is outer, rest are holes
    const profiles = profileIDs.map(id => this.parseProfile(id)).filter(p => p !== null);

    if (profiles.length === 0) {
      return { outer: [], holes: [] };
    }

    // Simple approach: use first profile's outer as the outer, merge all holes
    const outer = profiles[0]!.outer;
    const holes: Point2D[][] = [];

    for (const profile of profiles) {
      if (profile) {
        holes.push(...profile.holes);
      }
    }

    return { outer, holes };
  }

  /**
   * Parse IfcDerivedProfileDef
   * (ProfileType, ProfileName, ParentProfile, Operator, Label)
   */
  private parseDerivedProfile(entity: StepEntity): { outer: Point2D[]; holes: Point2D[][] } | null {
    const parentID = StepParser.getRefId(entity.attributes[2]);
    const operatorID = StepParser.getRefId(entity.attributes[3]);

    if (!parentID) return null;

    const parent = this.parseProfile(parentID);
    if (!parent) return null;

    if (!operatorID) return parent;

    // Apply transformation operator
    const transform = this.parseCartesianTransformOperator2D(operatorID);
    if (!transform) return parent;

    return {
      outer: this.transformPoints2D(parent.outer, transform),
      holes: parent.holes.map(h => this.transformPoints2D(h, transform))
    };
  }

  /**
   * Parse IfcCartesianTransformOperator2D
   */
  private parseCartesianTransformOperator2D(expressID: number): { scale: number; angle: number; dx: number; dy: number } | null {
    const entity = this.stepFile.entities.get(expressID);
    if (!entity) return null;

    // IfcCartesianTransformationOperator2D(Axis1, Axis2, LocalOrigin, Scale)
    const axis1ID = StepParser.getRefId(entity.attributes[0]);
    const originID = StepParser.getRefId(entity.attributes[2]);
    const scale = StepParser.getNumber(entity.attributes[3]) ?? 1;

    let angle = 0;
    let dx = 0, dy = 0;

    if (axis1ID) {
      const dirEntity = this.stepFile.entities.get(axis1ID);
      if (dirEntity && dirEntity.type === 'IFCDIRECTION') {
        const ratios = StepParser.getNumberArray(dirEntity.attributes[0]);
        angle = Math.atan2(ratios[1] ?? 0, ratios[0] ?? 1);
      }
    }

    if (originID) {
      const locEntity = this.stepFile.entities.get(originID);
      if (locEntity && locEntity.type === 'IFCCARTESIANPOINT') {
        const coords = StepParser.getNumberArray(locEntity.attributes[0]);
        dx = coords[0] ?? 0;
        dy = coords[1] ?? 0;
      }
    }

    return { scale, angle, dx, dy };
  }

  /**
   * Transform points with scale, rotation, translation
   */
  private transformPoints2D(points: Point2D[], t: { scale: number; angle: number; dx: number; dy: number }): Point2D[] {
    const cos = Math.cos(t.angle);
    const sin = Math.sin(t.angle);

    return points.map(p => ({
      x: (p.x * cos - p.y * sin) * t.scale + t.dx,
      y: (p.x * sin + p.y * cos) * t.scale + t.dy
    }));
  }

  /**
   * Parse a 2D curve into points
   */
  parseCurve2D(expressID: number): Point2D[] {
    const entity = this.stepFile.entities.get(expressID);
    if (!entity) return [];

    switch (entity.type) {
      case 'IFCPOLYLINE':
        return this.parsePolyline2D(entity);

      case 'IFCCOMPOSITECURVE':
        return this.parseCompositeCurve2D(entity);

      case 'IFCTRIMMEDCURVE':
        return this.parseTrimmedCurve2D(entity);

      case 'IFCINDEXEDPOLYCURVE':
        return this.parseIndexedPolyCurve2D(entity);

      case 'IFCCIRCLE':
        return this.parseCircleCurve2D(entity);

      default:
        console.warn(`Unsupported 2D curve type: ${entity.type}`);
        return [];
    }
  }

  /**
   * Parse IfcPolyline
   * (Points)
   */
  private parsePolyline2D(entity: StepEntity): Point2D[] {
    const pointIDs = StepParser.getRefIdArray(entity.attributes[0]);
    return pointIDs.map(id => {
      const ptEntity = this.stepFile.entities.get(id);
      if (!ptEntity || ptEntity.type !== 'IFCCARTESIANPOINT') {
        return { x: 0, y: 0 };
      }
      const coords = StepParser.getNumberArray(ptEntity.attributes[0]);
      return { x: coords[0] ?? 0, y: coords[1] ?? 0 };
    });
  }

  /**
   * Parse IfcCompositeCurve
   * (Segments, SelfIntersect)
   */
  private parseCompositeCurve2D(entity: StepEntity): Point2D[] {
    const segmentIDs = StepParser.getRefIdArray(entity.attributes[0]);
    const points: Point2D[] = [];

    for (const segID of segmentIDs) {
      const segEntity = this.stepFile.entities.get(segID);
      if (!segEntity || segEntity.type !== 'IFCCOMPOSITECURVESEGMENT') continue;

      // IfcCompositeCurveSegment(Transition, SameSense, ParentCurve)
      const curveID = StepParser.getRefId(segEntity.attributes[2]);
      if (!curveID) continue;

      const curvePoints = this.parseCurve2D(curveID);

      // Check SameSense
      const sameSense = segEntity.attributes[1];
      if (sameSense === false) {
        curvePoints.reverse();
      }

      // Add points, avoiding duplicates at segment junctions
      for (let i = 0; i < curvePoints.length; i++) {
        if (points.length === 0 || i > 0) {
          points.push(curvePoints[i]);
        }
      }
    }

    return points;
  }

  /**
   * Parse IfcTrimmedCurve (simplified - returns endpoints or arc approximation)
   */
  private parseTrimmedCurve2D(entity: StepEntity): Point2D[] {
    // IfcTrimmedCurve(BasisCurve, Trim1, Trim2, SenseAgreement, MasterRepresentation)
    const basisCurveID = StepParser.getRefId(entity.attributes[0]);
    if (!basisCurveID) return [];

    const basisCurve = this.stepFile.entities.get(basisCurveID);
    if (!basisCurve) return [];

    if (basisCurve.type === 'IFCCIRCLE' || basisCurve.type === 'IFCELLIPSE') {
      // Parse as arc
      return this.parseArc2D(entity, basisCurve);
    }

    // For lines and other curves, just get the trim points
    const trim1 = entity.attributes[1];
    const trim2 = entity.attributes[2];

    const points: Point2D[] = [];

    // Try to extract Cartesian points from trim values
    if (Array.isArray(trim1)) {
      for (const t of trim1) {
        const ptID = StepParser.getRefId(t);
        if (ptID) {
          const pt = this.parsePoint2D(ptID);
          if (pt) points.push(pt);
        }
      }
    }

    if (Array.isArray(trim2)) {
      for (const t of trim2) {
        const ptID = StepParser.getRefId(t);
        if (ptID) {
          const pt = this.parsePoint2D(ptID);
          if (pt) points.push(pt);
        }
      }
    }

    return points;
  }

  /**
   * Parse arc from trimmed curve
   */
  private parseArc2D(trimmedEntity: StepEntity, basisCurve: StepEntity): Point2D[] {
    // Get circle/ellipse parameters
    const positionID = StepParser.getRefId(basisCurve.attributes[0]);
    const radius = StepParser.getNumber(basisCurve.attributes[1]) ?? 1;

    const pos = this.parsePosition(positionID);

    // Get trim parameters
    const trim1 = trimmedEntity.attributes[1];
    const trim2 = trimmedEntity.attributes[2];
    const senseAgreement = trimmedEntity.attributes[3] !== false;

    // Try to get angles from trim values
    let startAngle = 0;
    let endAngle = Math.PI * 2;

    if (Array.isArray(trim1) && trim1.length > 0) {
      const angle = this.extractTrimAngle(trim1);
      if (angle !== null) startAngle = angle;
    }

    if (Array.isArray(trim2) && trim2.length > 0) {
      const angle = this.extractTrimAngle(trim2);
      if (angle !== null) endAngle = angle;
    }

    // Generate arc points
    const points: Point2D[] = [];
    let deltaAngle = endAngle - startAngle;

    if (!senseAgreement) {
      deltaAngle = -deltaAngle;
    }

    const segments = Math.max(8, Math.ceil(Math.abs(deltaAngle) / (Math.PI / 16)));

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = startAngle + deltaAngle * t;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      points.push({ x, y });
    }

    return this.transformPoints(points, pos);
  }

  /**
   * Extract angle from trim value
   */
  private extractTrimAngle(trimValue: any[]): number | null {
    for (const t of trimValue) {
      // Check for parameter value
      if (typeof t === 'number') {
        return t * Math.PI / 180; // Assume degrees
      }
      // Check for typed value
      if (StepParser.isTypedValue(t)) {
        const inner = StepParser.getNumber(t.value);
        if (inner !== null) {
          return inner * Math.PI / 180;
        }
      }
    }
    return null;
  }

  /**
   * Parse IfcIndexedPolyCurve (IFC4)
   */
  private parseIndexedPolyCurve2D(entity: StepEntity): Point2D[] {
    // IfcIndexedPolyCurve(Points, Segments, SelfIntersect)
    const pointsID = StepParser.getRefId(entity.attributes[0]);
    if (!pointsID) return [];

    const pointsEntity = this.stepFile.entities.get(pointsID);
    if (!pointsEntity) return [];

    // IfcCartesianPointList2D(CoordList)
    if (pointsEntity.type === 'IFCCARTESIANPOINTLIST2D') {
      const coordList = StepParser.getArray(pointsEntity.attributes[0]);
      return coordList.map(coords => {
        const arr = StepParser.getNumberArray(coords);
        return { x: arr[0] ?? 0, y: arr[1] ?? 0 };
      });
    }

    return [];
  }

  /**
   * Parse IfcCircle as closed curve
   */
  private parseCircleCurve2D(entity: StepEntity): Point2D[] {
    const positionID = StepParser.getRefId(entity.attributes[0]);
    const radius = StepParser.getNumber(entity.attributes[1]) ?? 1;

    const pos = this.parsePosition(positionID);
    const points = generateCirclePoints(radius, this.circleSegments);

    return this.transformPoints(points, pos);
  }

  /**
   * Parse a single 2D point
   */
  private parsePoint2D(expressID: number): Point2D | null {
    const entity = this.stepFile.entities.get(expressID);
    if (!entity || entity.type !== 'IFCCARTESIANPOINT') return null;

    const coords = StepParser.getNumberArray(entity.attributes[0]);
    return { x: coords[0] ?? 0, y: coords[1] ?? 0 };
  }
}
