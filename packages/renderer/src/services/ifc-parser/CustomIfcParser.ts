/**
 * Custom IFC Parser
 *
 * Main entry point for the custom IFC parser.
 * Provides a complete solution for parsing IFC files and creating Babylon.js meshes.
 */

import * as BABYLON from '@babylonjs/core';
import { v4 as uuidv4 } from 'uuid';

import { StepParser } from './step/StepParser';
import { IfcSchemaInterpreter } from './schema/IfcSchemaInterpreter';
import { GeometryInterpreter } from './geometry/GeometryInterpreter';
import { MaterialParser } from './material/MaterialParser';
import { MeshGenerator } from './mesh/MeshGenerator';
import { initManifold, getManifold } from '../manifold/ManifoldLoader';
import {
  StepFile,
  ParseResult,
  ParsedElement,
  ProgressCallback,
  MeshData,
  IfcMaterial
} from './types';
import type { ExtractedProduct } from './schema/types';

// Re-export types used by consumers
export type { LoadProgress, ProgressCallback } from '../BabylonIFCLoader';
export type { IFCModel, IFCElement, IFCMetadata } from '../../types';

import type { IFCModel, IFCElement, IFCMetadata } from '../../types';
import type { ProgressCallback as LoaderProgressCallback } from '../BabylonIFCLoader';

export interface CustomIfcParserOptions {
  /** Convert Z-up to Y-up (IFC uses Z-up, Babylon uses Y-up) */
  convertToYUp?: boolean;
  /** Number of segments for circle approximation */
  circleSegments?: number;
  /** Enable boolean operations using Manifold */
  enableBooleans?: boolean;
  /** Maximum number of elements to process (0 = unlimited) */
  maxElements?: number;
  /** Batch size for progress updates */
  batchSize?: number;
}

export class CustomIfcParser {
  private options: Required<CustomIfcParserOptions>;
  private isInitialized: boolean = false;
  private manifoldEnabled: boolean = false;
  private abortController: AbortController | null = null;

  constructor(options: CustomIfcParserOptions = {}) {
    this.options = {
      convertToYUp: options.convertToYUp ?? true,
      circleSegments: options.circleSegments ?? 32,
      enableBooleans: options.enableBooleans ?? true,
      maxElements: options.maxElements ?? 0,
      batchSize: options.batchSize ?? 100
    };
  }

