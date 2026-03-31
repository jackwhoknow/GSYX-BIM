/**
 * IFC Schema Types
 *
 * Type definitions specific to IFC schema interpretation
 */

/**
 * IFC Product types that we parse geometry for
 */
export const IFC_PRODUCT_TYPES = [
  // Structural elements
  'IFCWALL',
  'IFCWALLSTANDARDCASE',
  'IFCSLAB',
  'IFCCOLUMN',
  'IFCBEAM',
  'IFCROOF',
  'IFCSTAIR',
  'IFCSTAIRFLIGHT',
  'IFCRAMP',
  'IFCRAMPFLIGHT',
  'IFCRAILING',
  'IFCFOOTING',
  'IFCPILE',
  'IFCMEMBER',
  'IFCPLATE',
  'IFCCURTAINWALL',

  // Openings and fills
  'IFCDOOR',
  'IFCWINDOW',
  'IFCOPENINGELEMENT',

  // MEP elements
  'IFCFLOWSEGMENT',
  'IFCFLOWTERMINAL',
  'IFCFLOWFITTING',
  'IFCFLOWCONTROLLER',
  'IFCFLOWMOVINGDEVICE',
  'IFCFLOWSTORAGEDEVICE',
  'IFCFLOWTREATMENTDEVICE',
  'IFCENERGYCONVERSIONDEVICE',
  'IFCDISTRIBUTIONELEMENT',
  'IFCDISTRIBUTIONFLOWELEMENT',
  'IFCDISTRIBUTIONCONTROLELEMENT',

  // Other building elements
  'IFCCOVERING',
  'IFCFURNISHINGELEMENT',
  'IFCFURNITURE',
  'IFCSYSTEMFURNITUREELEMENT',
  'IFCBUILDINGELEMENTPROXY',
  'IFCSPACE',
  'IFCSITE',
  'IFCBUILDING',
  'IFCBUILDINGSTOREY',

  // Generic
  'IFCELEMENTASSEMBLY',
  'IFCANNOTATION',
  'IFCGRID',

  // Proxies and generic elements
  'IFCPROXY',
  'IFCOPENINGSTANDARCASE',
  'IFCVOIDINGFEATURE',
  'IFCSURFACEFEATURE',
] as const;

export type IfcProductType = typeof IFC_PRODUCT_TYPES[number];

/**
 * IFC Geometry representation types
 */
export const IFC_GEOMETRY_TYPES = [
  // Solid models
  'IFCEXTRUDEDAREASOLID',
  'IFCREVOLVEDAREASOLID',
  'IFCSWEPTDISKSOLID',
  'IFCSURFACECURVESWEPTAREASOLID',
  'IFCFIXEDREFERENCESWEPTAREASOLID',

  // Boolean operations
  'IFCBOOLEANRESULT',
  'IFCBOOLEANCLIPPINGRESULT',
  'IFCCSGSOLID',
  'IFCCSGPRIMITIVE3D',

  // Boundary representations
  'IFCFACETEDBREP',
  'IFCFACETEDBREPWITHVOIDS',
  'IFCADVANCEDBREP',
  'IFCADVANCEDBREPWITHVOIDS',
  'IFCMANIFOLDSOLIDBREP',

  // Tessellated geometry (IFC4)
  'IFCTRIANGULATEDFACESET',
  'IFCPOLYGONALFACESET',
  'IFCTESSELLATEDFACESET',
  'IFCINDEXEDPOLYGONALFACE',

  // Surface models
  'IFCSHELLBASEDSURFACEMODEL',
  'IFCFACEBASEDSURFACEMODEL',

  // Mapped items
  'IFCMAPPEDITEM',

  // Half space
  'IFCHALFSPACESOLID',
  'IFCPOLYGONALBOUNDEDHALFSPACE',
  'IFCBOXEDHALFSPACE',
] as const;

export type IfcGeometryTypeName = typeof IFC_GEOMETRY_TYPES[number];

/**
 * IFC Profile types
 */
export const IFC_PROFILE_TYPES = [
  'IFCRECTANGLEPROFILEDEF',
  'IFCRECTANGLEHOLLOWPROFILEDEF',
  'IFCCIRCLEPROFILEDEF',
  'IFCCIRCLEHOLLOWPROFILEDEF',
  'IFCELLIPSEPROFILEDEF',
  'IFCISHAPEPROFILEDEF',
  'IFCLSHAPEPROFILEDEF',
  'IFCTSHAPEPROFILEDEF',
  'IFCUSHAPEPROFILEDEF',
  'IFCCSHAPEPROFILEDEF',
  'IFCZSHAPEPROFILEDEF',
  'IFCASYMMETRICISHAPEPROFILEDEF',
  'IFCARBITRARYCLOSEDPROFILEDEF',
  'IFCARBITRARYPROFILEDEFWITHVOIDS',
  'IFCARBITRARYOPENPROFILEDEF',
  'IFCCENTERLINEPROFILEDEF',
  'IFCCOMPOSITEPROFILEDEF',
  'IFCDERIVEDPROFILEDEF',
  'IFCTRAPEZIUMPROFILEDEF',
] as const;

export type IfcProfileTypeName = typeof IFC_PROFILE_TYPES[number];

/**
 * IFC Curve types
 */
export const IFC_CURVE_TYPES = [
  'IFCPOLYLINE',
  'IFCCOMPOSITECURVE',
  'IFCTRIMMEDCURVE',
  'IFCCIRCLE',
  'IFCELLIPSE',
  'IFCLINE',
  'IFCBSPLINECURVE',
  'IFCBSPLINECURVEWITHKNOTS',
  'IFCRATIONALBSPLINECURVEWITHKNOTS',
  'IFCINDEXEDPOLYCURVE',
  'IFCOFFSETCURVE2D',
  'IFCOFFSETCURVE3D',
] as const;

export type IfcCurveTypeName = typeof IFC_CURVE_TYPES[number];

/**
 * Parsed IFC relationship data
 */
export interface IfcRelationship {
  type: string;
  expressID: number;
  relatingID?: number;
  relatedIDs: number[];
}

/**
 * Spatial containment mapping
 */
export interface SpatialContainment {
  elementToStorey: Map<number, number>;
  storeyToBuilding: Map<number, number>;
  buildingToSite: Map<number, number>;
  siteToProject: Map<number, number>;
}

/**
 * Extracted product data with resolved references
 */
export interface ExtractedProduct {
  expressID: number;
  type: string;
  globalId: string;
  name?: string;
  description?: string;
  tag?: string;
  placementID?: number;
  representationID?: number;
  typeID?: number;
}

/**
 * Shape representation with items
 */
export interface ExtractedRepresentation {
  expressID: number;
  contextID?: number;
  identifier?: string;  // "Body", "Axis", "Box", etc.
  type?: string;        // "SweptSolid", "Brep", "Clipping", etc.
  itemIDs: number[];
}

/**
 * Product definition shape
 */
export interface ExtractedProductShape {
  expressID: number;
  representations: ExtractedRepresentation[];
}
