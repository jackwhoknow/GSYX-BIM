import * as BABYLON from '@babylonjs/core';

export interface PBRParams {
  name: string;
  albedoColor: string;      // 漫反射颜色 #RRGGBB
  metallic: number;         // 金属度 0-1
  roughness: number;        // 粗糙度 0-1
  alpha?: number;           // 透明度 0-1
  emissiveColor?: string;   // 自发光颜色
}

export class MaterialManager {
  private scene: BABYLON.Scene;
  private materials: Map<string, BABYLON.PBRMaterial> = new Map();
  private defaultMaterial: BABYLON.PBRMaterial;

  constructor(scene: BABYLON.Scene) {
    this.scene = scene;
    this.defaultMaterial = this.createDefaultMaterial();
  }

  private createDefaultMaterial(): BABYLON.PBRMaterial {
    const mat = new BABYLON.PBRMaterial('default', this.scene);
    mat.albedoColor = new BABYLON.Color3(0.8, 0.8, 0.8);
    mat.metallic = 0.0;
    mat.roughness = 0.5;
    // 确保深度测试正确，避免 z-fighting
    mat.backFaceCulling = true;
    return mat;
  }

  // 创建PBR材质
  createMaterial(params: PBRParams): BABYLON.PBRMaterial {
    const mat = new BABYLON.PBRMaterial(params.name, this.scene);
    
    mat.albedoColor = BABYLON.Color3.FromHexString(params.albedoColor);
    mat.metallic = params.metallic;
    mat.roughness = params.roughness;
    
    if (params.alpha !== undefined && params.alpha < 1.0) {
      mat.alpha = params.alpha;
      mat.transparencyMode = BABYLON.PBRMaterial.PBRMATERIAL_ALPHABLEND;
    }
    
    if (params.emissiveColor) {
      mat.emissiveColor = BABYLON.Color3.FromHexString(params.emissiveColor);
    }
    
    this.materials.set(params.name, mat);
    return mat;
  }

  // 获取材质
  getMaterial(name: string): BABYLON.PBRMaterial {
    return this.materials.get(name) || this.defaultMaterial;
  }

  // 建筑常用材质预设
  createConcreteMaterial(): BABYLON.PBRMaterial {
    return this.createMaterial({
      name: 'concrete',
      albedoColor: '#808080',
      metallic: 0.0,
      roughness: 0.9
    });
  }

  createGlassMaterial(): BABYLON.PBRMaterial {
    return this.createMaterial({
      name: 'glass',
      albedoColor: '#FFFFFF',
      metallic: 0.0,
      roughness: 0.1,
      alpha: 0.3
    });
  }

  createSteelMaterial(): BABYLON.PBRMaterial {
    return this.createMaterial({
      name: 'steel',
      albedoColor: '#A0A0A0',
      metallic: 0.9,
      roughness: 0.3
    });
  }

  createWoodMaterial(): BABYLON.PBRMaterial {
    return this.createMaterial({
      name: 'wood',
      albedoColor: '#8B4513',
      metallic: 0.0,
      roughness: 0.7
    });
  }

  createBrickMaterial(): BABYLON.PBRMaterial {
    return this.createMaterial({
      name: 'brick',
      albedoColor: '#B22222',
      metallic: 0.0,
      roughness: 0.8
    });
  }

  // 获取默认材质
  getDefaultMaterial(): BABYLON.PBRMaterial {
    return this.defaultMaterial;
  }

  // 清理材质
  disposeMaterial(name: string): void {
    const mat = this.materials.get(name);
    if (mat) {
      mat.dispose();
      this.materials.delete(name);
    }
  }

  // 清理所有材质
  dispose(): void {
    this.materials.forEach(mat => mat.dispose());
    this.materials.clear();
    this.defaultMaterial.dispose();
  }
}
