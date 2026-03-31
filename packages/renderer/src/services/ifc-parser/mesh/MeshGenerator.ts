/**
 * Mesh Generator
 *
 * Generates Babylon.js meshes from parsed IFC geometry data.
 */

import * as BABYLON from '@babylonjs/core';
import { MeshData, IfcMaterial, Matrix4x4 } from '../types';
import { convertPositionsZUpToYUp } from '../utils/MathUtils';

export interface MeshGeneratorOptions {
  scene: BABYLON.Scene;
  convertToYUp?: boolean;
  generateUVs?: boolean;
  optimizeMesh?: boolean;
}

export class MeshGenerator {
  private scene: BABYLON.Scene;
  private convertToYUp: boolean;
  private generateUVs: boolean;
  private optimizeMesh: boolean;

  // Material cache
  private materialCache: Map<string, BABYLON.PBRMaterial> = new Map();
  private defaultMaterial: BABYLON.PBRMaterial | null = null;

  constructor(options: MeshGeneratorOptions) {
    this.scene = options.scene;
    this.convertToYUp = options.convertToYUp ?? false; // Already done in GeometryInterpreter
    this.generateUVs = options.generateUVs ?? true;
    this.optimizeMesh = options.optimizeMesh ?? true;
  }

  /**
   * Create a Babylon.js mesh from mesh data
   */
  createMesh(
    meshData: MeshData,
    transform: Matrix4x4 | undefined,
    material: IfcMaterial | undefined,
    expressID: number,
    name?: string
  ): BABYLON.Mesh | null {
    try {
      // Validate mesh data
      if (!meshData.positions || meshData.positions.length === 0) {
        return null;
      }

      if (!meshData.indices || meshData.indices.length === 0) {
        return null;
      }

      // Convert coordinates if needed
      let positions = meshData.positions;
      if (this.convertToYUp) {
        positions = convertPositionsZUpToYUp(positions);
      }

      // Create mesh
      const meshName = name || `ifc_${expressID}`;
      const mesh = new BABYLON.Mesh(meshName, this.scene);

      // Create vertex data
      const vertexData = new BABYLON.VertexData();
      vertexData.positions = positions;
      vertexData.indices = meshData.indices;

      // Handle normals
      if (meshData.normals && meshData.normals.length === positions.length) {
        let normals = meshData.normals;
        if (this.convertToYUp) {
          normals = convertPositionsZUpToYUp(normals);
        }
        vertexData.normals = normals;
      } else {
        // Compute normals
        const normals: number[] = [];
        BABYLON.VertexData.ComputeNormals(
          Array.from(positions),
          Array.from(meshData.indices),
          normals
        );
        vertexData.normals = normals;
      }

      // Generate UVs if needed
      if (this.generateUVs) {
        vertexData.uvs = this.generateBoxUVs(positions);
      }

      // Apply vertex data
      vertexData.applyToMesh(mesh);

      // Apply transform
      if (transform) {
        this.applyTransform(mesh, transform);
      }

      // Apply material
      const babylonMaterial = material
        ? this.createBabylonMaterial(material)
        : this.getDefaultMaterial();
      mesh.material = babylonMaterial;

      // Set metadata
      mesh.metadata = {
        expressID,
        type: 'IFCElement',
        ifcMaterial: material
      };

      // Optimize if requested
      if (this.optimizeMesh) {
        mesh.freezeWorldMatrix();
      }

      mesh.refreshBoundingInfo();
      mesh.isVisible = true;
      mesh.setEnabled(true);

      return mesh;
    } catch (error) {
      console.error(`Failed to create mesh for element ${expressID}:`, error);
      return null;
    }
  }

  /**
   * Apply transformation matrix to mesh
   */
  private applyTransform(mesh: BABYLON.Mesh, transform: Matrix4x4): void {
    // Babylon.js uses column-major matrices, same as our Matrix4x4
    const babylonMatrix = BABYLON.Matrix.FromArray(Array.from(transform));

    // Decompose the matrix
    const scale = new BABYLON.Vector3();
    const rotation = new BABYLON.Quaternion();
    const translation = new BABYLON.Vector3();

    babylonMatrix.decompose(scale, rotation, translation);

    mesh.position = translation;
    mesh.rotationQuaternion = rotation;
    mesh.scaling = scale;
  }