  /**
   * Initialize the parser (loads Manifold WASM if boolean operations enabled)
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    if (this.options.enableBooleans) {
      try {
        await initManifold();
        this.manifoldEnabled = true;
        console.log('CustomIfcParser: Manifold initialized for boolean operations');
      } catch (error) {
        console.warn('CustomIfcParser: Manifold not available, boolean operations disabled', error);
        this.manifoldEnabled = false;
      }
    }

    this.isInitialized = true;
    console.log('CustomIfcParser: Initialized');
  }

  /**
   * Load and parse an IFC file
   */
  async loadIFC(
    buffer: ArrayBuffer,
    scene: BABYLON.Scene,
    filePath?: string,
    onProgress?: LoaderProgressCallback
  ): Promise<IFCModel> {
    this.abortController = new AbortController();

    if (!this.isInitialized) {
      await this.initialize();
    }

    const startTime = Date.now();

    try {
      // Phase 1: Parse STEP format
      onProgress?.({
        stage: 'parsing',
        current: 0,
        total: 100,
        message: 'Parsing IFC file structure...'
      });

      const stepParser = new StepParser();
      const stepFile = stepParser.parseBuffer(buffer, (progress) => {
        onProgress?.({
          stage: 'parsing',
          current: Math.floor(progress.current * 0.2),
          total: 100,
          message: progress.message
        });
      });

      console.log(`CustomIfcParser: Parsed ${stepFile.entities.size} entities (${stepFile.schema})`);

      // Phase 2: Interpret IFC schema
      onProgress?.({
        stage: 'parsing',
        current: 20,
        total: 100,
        message: 'Extracting IFC structure...'
      });

      const schemaInterpreter = new IfcSchemaInterpreter();
      schemaInterpreter.interpret(stepFile, (progress) => {
        onProgress?.({
          stage: 'parsing',
          current: 20 + Math.floor(progress.current * 0.1),
          total: 100,
          message: progress.message
        });
      });

      const products = schemaInterpreter.getProducts();
      const spatialStructure = schemaInterpreter.getSpatialStructure();

      console.log(`CustomIfcParser: Found ${products.length} products`);

      // Phase 3: Create geometry interpreter
      const geometryInterpreter = new GeometryInterpreter(stepFile, this.options.convertToYUp);

      if (this.manifoldEnabled) {
        geometryInterpreter.setManifold(getManifold());
      }

      // Phase 4: Create material parser
      const materialParser = new MaterialParser(stepFile);

      // Phase 5: Create mesh generator
      const meshGenerator = new MeshGenerator({
        scene,
        convertToYUp: false, // Already handled by geometry interpreter
        generateUVs: true,
        optimizeMesh: true
      });

      // Phase 6: Process products
      onProgress?.({
        stage: 'geometry',
        current: 30,
        total: 100,
        message: 'Processing geometry...'
      });

      const modelRoot = new BABYLON.TransformNode(`model_${uuidv4()}`, scene);
      const elements: IFCElement[] = [];
      const warnings: string[] = [];

      let processedCount = 0;
      let successCount = 0;
      let failedCount = 0;

      const maxElements = this.options.maxElements > 0
        ? Math.min(products.length, this.options.maxElements)
        : products.length;

      for (let i = 0; i < maxElements; i++) {
        if (this.abortController.signal.aborted) {
          throw new Error('Loading cancelled');
        }

        const product = products[i];

        try {
          const element = await this.processProduct(
            product,
            schemaInterpreter,
            geometryInterpreter,
            materialParser,
            meshGenerator,
            modelRoot,
            scene
          );

          if (element) {
            elements.push(element);
            if (element.mesh) {
              successCount++;
            } else {
              failedCount++;
            }
          }
        } catch (error) {
          failedCount++;
          warnings.push(`Failed to process element ${product.expressID}: ${error}`);
        }

        processedCount++;

        // Update progress
        if (processedCount % this.options.batchSize === 0 || processedCount === maxElements) {
          const progress = 30 + Math.floor((processedCount / maxElements) * 65);
          onProgress?.({
            stage: 'creating',
            current: progress,
            total: 100,
            message: `Creating meshes... (${processedCount}/${maxElements}, ${successCount} successful)`
          });

          // Yield to main thread
          await new Promise(resolve => setTimeout(resolve, 0));
        }
      }

      // Extract metadata
      const metadata = this.extractMetadata(stepFile, spatialStructure);

      // Cleanup
      geometryInterpreter.clearCache();
      materialParser.clearCache();

      const elapsed = Date.now() - startTime;
      console.log(`CustomIfcParser: Loaded ${successCount} meshes in ${elapsed}ms (${failedCount} failed)`);

      onProgress?.({
        stage: 'complete',
        current: 100,
        total: 100,
        message: `Loaded ${successCount} elements`
      });

      return {
        id: uuidv4(),
        name: filePath ? filePath.split('/').pop() || 'Unnamed' : 'Unnamed',
        filePath,
        scene: modelRoot,
        metadata,
        elements
      };

    } catch (error) {
      console.error('CustomIfcParser: Load failed', error);
      throw error;
    }
  }

  /**
   * Process a single product into an IFCElement
   */
  private async processProduct(
    product: ExtractedProduct,
    schemaInterpreter: IfcSchemaInterpreter,
    geometryInterpreter: GeometryInterpreter,
    materialParser: MaterialParser,
    meshGenerator: MeshGenerator,
    parent: BABYLON.TransformNode,
    _scene: BABYLON.Scene
  ): Promise<IFCElement | null> {
    // Get body representation
    const bodyRep = schemaInterpreter.getBodyRepresentation(product);

    if (!bodyRep || bodyRep.itemIDs.length === 0) {
      // No geometry - create element without mesh
      return {
        expressID: product.expressID,
        type: product.type,
        name: product.name || `Element_${product.expressID}`,
        description: product.description,
        properties: { globalId: product.globalId },
        visible: true,
        selected: false
      };
    }

    // Get product placement
    const placementMatrix = geometryInterpreter.getProductPlacement(product.placementID);

    // Build geometry from representation items
    let combinedMeshData: MeshData | null = null;
    let combinedMaterial: IfcMaterial | undefined;

    for (const itemID of bodyRep.itemIDs) {
      const result = geometryInterpreter.interpretGeometry(itemID);

      if (result) {
        if (!combinedMeshData) {
          combinedMeshData = result.meshData;
        } else {
          combinedMeshData = this.mergeMeshData(combinedMeshData, result.meshData);
        }

        // Try to get material
        if (!combinedMaterial) {
          combinedMaterial = materialParser.getMaterial(itemID) || undefined;
        }
      }
    }

    if (!combinedMeshData) {
      // Fallback: try to get material from product representation
      if (!combinedMaterial && product.representationID) {
        combinedMaterial = materialParser.getMaterialForProduct(product.representationID) || undefined;
      }

      // No geometry
      return {
        expressID: product.expressID,
        type: product.type,
        name: product.name || `Element_${product.expressID}`,
        description: product.description,
        properties: { globalId: product.globalId },
        visible: true,
        selected: false
      };
    }

    // Use type-based material if no specific material
    if (!combinedMaterial) {
      combinedMaterial = materialParser.getDefaultMaterial(product.type);
    }

    // Create Babylon.js mesh
    const mesh = meshGenerator.createMesh(
      combinedMeshData,
      placementMatrix,
      combinedMaterial,
      product.expressID,
      product.name || `Element_${product.expressID}`
    );

    if (mesh) {
      mesh.parent = parent;
    }

    return {
      expressID: product.expressID,
      type: product.type,
      name: product.name || `Element_${product.expressID}`,
      description: product.description,
      properties: { globalId: product.globalId },
      mesh: mesh || undefined,
      boundingBox: mesh?.getBoundingInfo(),
      visible: true,
      selected: false
    };
  }

