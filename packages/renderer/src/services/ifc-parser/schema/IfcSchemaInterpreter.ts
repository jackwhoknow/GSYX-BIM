/**
 * IFC Schema Interpreter
 *
 * Interprets IFC schema semantics from parsed STEP entities.
 * Extracts products, spatial structure, and geometry references.
 */

import { StepParser } from '../step/StepParser';
import {
  StepFile,
  StepEntity,
  IfcSpatialStructure,
  IfcProjectInfo,
  IfcSiteInfo,
  IfcBuildingInfo,
  IfcStoreyInfo,
  ProgressCallback
} from '../types';
import {
  IFC_PRODUCT_TYPES,
  ExtractedProduct,
  ExtractedRepresentation,
  ExtractedProductShape,
  SpatialContainment
} from './types';

export class IfcSchemaInterpreter {
  private stepFile!: StepFile;
  private products: Map<number, ExtractedProduct> = new Map();
  private shapes: Map<number, ExtractedProductShape> = new Map();
  private representations: Map<number, ExtractedRepresentation> = new Map();
  private spatialContainment: SpatialContainment = {
    elementToStorey: new Map(),
    storeyToBuilding: new Map(),
    buildingToSite: new Map(),
    siteToProject: new Map()
  };
  private onProgress?: ProgressCallback;

  /**
   * Interpret IFC schema from parsed STEP file
   */
  interpret(stepFile: StepFile, onProgress?: ProgressCallback): void {
    this.stepFile = stepFile;
    this.onProgress = onProgress;
    this.products.clear();
    this.shapes.clear();
    this.representations.clear();

    this.reportProgress('schema', 0, 100, 'Extracting IFC structure...');

    // Extract spatial structure first
    this.extractSpatialStructure();

    // Extract relationships
    this.extractRelationships();

    // Extract products
    this.extractProducts();

    // Extract shape representations
    this.extractShapeRepresentations();

    this.reportProgress('schema', 100, 100, `Extracted ${this.products.size} products`);
  }

  /**
   * Get spatial structure hierarchy
   */
  getSpatialStructure(): IfcSpatialStructure {
    const structure: IfcSpatialStructure = {
      sites: [],
      buildings: [],
      storeys: []
    };

    // Get project
    const projects = StepParser.getEntitiesByType(this.stepFile, 'IFCPROJECT');
    if (projects.length > 0) {
      structure.project = this.parseProjectInfo(projects[0]);
    }

    // Get sites
    const sites = StepParser.getEntitiesByType(this.stepFile, 'IFCSITE');
    structure.sites = sites.map(e => this.parseSiteInfo(e));

    // Get buildings
    const buildings = StepParser.getEntitiesByType(this.stepFile, 'IFCBUILDING');
    structure.buildings = buildings.map(e => this.parseBuildingInfo(e));

    // Get storeys
    const storeys = StepParser.getEntitiesByType(this.stepFile, 'IFCBUILDINGSTOREY');
    structure.storeys = storeys.map(e => this.parseStoreyInfo(e));

    return structure;
  }

  /**
   * Get all extracted products
   */
  getProducts(): ExtractedProduct[] {
    return Array.from(this.products.values());
  }

  /**
   * Get a product by express ID
   */
  getProduct(expressID: number): ExtractedProduct | undefined {
    return this.products.get(expressID);
  }

  /**
   * Get product shape representation
   */
  getProductShape(representationID: number): ExtractedProductShape | undefined {
    return this.shapes.get(representationID);
  }

  /**
   * Get shape representation by ID
   */
  getRepresentation(expressID: number): ExtractedRepresentation | undefined {
    return this.representations.get(expressID);
  }

  /**
   * Get the "Body" representation for a product
   */
  getBodyRepresentation(product: ExtractedProduct): ExtractedRepresentation | undefined {
    if (!product.representationID) return undefined;

    const shape = this.shapes.get(product.representationID);
    if (!shape) return undefined;

    // Look for "Body" representation
    for (const rep of shape.representations) {
      if (rep.identifier === 'Body' || rep.identifier === 'body') {
        return rep;
      }
    }

    // Fallback: return the first SweptSolid or Brep representation
    for (const rep of shape.representations) {
      if (rep.type === 'SweptSolid' || rep.type === 'Brep' || rep.type === 'Clipping') {
        return rep;
      }
    }

    // Return first available representation
    return shape.representations[0];
  }

  /**
   * Get spatial containment info
   */
  getSpatialContainment(): SpatialContainment {
    return this.spatialContainment;
  }

  /**
   * Get the storey that contains an element
   */
  getElementStorey(expressID: number): number | undefined {
    return this.spatialContainment.elementToStorey.get(expressID);
  }

