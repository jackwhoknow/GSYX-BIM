/**
 * IFC Parser - Core Type Definitions
 *
 * This module defines the core types used throughout the custom IFC parser.
 */

// =============================================================================
// STEP File Types
// =============================================================================

/**
 * Represents a parsed STEP entity
 */
export interface StepEntity {
  id: number;           // EXPRESS ID (e.g., #123 -> 123)
  type: string;         // Entity type in uppercase (e.g., "IFCWALL")
  attributes: StepValue[];  // Attribute list
}

/**
 * STEP attribute value types
 */
export type StepValue =
  | null                    // $ (undefined/null)
  | '*'                     // Derived value
  | number                  // Numeric
  | string                  // String literal
  | boolean                 // .T. or .F.
  | StepEnum                // Enumeration (.ENUM.)
  | StepReference           // Entity reference (#123)
  | StepValue[]             // List
  | StepTypedValue;         // Typed value (TYPE(...))

/**
 * STEP enumeration value
 */
export interface StepEnum {
  type: 'enum';
  value: string;
}

/**
 * STEP entity reference
 */
export interface StepReference {
  type: 'ref';
  id: number;
}

/**
 * STEP typed value (e.g., IFCLABEL('text'))
 */
export interface StepTypedValue {
  type: 'typed';
  typeName: string;
  value: StepValue;
}

/**
 * Parsed STEP file structure
 */
export interface StepFile {
  header: StepHeader;
  schema: string;                     // "IFC4" | "IFC2X3" | etc.
  entities: Map<number, StepEntity>;  // expressID -> Entity
  typeIndex: Map<string, number[]>;   // type -> expressIDs
}

/**
 * STEP file header information
 */
export interface StepHeader {
  fileDescription?: string[];
  fileName?: string;
  fileSchema?: string[];
  author?: string;
  organization?: string;
  timestamp?: string;
  application?: string;
}

// =============================================================================
// IFC Schema Types
// =============================================================================

/**
 * IFC spatial structure hierarchy
 */
export interface IfcSpatialStructure {
  project?: IfcProjectInfo;
  sites: IfcSiteInfo[];
  buildings: IfcBuildingInfo[];
  storeys: IfcStoreyInfo[];
}

export interface IfcProjectInfo {
  expressID: number;
  globalId: string;
  name?: string;
  description?: string;
  longName?: string;
}

export interface IfcSiteInfo {
  expressID: number;
  globalId: string;
  name?: string;
  description?: string;
  refLatitude?: number[];
  refLongitude?: number[];
  refElevation?: number;
}

export interface IfcBuildingInfo {
  expressID: number;
  globalId: string;
  name?: string;
  description?: string;
  elevationOfRefHeight?: number;
}

export interface IfcStoreyInfo {
  expressID: number;
  globalId: string;
  name?: string;
  description?: string;
  elevation?: number;
  buildingExpressID?: number;
}

/**
 * IFC product (element) with geometry reference
 */
export interface IfcProductInfo {
  expressID: number;
  type: string;           // e.g., "IFCWALL", "IFCSLAB"
  globalId: string;
  name?: string;
  description?: string;
  objectPlacementID?: number;
  representationID?: number;
  storeyExpressID?: number;
}

/**
 * IFC shape representation
 */
export interface IfcShapeRepresentation {
  expressID: number;
  contextID?: number;
  identifier?: string;      // e.g., "Body", "Axis", "FootPrint"
  type?: string;            // e.g., "SweptSolid", "Brep", "Clipping"
  items: number[];          // expressIDs of representation items
}

/**
 * IFC geometry types we support
 */
export type IfcGeometryType =
  | 'IFCEXTRUDEDAREASOLID'
  | 'IFCBOOLEANCLIPPINGRESULT'
  | 'IFCBOOLEANRESULT'
  | 'IFCFACETEDBREP'
  | 'IFCTRIANGULATEDFACESET'
  | 'IFCPOLYGONALFACESET'
  | 'IFCSWEPTDISKSOLD'
  | 'IFCREVOLVEDAREASOLID'
  | 'IFCMAPPEDITEM'
  | 'IFCSHELLBASEDSURFACEMODEL'
  | 'UNKNOWN';

// =============================================================================
// Geometry Types
// =============================================================================

/**
 * 2D point
 */
export interface Point2D {
  x: number;
  y: number;
}

/**
 * 3D point
 */
export interface Point3D {
  x: number;
  y: number;
  z: number;
}

/**
 * Direction vector
 */
export interface Direction3D {
  x: number;
  y: number;
  z: number;
}