  /**
   * Generate simple box-projection UVs
   */
  private generateBoxUVs(positions: Float32Array): Float32Array {
    const uvs = new Float32Array((positions.length / 3) * 2);

    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i];
      const y = positions[i + 1];
      const _z = positions[i + 2];

      // Simple planar projection
      const uvIndex = (i / 3) * 2;
      uvs[uvIndex] = (x % 1 + 1) % 1;
      uvs[uvIndex + 1] = (y % 1 + 1) % 1;
    }

    return uvs;
  }

  /**
   * Create Babylon.js PBR material from IFC material
   */
  createBabylonMaterial(material: IfcMaterial): BABYLON.PBRMaterial {
    // Generate cache key
    const key = this.getMaterialCacheKey(material);

    // Check cache
    const cached = this.materialCache.get(key);
    if (cached) {
      return cached;
    }

    // Create new material
    const mat = new BABYLON.PBRMaterial(material.name || `mat_${key}`, this.scene);

    // Set color
    if (material.surfaceColor) {
      mat.albedoColor = new BABYLON.Color3(
        material.surfaceColor.r,
        material.surfaceColor.g,
        material.surfaceColor.b
      );
    } else {
      mat.albedoColor = new BABYLON.Color3(0.7, 0.7, 0.7);
    }

    // Set transparency
    if (material.transparency && material.transparency > 0) {
      mat.alpha = 1 - material.transparency;
      mat.transparencyMode = BABYLON.PBRMaterial.PBRMATERIAL_ALPHABLEND;
    }

    // Set roughness
    mat.roughness = material.roughness ?? 0.5;

    // Set metallic based on reflectance
    mat.metallic = material.reflectance ?? 0;

    // Enable double-sided rendering for thin elements
    mat.backFaceCulling = true;
    mat.twoSidedLighting = true;

    // Cache and return
    this.materialCache.set(key, mat);
    return mat;
  }

  /**
   * Get material cache key
   */
  private getMaterialCacheKey(material: IfcMaterial): string {
    const color = material.surfaceColor;
    const colorStr = color ? `${color.r.toFixed(2)}_${color.g.toFixed(2)}_${color.b.toFixed(2)}` : 'default';
    const transStr = (material.transparency ?? 0).toFixed(2);
    const roughStr = (material.roughness ?? 0.5).toFixed(2);
    const reflStr = (material.reflectance ?? 0).toFixed(2);

    return `${colorStr}_${transStr}_${roughStr}_${reflStr}`;
  }

  /**
   * Get or create default material
   */
  getDefaultMaterial(): BABYLON.PBRMaterial {
    if (!this.defaultMaterial) {
      this.defaultMaterial = new BABYLON.PBRMaterial('ifc_default', this.scene);
      this.defaultMaterial.albedoColor = new BABYLON.Color3(0.7, 0.7, 0.7);
      this.defaultMaterial.metallic = 0;
      this.defaultMaterial.roughness = 0.5;
    }
    return this.defaultMaterial;
  }

  /**
   * Create material based on IFC type
   */
  createMaterialForType(type: string): BABYLON.PBRMaterial {
    const upperType = type.toUpperCase();

    // Check if we already have this type material
    const cacheKey = `type_${upperType}`;
    const cached = this.materialCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const mat = new BABYLON.PBRMaterial(`mat_${type}`, this.scene);
    mat.metallic = 0;
    mat.roughness = 0.5;

    // Set color based on type
    switch (upperType) {
      case 'IFCWALL':
      case 'IFCWALLSTANDARDCASE':
        mat.albedoColor = new BABYLON.Color3(0.8, 0.8, 0.8);
        mat.roughness = 0.7;
        break;

      case 'IFCSLAB':
        mat.albedoColor = new BABYLON.Color3(0.7, 0.7, 0.7);
        mat.roughness = 0.8;
        break;

      case 'IFCCOLUMN':
      case 'IFCBEAM':
      case 'IFCMEMBER':
        mat.albedoColor = new BABYLON.Color3(0.6, 0.6, 0.65);
        mat.roughness = 0.6;
        break;

      case 'IFCDOOR':
        mat.albedoColor = new BABYLON.Color3(0.55, 0.4, 0.3);
        mat.roughness = 0.5;
        break;

      case 'IFCWINDOW':
        mat.albedoColor = new BABYLON.Color3(0.6, 0.8, 0.9);
        mat.roughness = 0.1;
        mat.metallic = 0.1;
        mat.alpha = 0.5;
        mat.transparencyMode = BABYLON.PBRMaterial.PBRMATERIAL_ALPHABLEND;
        break;

      case 'IFCROOF':
        mat.albedoColor = new BABYLON.Color3(0.5, 0.4, 0.35);
        mat.roughness = 0.8;
        break;

      case 'IFCSTAIR':
      case 'IFCSTAIRFLIGHT':
        mat.albedoColor = new BABYLON.Color3(0.6, 0.55, 0.5);
        mat.roughness = 0.7;
        break;

      case 'IFCRAILING':
        mat.albedoColor = new BABYLON.Color3(0.45, 0.45, 0.5);
        mat.metallic = 0.3;
        mat.roughness = 0.4;
        break;

      case 'IFCSPACE':
        mat.albedoColor = new BABYLON.Color3(0.7, 0.7, 0.9);
        mat.alpha = 0.3;
        mat.transparencyMode = BABYLON.PBRMaterial.PBRMATERIAL_ALPHABLEND;
        break;

      case 'IFCFURNISHINGELEMENT':
      case 'IFCFURNITURE':
        mat.albedoColor = new BABYLON.Color3(0.7, 0.5, 0.3);
        mat.roughness = 0.5;
        break;

      case 'IFCFLOWSEGMENT':
      case 'IFCFLOWTERMINAL':
      case 'IFCDISTRIBUTIONELEMENT':
        mat.albedoColor = new BABYLON.Color3(0.5, 0.5, 0.7);
        mat.metallic = 0.5;
        mat.roughness = 0.3;
        break;

      default:
        mat.albedoColor = new BABYLON.Color3(0.7, 0.7, 0.7);
        mat.roughness = 0.5;
    }

    this.materialCache.set(cacheKey, mat);
    return mat;
  }

  /**
   * Merge multiple meshes into one
   */
  mergeMeshes(meshes: BABYLON.Mesh[], name: string): BABYLON.Mesh | null {
    if (meshes.length === 0) return null;
    if (meshes.length === 1) return meshes[0];

    try {
      const merged = BABYLON.Mesh.MergeMeshes(
        meshes,
        true,  // dispose source
        true,  // allow32BitsIndices
        undefined,
        false, // multiMultiMaterials
        true   // subdivideWithSubMeshes
      );

      if (merged) {
        merged.name = name;
        return merged;
      }
    } catch (error) {
      console.error('Failed to merge meshes:', error);
    }

    return null;
  }

  /**
   * Create a bounding box mesh for an element
   */
  createBoundingBoxMesh(
    min: BABYLON.Vector3,
    max: BABYLON.Vector3,
    name: string
  ): BABYLON.Mesh {
    const size = max.subtract(min);
    const center = min.add(size.scale(0.5));

    const box = BABYLON.MeshBuilder.CreateBox(name, {
      width: size.x,
      height: size.y,
      depth: size.z
    }, this.scene);

    box.position = center;
    box.material = this.createWireframeMaterial();
    box.isPickable = false;

    return box;
  }

  /**
   * Create wireframe material for bounding boxes
   */
  private createWireframeMaterial(): BABYLON.StandardMaterial {
    const mat = new BABYLON.StandardMaterial('wireframe', this.scene);
    mat.wireframe = true;
    mat.emissiveColor = new BABYLON.Color3(1, 1, 0);
    return mat;
  }

  /**
   * Dispose all cached materials
   */
  dispose(): void {
    this.materialCache.forEach(mat => mat.dispose());
    this.materialCache.clear();

    if (this.defaultMaterial) {
      this.defaultMaterial.dispose();
      this.defaultMaterial = null;
    }
  }
}