  // ===========================================================================
  // Private extraction methods
  // ===========================================================================

  private extractSpatialStructure(): void {
    // Parse IfcRelAggregates to build hierarchy
    const aggregates = StepParser.getEntitiesByType(this.stepFile, 'IFCRELAGGREGATES');

    for (const entity of aggregates) {
      const relatingID = StepParser.getRefId(entity.attributes[4]);
      const relatedIDs = StepParser.getRefIdArray(entity.attributes[5]);

      if (relatingID === null) continue;

      const relating = this.stepFile.entities.get(relatingID);
      if (!relating) continue;

      for (const relatedID of relatedIDs) {
        const related = this.stepFile.entities.get(relatedID);
        if (!related) continue;

        if (relating.type === 'IFCSITE' && related.type === 'IFCBUILDING') {
          this.spatialContainment.buildingToSite.set(relatedID, relatingID);
        } else if (relating.type === 'IFCBUILDING' && related.type === 'IFCBUILDINGSTOREY') {
          this.spatialContainment.storeyToBuilding.set(relatedID, relatingID);
        } else if (relating.type === 'IFCPROJECT' && related.type === 'IFCSITE') {
          this.spatialContainment.siteToProject.set(relatedID, relatingID);
        }
      }
    }
  }

  private extractRelationships(): void {
    // Parse IfcRelContainedInSpatialStructure
    const containments = StepParser.getEntitiesByType(
      this.stepFile,
      'IFCRELCONTAINEDINSPATIALSTRUCTURE'
    );

    for (const entity of containments) {
      const relatedIDs = StepParser.getRefIdArray(entity.attributes[4]);
      const spatialID = StepParser.getRefId(entity.attributes[5]);

      if (spatialID === null) continue;

      const spatial = this.stepFile.entities.get(spatialID);
      if (!spatial) continue;

      if (spatial.type === 'IFCBUILDINGSTOREY') {
        for (const relatedID of relatedIDs) {
          this.spatialContainment.elementToStorey.set(relatedID, spatialID);
        }
      }
    }
  }

  private extractProducts(): void {
    let count = 0;
    const total = IFC_PRODUCT_TYPES.length;

    for (const productType of IFC_PRODUCT_TYPES) {
      const entities = StepParser.getEntitiesByType(this.stepFile, productType);

      for (const entity of entities) {
        const product = this.parseProduct(entity);
        if (product) {
          this.products.set(product.expressID, product);
        }
      }

      count++;
      if (count % 5 === 0) {
        this.reportProgress(
          'schema',
          Math.floor((count / total) * 50),
          100,
          `Extracting products (${count}/${total} types)...`
        );
      }
    }
  }

  private extractShapeRepresentations(): void {
    // Get all IfcProductDefinitionShape
    const shapes = StepParser.getEntitiesByType(this.stepFile, 'IFCPRODUCTDEFINITIONSHAPE');

    for (const entity of shapes) {
      const shape = this.parseProductShape(entity);
      if (shape) {
        this.shapes.set(entity.id, shape);
      }
    }

    // Also get IfcShapeRepresentation directly
    const reps = StepParser.getEntitiesByType(this.stepFile, 'IFCSHAPEREPRESENTATION');

    for (const entity of reps) {
      const rep = this.parseShapeRepresentation(entity);
      if (rep) {
        this.representations.set(entity.id, rep);
      }
    }
  }

  // ===========================================================================
  // Parsing helpers
  // ===========================================================================

  private parseProjectInfo(entity: StepEntity): IfcProjectInfo {
    // IfcProject(GlobalId, OwnerHistory, Name, Description, ...)
    return {
      expressID: entity.id,
      globalId: StepParser.getString(entity.attributes[0]) || '',
      name: StepParser.getString(entity.attributes[2]) || undefined,
      description: StepParser.getString(entity.attributes[3]) || undefined,
      longName: StepParser.getString(entity.attributes[4]) || undefined
    };
  }

  private parseSiteInfo(entity: StepEntity): IfcSiteInfo {
    // IfcSite(GlobalId, OwnerHistory, Name, Description, ObjectType, ObjectPlacement, Representation,
    //         LongName, CompositionType, RefLatitude, RefLongitude, RefElevation, ...)
    return {
      expressID: entity.id,
      globalId: StepParser.getString(entity.attributes[0]) || '',
      name: StepParser.getString(entity.attributes[2]) || undefined,
      description: StepParser.getString(entity.attributes[3]) || undefined,
      refLatitude: StepParser.getNumberArray(entity.attributes[9]),
      refLongitude: StepParser.getNumberArray(entity.attributes[10]),
      refElevation: StepParser.getNumber(entity.attributes[11]) || undefined
    };
  }

