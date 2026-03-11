import { useEffect, useRef, useState } from 'react';
import { BabylonSceneManager } from '../services/BabylonSceneManager';
import { IFCElement, ToolType } from '../types';

interface Viewer3DProps {
  onSelectionChange?: (elements: IFCElement[]) => void;
  currentTool: ToolType;
}

export const Viewer3D: React.FC<Viewer3DProps> = ({ onSelectionChange, currentTool }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneManagerRef = useRef<BabylonSceneManager | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!canvasRef.current) return;

    // 初始化场景管理器
    sceneManagerRef.current = new BabylonSceneManager(canvasRef.current);

    // 设置选择变更回调
    if (onSelectionChange) {
      sceneManagerRef.current.setOnSelectionChange(onSelectionChange);
    }

    // 设置 IPC 事件监听
    const setupIPCListeners = () => {
      if (window.electronAPI) {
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
    };
  }, []);

  useEffect(() => {
    sceneManagerRef.current?.setTool(currentTool);
  }, [currentTool]);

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
          <div style={{ color: '#fff' }}>
            正在加载模型...
          </div>
        </div>
      )}
    </div>
  );
};
