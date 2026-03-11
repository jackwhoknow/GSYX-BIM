import { useEffect, useRef, useCallback } from 'react';
import { BabylonSceneManager } from '../services/BabylonSceneManager';
import { BabylonIFCLoader } from '../services/BabylonIFCLoader';
import { IFCElement, ToolType } from '../types';

interface Viewer3DProps {
  onSelectionChange?: (elements: IFCElement[]) => void;
  currentTool: ToolType;
}

export const Viewer3D = ({ onSelectionChange, currentTool }: Viewer3DProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneManagerRef = useRef<BabylonSceneManager | null>(null);
  const ifcLoaderRef = useRef<BabylonIFCLoader | null>(null);

  useEffect(() => {
    if (!canvasRef.current) return;

    // 初始化场景管理器
    sceneManagerRef.current = new BabylonSceneManager(canvasRef.current);

    // 初始化IFC加载器
    ifcLoaderRef.current = new BabylonIFCLoader();
    ifcLoaderRef.current.initialize().catch(console.error);

    // 设置选择变更回调
    if (onSelectionChange) {
      sceneManagerRef.current.setOnSelectionChange(onSelectionChange);
    }

    // 设置 IPC 事件监听
    const setupIPCListeners = () => {
      if (window.electronAPI) {
        window.electronAPI.onIFCLoaded(async (data: { buffer: string; filePath: string }) => {
          await loadIFCFromBuffer(data.buffer, data.filePath);
        });

        window.electronAPI.onViewReset(() => {
          sceneManagerRef.current?.resetView();
        });

        window.electronAPI.onViewFit(() => {
          sceneManagerRef.current?.fitView();
        });
      }
    };

    setupIPCListeners();

    return () => {
      sceneManagerRef.current?.dispose();
      ifcLoaderRef.current?.dispose();
    };
  }, [onSelectionChange]);

  useEffect(() => {
    sceneManagerRef.current?.setTool(currentTool);
  }, [currentTool]);

  const loadIFCFromBuffer = useCallback(async (base64Buffer: string, filePath: string) => {
    if (!ifcLoaderRef.current || !sceneManagerRef.current) return;

    try {
      const buffer = Uint8Array.from(atob(base64Buffer), c => c.charCodeAt(0));
      const scene = sceneManagerRef.current.getScene();
      
      const model = await ifcLoaderRef.current.loadIFC(
        buffer.buffer,
        scene,
        filePath
      );
      
      sceneManagerRef.current.addModel(model);
      
      // 触发模型加载事件
      console.log(`IFC模型加载完成: ${model.name}, ${model.elements.length}个构件`);
    } catch (error) {
      console.error('加载 IFC 失败:', error);
      alert('加载 IFC 文件失败: ' + (error as Error).message);
    }
  }, []);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <canvas 
        ref={canvasRef} 
        style={{ 
          width: '100%', 
          height: '100%',
          cursor: currentTool === 'select' ? 'pointer' : 'default',
          outline: 'none'
        }} 
      />
    </div>
  );
};