  private parseBuildingInfo(entity: StepEntity): IfcBuildingInfo {
    // IfcBuilding(GlobalId, OwnerHistory, Name, Description, ObjectType, ObjectPlacement, Representation,
    //             LongName, CompositionType, ElevationOfRefHeight, ElevationOfTerrain, BuildingAddress)
    return {
      expressID: entity.id,
      globalId: StepParser.getString(entity.attributes[0]) || '',
      name: StepParser.getString(entity.attributes[2]) || undefined,
      description: StepParser.getString(entity.attributes[3]) || undefined,
      elevationOfRefHeight: StepParser.getNumber(entity.attributes[9]) || undefined
    };
  }

  private parseStoreyInfo(entity: StepEntity): IfcStoreyInfo {
    // IfcBuildingStorey(GlobalId, OwnerHistory, Name, Description, ObjectType, ObjectPlacement, Representation,
    //                   LongName, CompositionType, Elevation)
    const info: IfcStoreyInfo = {
      expressID: entity.id,
      globalId: StepParser.getString(entity.attributes[0]) || '',
      name: StepParser.getString(entity.attributes[2]) || undefined,
      description: StepParser.getString(entity.attributes[3]) || undefined,
      elevation: StepParser.getNumber(entity.attributes[9]) || undefined
    };

    // Get building from spatial containment
    info.buildingExpressID = this.spatialContainment.storeyToBuilding.get(entity.id);

    return info;
  }

  private parseProduct(entity: StepEntity): ExtractedProduct | null {
    // Most IFC products follow this attribute pattern:
    // (GlobalId, OwnerHistory, Name, Description, ObjectType, ObjectPlacement, Representation, Tag?, ...)

    const globalId = StepParser.getString(entity.attributes[0]);
    if (!globalId) {
      // Must have a GlobalId
      return null;
    }

    return {
      expressID: entity.id,
      type: entity.type,
      globalId,
      name: StepParser.getString(entity.attributes[2]) || undefined,
      description: StepParser.getString(entity.attributes[3]) || undefined,
      placementID: StepParser.getRefId(entity.attributes[5]) || undefined,
      representationID: StepParser.getRefId(entity.attributes[6]) || undefined,
      tag: entity.attributes.length > 7 ? StepParser.getString(entity.attributes[7]) || undefined : undefined
    };
  }

  private parseProductShape(entity: StepEntity): ExtractedProductShape | null {
    // IfcProductDefinitionShape(Name, Description, Representations)
    const repRefs = StepParser.getRefIdArray(entity.attributes[2]);

    const representations: ExtractedRepresentation[] = [];

    for (const repID of repRefs) {
      const repEntity = this.stepFile.entities.get(repID);
      if (repEntity && repEntity.type === 'IFCSHAPEREPRESENTATION') {
        const rep = this.parseShapeRepresentation(repEntity);
        if (rep) {
          representations.push(rep);
          this.representations.set(repID, rep);
        }
      }
    }

    if (representations.length === 0) {
      return null;
    }

    return {
      expressID: entity.id,
      representations
    };
  }

  private parseShapeRepresentation(entity: StepEntity): ExtractedRepresentation | null {
    // IfcShapeRepresentation(ContextOfItems, RepresentationIdentifier, RepresentationType, Items)
    const contextID = StepParser.getRefId(entity.attributes[0]) || undefined;
    const identifier = StepParser.getString(entity.attributes[1]) || undefined;
    const type = StepParser.getString(entity.attributes[2]) || undefined;
    const itemIDs = StepParser.getRefIdArray(entity.attributes[3]);

    if (itemIDs.length === 0) {
      return null;
    }

    return {
      expressID: entity.id,
      contextID,
      identifier,
      type,
      itemIDs
    };
  }

  // ===========================================================================
  // Utility methods
  // ===========================================================================

  /**
   * Get entity from STEP file
   */
  getEntity(expressID: number): StepEntity | undefined {
    return this.stepFile.entities.get(expressID);
  }

  /**
   * Get entities by type
   */
  getEntitiesByType(type: string): StepEntity[] {
    return StepParser.getEntitiesByType(this.stepFile, type);
  }

  /**
   * Get the STEP file
   */
  getStepFile(): StepFile {
    return this.stepFile;
  }

  private reportProgress(
    stage: 'tokenizing' | 'parsing' | 'schema' | 'geometry' | 'meshing' | 'complete',
    current: number,
    total: number,
    message: string
  ): void {
    if (this.onProgress) {
      this.onProgress({ stage, current, total, message });
    }
  }
}
