/**
 * Material Parser
 *
 * Parses IFC material and style definitions.
 */

import { StepParser } from '../step/StepParser';
import { StepFile, StepEntity, IfcMaterial } from '../types';
import { getDefaultColorForType } from '../utils/IfcConstants';

export class MaterialParser {
  private stepFile: StepFile;
  private materialCache: Map<number, IfcMaterial> = new Map();
  private productStyleCache: Map<number, number> = new Map(); // productID -> styleID

  constructor(stepFile: StepFile) {
    this.stepFile = stepFile;
    this.buildProductStyleIndex();
  }

  /**
   * Build index of product to styled item relationships
   */
  private buildProductStyleIndex(): void {
    // Find IfcStyledItem entities
    const styledItems = StepParser.getEntitiesByType(this.stepFile, 'IFCSTYLEDITEM');

    for (const item of styledItems) {
      // IfcStyledItem(Item, Styles, Name)
      const itemID = StepParser.getRefId(item.attributes[0]);
      if (itemID) {
        this.productStyleCache.set(itemID, item.id);
      }
    }
  }

  /**
   * Get material for a representation item
   */
  getMaterial(itemID: number): IfcMaterial | null {
    // Check cache
    if (this.materialCache.has(itemID)) {
      return this.materialCache.get(itemID)!;
    }

    // Find styled item
    const styledItemID = this.productStyleCache.get(itemID);
    if (!styledItemID) {
      return null;
    }

    const styledItem = this.stepFile.entities.get(styledItemID);
    if (!styledItem) {
      return null;
    }

    // Parse styles
    const material = this.parseStyledItem(styledItem);
    if (material) {
      this.materialCache.set(itemID, material);
    }

    return material;
  }

  /**
   * Get default material for a product type
   */
  getDefaultMaterial(productType: string): IfcMaterial {
    const color = getDefaultColorForType(productType);
    return {
      name: `default_${productType}`,
      surfaceColor: color,
      transparency: 0,
      roughness: 0.5
    };
  }

  /**
   * Parse IfcStyledItem
   * (Item, Styles, Name)
   */
  private parseStyledItem(entity: StepEntity): IfcMaterial | null {
    const styleIDs = StepParser.getRefIdArray(entity.attributes[1]);
    if (styleIDs.length === 0) {
      return null;
    }

    // Try each style until we find one we can parse
    for (const styleID of styleIDs) {
      const styleEntity = this.stepFile.entities.get(styleID);
      if (!styleEntity) continue;

      if (styleEntity.type === 'IFCPRESENTATIONSTYLEASSIGNMENT') {
        const material = this.parsePresentationStyleAssignment(styleEntity);
        if (material) return material;
      } else if (styleEntity.type === 'IFCSURFACESTYLE') {
        const material = this.parseSurfaceStyle(styleEntity);
        if (material) return material;
      }
    }

    return null;
  }

  /**
   * Parse IfcPresentationStyleAssignment
   * (Styles)
   */
  private parsePresentationStyleAssignment(entity: StepEntity): IfcMaterial | null {
    const styleIDs = StepParser.getRefIdArray(entity.attributes[0]);

    for (const styleID of styleIDs) {
      const styleEntity = this.stepFile.entities.get(styleID);
      if (!styleEntity) continue;

      if (styleEntity.type === 'IFCSURFACESTYLE') {
        const material = this.parseSurfaceStyle(styleEntity);
        if (material) return material;
      }
    }

    return null;
  }

  /**
   * Parse IfcSurfaceStyle
   * (Name, Side, Styles)
   */
  private parseSurfaceStyle(entity: StepEntity): IfcMaterial | null {
    const name = StepParser.getString(entity.attributes[0]);
    const styleIDs = StepParser.getRefIdArray(entity.attributes[2]);

    const material: IfcMaterial = {
      name: name || undefined
    };

    for (const styleID of styleIDs) {
      const styleEntity = this.stepFile.entities.get(styleID);
      if (!styleEntity) continue;

      if (styleEntity.type === 'IFCSURFACESTYLERENDERING') {
        this.parseSurfaceStyleRendering(styleEntity, material);
      } else if (styleEntity.type === 'IFCSURFACESTYLESHADING') {
        this.parseSurfaceStyleShading(styleEntity, material);
      }
    }

    return material.surfaceColor ? material : null;
  }

