/**
 * IFC Constants
 *
 * Common constants and type codes used in IFC files
 */

/**
 * Type code to name mapping for common IFC types
 * (Used for compatibility with web-ifc type codes)
 */
export const IFC_TYPE_NAMES: Record<number, string> = {
  // Spatial Structure
  103090947: 'IFCPROJECT',
  4097777520: 'IFCSITE',
  4031249490: 'IFCBUILDING',
  3124254112: 'IFCBUILDINGSTOREY',
  3856911033: 'IFCSPACE',

  // Building Elements
  2391406946: 'IFCWALL',
  3512223829: 'IFCWALLSTANDARDCASE',
  2706460481: 'IFCSLAB',
  905975965: 'IFCCOLUMN',
  753353335: 'IFCBEAM',
  395920057: 'IFCDOOR',
  3304561284: 'IFCWINDOW',
  808142962: 'IFCROOF',
  3902619387: 'IFCSTAIR',
  4252922144: 'IFCSTAIRFLIGHT',
  979691226: 'IFCRAMP',
  3331915920: 'IFCRAMPFLIGHT',
  2262370178: 'IFCRAILING',
  900683007: 'IFCFOOTING',
  1158309216: 'IFCPILE',
  1073191201: 'IFCMEMBER',
  3171933400: 'IFCPLATE',
  844226250: 'IFCCURTAINWALL',
  3495092785: 'IFCCOVERING',

  // Openings
  3588315303: 'IFCOPENINGELEMENT',

  // Furniture
  1509553395: 'IFCFURNISHINGELEMENT',
  263784265: 'IFCFURNITURE',

  // MEP Elements
  1052013943: 'IFCDISTRIBUTIONELEMENT',
  3040386961: 'IFCDISTRIBUTIONFLOWELEMENT',
  1945004755: 'IFCDISTRIBUTIONCONTROLELEMENT',

  // Generic
  3513495703: 'IFCBUILDINGELEMENTPROXY',
  4123004039: 'IFCELEMENTASSEMBLY',

  // Products (abstract)
  1072226054: 'IFCPRODUCT', // IFC2X3
  1072426053: 'IFCPRODUCT', // IFC4
};

/**
 * Default colors for different IFC types
 */
export const IFC_TYPE_COLORS: Record<string, { r: number; g: number; b: number }> = {
  // Structural
  IFCWALL: { r: 0.8, g: 0.8, b: 0.8 },
  IFCWALLSTANDARDCASE: { r: 0.8, g: 0.8, b: 0.8 },
  IFCSLAB: { r: 0.7, g: 0.7, b: 0.7 },
  IFCCOLUMN: { r: 0.6, g: 0.6, b: 0.65 },
  IFCBEAM: { r: 0.55, g: 0.55, b: 0.6 },
  IFCROOF: { r: 0.5, g: 0.4, b: 0.35 },
  IFCSTAIR: { r: 0.6, g: 0.55, b: 0.5 },
  IFCRAILING: { r: 0.45, g: 0.45, b: 0.5 },
  IFCFOOTING: { r: 0.5, g: 0.5, b: 0.5 },
  IFCPILE: { r: 0.45, g: 0.45, b: 0.45 },
  IFCMEMBER: { r: 0.6, g: 0.6, b: 0.6 },
  IFCPLATE: { r: 0.65, g: 0.65, b: 0.65 },
  IFCCURTAINWALL: { r: 0.4, g: 0.5, b: 0.6 },

  // Openings
  IFCDOOR: { r: 0.55, g: 0.4, b: 0.3 },
  IFCWINDOW: { r: 0.6, g: 0.8, b: 0.9 },
  IFCOPENINGELEMENT: { r: 0.3, g: 0.3, b: 0.3 },

  // Spaces
  IFCSPACE: { r: 0.7, g: 0.7, b: 0.9 },

  // Furniture
  IFCFURNISHINGELEMENT: { r: 0.7, g: 0.5, b: 0.3 },
  IFCFURNITURE: { r: 0.7, g: 0.5, b: 0.3 },

  // MEP
  IFCDISTRIBUTIONELEMENT: { r: 0.4, g: 0.6, b: 0.4 },
  IFCDISTRIBUTIONFLOWELEMENT: { r: 0.4, g: 0.6, b: 0.4 },
  IFCFLOWSEGMENT: { r: 0.5, g: 0.5, b: 0.7 },
  IFCFLOWTERMINAL: { r: 0.5, g: 0.7, b: 0.5 },

  // Generic/Proxy
  IFCBUILDINGELEMENTPROXY: { r: 0.6, g: 0.6, b: 0.6 },
  IFCELEMENTASSEMBLY: { r: 0.55, g: 0.55, b: 0.55 },

  // Default
  DEFAULT: { r: 0.7, g: 0.7, b: 0.7 }
};

