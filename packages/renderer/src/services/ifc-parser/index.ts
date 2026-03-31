/**
 * IFC Parser Module
 *
 * A custom IFC parser that provides full control over IFC file parsing
 * and geometry generation. Designed as a replacement/alternative to
 * web-ifc and @ifc-lite/wasm.
 *
 * @example
 * ```typescript
 * import { CustomIfcParser } from './services/ifc-parser';
 *
 * const parser = new CustomIfcParser();
 * await parser.initialize();
 *
 * const model = await parser.loadIFC(buffer, scene, filePath, (progress) => {
 *   console.log(`${progress.stage}: ${progress.current}/${progress.total}`);
 * });
 * ```
 */

// Main parser class
export { CustomIfcParser, customIfcParser } from './CustomIfcParser';
export type { CustomIfcParserOptions } from './CustomIfcParser';

// Types
export * from './types';

// STEP parser components
export { StepParser } from './step/StepParser';
export { StepTokenizer } from './step/StepTokenizer';
export { TokenType } from './step/types';
export type { Token } from './step/types';

// Schema interpreter
export { IfcSchemaInterpreter } from './schema/IfcSchemaInterpreter';
export {
  IFC_PRODUCT_TYPES,
  IFC_GEOMETRY_TYPES,
  IFC_PROFILE_TYPES
} from './schema/types';
export type {
  IfcProductType,
  IfcGeometryTypeName
} from './schema/types';

// Geometry components
export { GeometryInterpreter } from './geometry/GeometryInterpreter';
export type { GeometryResult } from './geometry/GeometryInterpreter';
export { PlacementResolver } from './geometry/PlacementResolver';
export { ProfileParser } from './geometry/ProfileParser';

// Geometry builders
export { ExtrusionBuilder } from './geometry/builders/ExtrusionBuilder';
export type { ExtrusionResult } from './geometry/builders/ExtrusionBuilder';
export { BooleanBuilder } from './geometry/builders/BooleanBuilder';
export type { BooleanResult, GeometryBuilder } from './geometry/builders/BooleanBuilder';
export { BrepBuilder } from './geometry/builders/BrepBuilder';
export type { BrepResult } from './geometry/builders/BrepBuilder';
export { SweepBuilder } from './geometry/builders/SweepBuilder';
export type { SweepResult } from './geometry/builders/SweepBuilder';

// Material and mesh
export { MaterialParser } from './material/MaterialParser';
export { MeshGenerator } from './mesh/MeshGenerator';
export type { MeshGeneratorOptions } from './mesh/MeshGenerator';

// Utilities
export * from './utils/MathUtils';
export * from './utils/IfcConstants';
