import React, { useEffect, useRef, useState } from 'react';
import { SceneManager } from '../services/SceneManager';
import { IFCLoader } from '../services/IFCLoader';
import { IFCElement, IFCModel, ToolType } from '../types';

interface Viewer3DProps {
  onSelectionChange?: (elements: IFCElement[]) => void;
  currentTool: ToolType;
}

export const Viewer3D: React.FC<Viewer3DProps> = ({ onSelectionChange, currentTool }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneManagerRef = useRef<SceneManager | null>(null);
  const ifcLoaderRef = useRef<IFCLoader | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0);

  useEffect(() => {
    if (!containerRef.current) return;

    // 初始化场景管理器
    sceneManagerRef.current = new SceneManager(containerRef.current);
    
    // 初始化 IFC 加载器
    ifcLoaderRef.current = new IFCLoader();
    ifcLoaderRef.current.initialize().catch(console.error);

    // 设置选择变更回调
    if (onSelectionChange) {
      sceneManagerRef.current.setOnSelectionChange(onSelectionChange);
    }

    // 设置 IPC 事件监听
    const setupIPCListeners = () => {
      if (window.electronAPI) {
        window.electronAPI.onIFCLoaded(async (data) => {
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
  }, []);

  useEffect(() => {
    sceneManagerRef.current?.setTool(currentTool);
  }, [currentTool]);

  const loadIFCFromBuffer = async (base64Buffer: string, filePath: string) => {
    if (!ifcLoaderRef.current) return;

    setIsLoading(true);
    setLoadingProgress(0);

    try {
      const buffer = Uint8Array.from(atob(base64Buffer), c => c.charCodeAt(0));
      const model = await ifcLoaderRef.current.loadIFC(buffer.buffer, filePath);
      
      sceneManagerRef.current?.addModel(model);
      setLoadingProgress(100);
    } catch (error) {
      console.error('加载 IFC 失败:', error);
      alert('加载 IFC 文件失败: ' + (error as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div 
        ref={containerRef} 
        style={{ 
          width: '100%', 
          height: '100%',
          cursor: currentTool === 'select' ? 'pointer' : 'default'
        }} 
      />
      
      {isLoading && (
        <div style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          backgroundColor: 'rgba(0, 0, 0, 0.8)',
          padding: '20px',
          borderRadius: '8px',
          textAlign: 'center',
        }}>
          <div style={{ color: '#fff', marginBottom: '10px' }}>
            正在加载 IFC 模型...
          </div>
          <div style={{
            width: '200px',
            height: '4px',
            backgroundColor: '#333',
            borderRadius: '2px',
            overflow: 'hidden',
          }}>
            <div style={{
              width: `${loadingProgress}%`,
              height: '100%',
              backgroundColor: '#0066cc',
              transition: 'width 0.3s',
            }} />
          </div>
        </div>
      )}
    </div>
  );
};