/**
 * 4x4 transformation matrix (column-major for Babylon.js)
 */
export type Matrix4x4 = Float32Array;

/**
 * Axis2Placement3D - defines a coordinate system
 */
export interface Axis2Placement3D {
  location: Point3D;
  axis?: Direction3D;       // Z axis (default: 0,0,1)
  refDirection?: Direction3D; // X axis (default: 1,0,0)
}

/**
 * Axis2Placement2D - defines a 2D coordinate system
 */
export interface Axis2Placement2D {
  location: Point2D;
  refDirection?: { x: number; y: number };
}

/**
 * Profile (2D cross-section) definition
 */
export interface ProfileDef {
  type: ProfileType;
  position?: Axis2Placement2D;
  // Type-specific parameters stored in extended interfaces
}

export type ProfileType =
  | 'rectangle'
  | 'circle'
  | 'ellipse'
  | 'i-shape'
  | 'l-shape'
  | 't-shape'
  | 'c-shape'
  | 'u-shape'
  | 'arbitrary'
  | 'arbitrary-with-voids'
  | 'composite'
  | 'derived';

export interface RectangleProfile extends ProfileDef {
  type: 'rectangle';
  xDim: number;
  yDim: number;
}

export interface CircleProfile extends ProfileDef {
  type: 'circle';
  radius: number;
}

export interface EllipseProfile extends ProfileDef {
  type: 'ellipse';
  semiAxis1: number;
  semiAxis2: number;
}

export interface IShapeProfile extends ProfileDef {
  type: 'i-shape';
  overallWidth: number;
  overallDepth: number;
  webThickness: number;
  flangeThickness: number;
  filletRadius?: number;
}

export interface LShapeProfile extends ProfileDef {
  type: 'l-shape';
  depth: number;
  width: number;
  thickness: number;
  filletRadius?: number;
  edgeRadius?: number;
  legSlope?: number;
}

export interface ArbitraryProfile extends ProfileDef {
  type: 'arbitrary';
  outerCurve: Point2D[];
}

export interface ArbitraryProfileWithVoids extends ProfileDef {
  type: 'arbitrary-with-voids';
  outerCurve: Point2D[];
  innerCurves: Point2D[][];
}

export interface CompositeProfile extends ProfileDef {
  type: 'composite';
  profiles: ProfileDef[];
}

/**
 * Extrusion geometry parameters
 */
export interface ExtrusionParams {
  profile: ProfileDef;
  position?: Axis2Placement3D;
  direction: Direction3D;
  depth: number;
}

/**
 * Boolean operation parameters
 */
export interface BooleanParams {
  operator: 'UNION' | 'INTERSECTION' | 'DIFFERENCE';
  firstOperandID: number;
  secondOperandID: number;
}

/**
 * Brep (Boundary Representation) face
 */
export interface BrepFace {
  outerBound: Point3D[];
  innerBounds?: Point3D[][];
  normal?: Direction3D;
}

/**
 * Generated mesh data
 */
export interface MeshData {
  positions: Float32Array;
  indices: Uint32Array;
  normals?: Float32Array;
  uvs?: Float32Array;
}

// =============================================================================
// Material Types
// =============================================================================

/**
 * IFC surface style/material
 */
export interface IfcMaterial {
  name?: string;
  surfaceColor?: { r: number; g: number; b: number };
  transparency?: number;
  reflectance?: number;
  roughness?: number;
}

// =============================================================================
// Parser Progress/Callback Types
// =============================================================================

export interface ParseProgress {
  stage: 'tokenizing' | 'parsing' | 'schema' | 'geometry' | 'meshing' | 'complete';
  current: number;
  total: number;
  message: string;
}

export type ProgressCallback = (progress: ParseProgress) => void;

// =============================================================================
// Parser Result Types
// =============================================================================

export interface ParsedElement {
  expressID: number;
  type: string;
  name?: string;
  description?: string;
  globalId?: string;
  mesh?: MeshData;
  transform?: Matrix4x4;
  material?: IfcMaterial;
  properties?: Record<string, unknown>;
}

export interface ParseResult {
  success: boolean;
  schema: string;
  metadata: {
    projectName?: string;
    projectDescription?: string;
    author?: string;
    organization?: string;
    creationDate?: string;
  };
  elements: ParsedElement[];
  spatialStructure?: IfcSpatialStructure;
  warnings: string[];
  errors: string[];
  stats: {
    totalEntities: number;
    totalProducts: number;
    parsedGeometries: number;
    failedGeometries: number;
    parseTimeMs: number;
  };
}