  /**
   * Parse IfcSurfaceStyleRendering
   * (SurfaceColour, Transparency, DiffuseColour, TransmissionColour, DiffuseTransmissionColour,
   *  ReflectionColour, SpecularColour, SpecularHighlight, ReflectanceMethod)
   */
  private parseSurfaceStyleRendering(entity: StepEntity, material: IfcMaterial): void {
    // SurfaceColour
    const surfaceColorID = StepParser.getRefId(entity.attributes[0]);
    if (surfaceColorID) {
      material.surfaceColor = this.parseColour(surfaceColorID);
    }

    // Transparency
    const transparency = StepParser.getNumber(entity.attributes[1]);
    if (transparency !== null) {
      material.transparency = transparency;
    }

    // DiffuseColour (can be a color or a factor)
    const diffuseValue = entity.attributes[2];
    if (diffuseValue !== null) {
      if (StepParser.isRef(diffuseValue)) {
        const diffuseColor = this.parseColour(diffuseValue.id);
        if (diffuseColor && !material.surfaceColor) {
          material.surfaceColor = diffuseColor;
        }
      }
    }

    // SpecularHighlight -> roughness approximation
    const specHighlight = entity.attributes[7];
    if (specHighlight !== null) {
      if (StepParser.isTypedValue(specHighlight)) {
        const value = StepParser.getNumber(specHighlight.value);
        if (value !== null) {
          // IfcSpecularRoughness is 0-1, convert to roughness
          material.roughness = value;
        }
      } else {
        const value = StepParser.getNumber(specHighlight);
        if (value !== null) {
          // IfcSpecularExponent - higher value means less rough
          material.roughness = Math.max(0, 1 - value / 128);
        }
      }
    }

    // ReflectanceMethod -> reflectance
    const reflectanceMethod = StepParser.getEnumValue(entity.attributes[8]);
    if (reflectanceMethod === 'METAL') {
      material.reflectance = 0.9;
    } else if (reflectanceMethod === 'MIRROR') {
      material.reflectance = 1.0;
    } else if (reflectanceMethod === 'GLASS') {
      material.reflectance = 0.5;
      if (!material.transparency) {
        material.transparency = 0.5;
      }
    }
  }

  /**
   * Parse IfcSurfaceStyleShading
   * (SurfaceColour, Transparency)
   */
  private parseSurfaceStyleShading(entity: StepEntity, material: IfcMaterial): void {
    const surfaceColorID = StepParser.getRefId(entity.attributes[0]);
    if (surfaceColorID) {
      material.surfaceColor = this.parseColour(surfaceColorID);
    }

    const transparency = StepParser.getNumber(entity.attributes[1]);
    if (transparency !== null) {
      material.transparency = transparency;
    }
  }

  /**
   * Parse IfcColourRgb or IfcColourOrFactor
   */
  private parseColour(expressID: number): { r: number; g: number; b: number } | undefined {
    const entity = this.stepFile.entities.get(expressID);
    if (!entity) return undefined;

    if (entity.type === 'IFCCOLOURRGB') {
      // IfcColourRgb(Name, Red, Green, Blue)
      const r = StepParser.getNumber(entity.attributes[1]) ?? 0;
      const g = StepParser.getNumber(entity.attributes[2]) ?? 0;
      const b = StepParser.getNumber(entity.attributes[3]) ?? 0;
      return { r, g, b };
    }

    if (entity.type === 'IFCDRAUGHTINGPREDEFINEDCOLOUR') {
      // (Name)
      const name = StepParser.getString(entity.attributes[0]);
      return this.getPredefinedColour(name || '');
    }

    return undefined;
  }

  /**
   * Get predefined colour by name
   */
  private getPredefinedColour(name: string): { r: number; g: number; b: number } {
    const colours: Record<string, { r: number; g: number; b: number }> = {
      'black': { r: 0, g: 0, b: 0 },
      'red': { r: 1, g: 0, b: 0 },
      'green': { r: 0, g: 1, b: 0 },
      'blue': { r: 0, g: 0, b: 1 },
      'yellow': { r: 1, g: 1, b: 0 },
      'magenta': { r: 1, g: 0, b: 1 },
      'cyan': { r: 0, g: 1, b: 1 },
      'white': { r: 1, g: 1, b: 1 }
    };

    return colours[name.toLowerCase()] || { r: 0.7, g: 0.7, b: 0.7 };
  }

  /**
   * Get material for a product (searches through representations)
   */
  getMaterialForProduct(representationID: number): IfcMaterial | null {
    const entity = this.stepFile.entities.get(representationID);
    if (!entity) return null;

    // IfcProductDefinitionShape(Name, Description, Representations)
    if (entity.type === 'IFCPRODUCTDEFINITIONSHAPE') {
      const repIDs = StepParser.getRefIdArray(entity.attributes[2]);

      for (const repID of repIDs) {
        const repEntity = this.stepFile.entities.get(repID);
        if (!repEntity || repEntity.type !== 'IFCSHAPEREPRESENTATION') continue;

        const itemIDs = StepParser.getRefIdArray(repEntity.attributes[3]);

        for (const itemID of itemIDs) {
          const material = this.getMaterial(itemID);
          if (material) return material;
        }
      }
    }

    return null;
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.materialCache.clear();
  }
}