/**
 * Get default color for an IFC type
 */
export function getDefaultColorForType(type: string): { r: number; g: number; b: number } {
  const upperType = type.toUpperCase();
  return IFC_TYPE_COLORS[upperType] || IFC_TYPE_COLORS.DEFAULT;
}

/**
 * Representation type identifiers
 */
export const REPRESENTATION_IDENTIFIERS = {
  BODY: 'Body',
  AXIS: 'Axis',
  FOOTPRINT: 'FootPrint',
  BOX: 'Box',
  REFERENCE: 'Reference',
  PROFILE: 'Profile',
  SURFACE: 'Surface'
} as const;

/**
 * Representation types (geometry approach)
 */
export const REPRESENTATION_TYPES = {
  SWEPTSOLID: 'SweptSolid',
  BREP: 'Brep',
  CLIPPING: 'Clipping',
  ADVANCEDSWEPTSOLID: 'AdvancedSweptSolid',
  CSG: 'CSG',
  TESSELLATION: 'Tessellation',
  SURFACEMODEL: 'SurfaceModel',
  MAPPEDREPRESENTATION: 'MappedRepresentation',
  CURVE2D: 'Curve2D',
  CURVE3D: 'Curve3D',
  BOUNDINGBOX: 'BoundingBox'
} as const;

/**
 * Boolean operation types
 */
export const BOOLEAN_OPERATORS = {
  UNION: 'UNION',
  INTERSECTION: 'INTERSECTION',
  DIFFERENCE: 'DIFFERENCE'
} as const;

/**
 * Profile type names to IFC type mapping
 */
export const PROFILE_TYPE_MAP: Record<string, string> = {
  IFCRECTANGLEPROFILEDEF: 'rectangle',
  IFCRECTANGLEHOLLOWPROFILEDEF: 'rectangle-hollow',
  IFCCIRCLEPROFILEDEF: 'circle',
  IFCCIRCLEHOLLOWPROFILEDEF: 'circle-hollow',
  IFCELLIPSEPROFILEDEF: 'ellipse',
  IFCISHAPEPROFILEDEF: 'i-shape',
  IFCLSHAPEPROFILEDEF: 'l-shape',
  IFCTSHAPEPROFILEDEF: 't-shape',
  IFCUSHAPEPROFILEDEF: 'u-shape',
  IFCCSHAPEPROFILEDEF: 'c-shape',
  IFCZSHAPEPROFILEDEF: 'z-shape',
  IFCARBITRARYCLOSEDPROFILEDEF: 'arbitrary',
  IFCARBITRARYPROFILEDEFWITHVOIDS: 'arbitrary-with-voids',
  IFCCOMPOSITEPROFILEDEF: 'composite',
  IFCDERIVEDPROFILEDEF: 'derived',
  IFCTRAPEZIUMPROFILEDEF: 'trapezium'
};

/**
 * Curve types
 */
export const CURVE_TYPE_MAP: Record<string, string> = {
  IFCPOLYLINE: 'polyline',
  IFCCOMPOSITECURVE: 'composite',
  IFCTRIMMEDCURVE: 'trimmed',
  IFCCIRCLE: 'circle',
  IFCELLIPSE: 'ellipse',
  IFCLINE: 'line',
  IFCBSPLINECURVE: 'bspline',
  IFCINDEXEDPOLYCURVE: 'indexed-polycurve'
};

/**
 * Circle approximation segments for different contexts
 */
export const CIRCLE_SEGMENTS = {
  LOW: 16,
  MEDIUM: 32,
  HIGH: 64
} as const;

/**
 * Tolerance values
 */
export const TOLERANCE = {
  DISTANCE: 1e-6,
  ANGLE: 1e-6,
  AREA: 1e-10
} as const;