  /**
   * Merge two MeshData objects
   */
  private mergeMeshData(a: MeshData, b: MeshData): MeshData {
    const numVerticesA = a.positions.length / 3;

    const positions = new Float32Array(a.positions.length + b.positions.length);
    positions.set(a.positions);
    positions.set(b.positions, a.positions.length);

    const indices = new Uint32Array(a.indices.length + b.indices.length);
    indices.set(a.indices);
    for (let i = 0; i < b.indices.length; i++) {
      indices[a.indices.length + i] = b.indices[i] + numVerticesA;
    }

    let normals: Float32Array | undefined;
    if (a.normals && b.normals) {
      normals = new Float32Array(a.normals.length + b.normals.length);
      normals.set(a.normals);
      normals.set(b.normals, a.normals.length);
    }

    return { positions, indices, normals };
  }

  /**
   * Extract metadata from parsed file
   */
  private extractMetadata(stepFile: StepFile, spatialStructure: any): IFCMetadata {
    return {
      schema: stepFile.schema,
      projectName: spatialStructure.project?.name,
      projectDescription: spatialStructure.project?.description,
      author: stepFile.header.author,
      organization: stepFile.header.organization,
      creationDate: stepFile.header.timestamp
    };
  }

  /**
   * Cancel ongoing loading
   */
  cancel(): void {
    this.abortController?.abort();
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    this.cancel();
    this.isInitialized = false;
  }

  /**
   * Parse IFC file without creating meshes (for analysis)
   */
  async parseOnly(
    buffer: ArrayBuffer,
    onProgress?: ProgressCallback
  ): Promise<ParseResult> {
    if (!this.isInitialized) {
      await this.initialize();
    }

    const startTime = Date.now();
    const warnings: string[] = [];
    const errors: string[] = [];

    try {
      // Parse STEP
      const stepParser = new StepParser();
      const stepFile = stepParser.parseBuffer(buffer, onProgress);

      // Interpret schema
      const schemaInterpreter = new IfcSchemaInterpreter();
      schemaInterpreter.interpret(stepFile, onProgress);

      const products = schemaInterpreter.getProducts();
      const spatialStructure = schemaInterpreter.getSpatialStructure();

      // Convert to ParsedElements
      const elements: ParsedElement[] = products.map(p => ({
        expressID: p.expressID,
        type: p.type,
        name: p.name,
        description: p.description,
        globalId: p.globalId,
        properties: {}
      }));

      return {
        success: true,
        schema: stepFile.schema,
        metadata: {
          projectName: spatialStructure.project?.name,
          projectDescription: spatialStructure.project?.description,
          author: stepFile.header.author,
          organization: stepFile.header.organization,
          creationDate: stepFile.header.timestamp
        },
        elements,
        spatialStructure,
        warnings,
        errors,
        stats: {
          totalEntities: stepFile.entities.size,
          totalProducts: products.length,
          parsedGeometries: 0,
          failedGeometries: 0,
          parseTimeMs: Date.now() - startTime
        }
      };

    } catch (error) {
      errors.push(String(error));
      return {
        success: false,
        schema: 'UNKNOWN',
        metadata: {},
        elements: [],
        warnings,
        errors,
        stats: {
          totalEntities: 0,
          totalProducts: 0,
          parsedGeometries: 0,
          failedGeometries: 0,
          parseTimeMs: Date.now() - startTime
        }
      };
    }
  }
}

// Export a singleton instance
export const customIfcParser = new CustomIfcParser();
