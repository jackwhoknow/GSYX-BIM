import { useEffect, useRef, useCallback, forwardRef, useImperativeHandle, useState } from 'react';
import { BabylonSceneManager } from '../services/BabylonSceneManager';
import { IfcOpenShellLoader, LoadProgress } from '../services/IfcOpenShellLoader';
import { IFCElement, ToolType, IFCModel } from '../types';
import { Progress, Typography, Space, Button } from 'antd';
import { LoadingOutlined, CloseCircleOutlined, SunOutlined, MoonOutlined, BoxPlotOutlined } from '@ant-design/icons';

const { Text } = Typography;

interface Viewer3DProps {
  onSelectionChange?: (elements: IFCElement[]) => void;
  currentTool: ToolType;
  onModelLoaded?: (model: IFCModel) => void;
}

export interface Viewer3DRef {
  loadIFCFile: (file: File) => Promise<void>;
  fitView: () => void;
  resetView: () => void;
  setLightingMode: (mode: 'day' | 'night') => void;
  getLightingMode: () => 'day' | 'night';
  toggleClippingBox: () => boolean;
  isClippingBoxEnabled: () => boolean;
}

export const Viewer3D = forwardRef<Viewer3DRef, Viewer3DProps>(
  ({ onSelectionChange, currentTool, onModelLoaded }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const sceneManagerRef = useRef<BabylonSceneManager | null>(null);
    const ifcLoaderRef = useRef<IfcOpenShellLoader | null>(null);

    // 加载状态
    const [isLoading, setIsLoading] = useState(false);
    const [loadProgress, setLoadProgress] = useState<LoadProgress | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [lightingMode, setLightingMode] = useState<'day' | 'night'>('day');
    const [isClippingBoxEnabled, setIsClippingBoxEnabled] = useState(false);

    useEffect(() => {
      if (!canvasRef.current) return;

      // 初始化场景管理器
      sceneManagerRef.current = new BabylonSceneManager(canvasRef.current);

      // 初始化IFC加载器 (使用 IfcOpenShellLoader)
      ifcLoaderRef.current = new IfcOpenShellLoader();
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

    const handleProgress = useCallback((progress: LoadProgress) => {
      setLoadProgress(progress);
    }, []);

    const loadIFCFromBuffer = useCallback(async (base64Buffer: string, filePath: string) => {
      if (!ifcLoaderRef.current || !sceneManagerRef.current) return;

      setIsLoading(true);
      setLoadError(null);
      setLoadProgress({
        stage: 'parsing',
        current: 0,
        total: 100,
        message: '正在准备...'
      });

      try {
        const buffer = Uint8Array.from(atob(base64Buffer), c => c.charCodeAt(0));
        const scene = sceneManagerRef.current.getScene();
        
        const model = await ifcLoaderRef.current.loadIFC(
          buffer.buffer,
          scene,
          filePath,
          handleProgress
        );
        
        sceneManagerRef.current.addModel(model);
        
        console.log(`IFC模型加载完成: ${model.name}, ${model.elements.length}个构件`);
        
        if (onModelLoaded) {
          onModelLoaded(model);
        }
      } catch (error) {
        console.error('加载 IFC 失败:', error);
        setLoadError((error as Error).message);
      } finally {
        setIsLoading(false);
        setLoadProgress(null);
      }
    }, [onModelLoaded, handleProgress]);

    const handleCancel = useCallback(() => {
      ifcLoaderRef.current?.cancel();
      setIsLoading(false);
      setLoadProgress(null);
    }, []);

    const handleToggleLighting = useCallback(() => {
      const newMode = lightingMode === 'day' ? 'night' : 'day';
      setLightingMode(newMode);
      sceneManagerRef.current?.setLightingMode(newMode);
    }, [lightingMode]);

    const handleToggleClippingBox = useCallback(() => {
      const enabled = sceneManagerRef.current?.toggleClippingBox() || false;
      setIsClippingBoxEnabled(enabled);
    }, []);

    // 暴露方法给父组件
    useImperativeHandle(ref, () => ({
      loadIFCFile: async (file: File) => {
        if (!ifcLoaderRef.current || !sceneManagerRef.current) {
          alert('3D场景未初始化');
          return;
        }

        setIsLoading(true);
        setLoadError(null);
        setLoadProgress({
          stage: 'parsing',
          current: 0,
          total: 100,
          message: '正在准备...'
        });

        try {
          const arrayBuffer = await file.arrayBuffer();
          const scene = sceneManagerRef.current.getScene();
          
          const model = await ifcLoaderRef.current.loadIFC(
            arrayBuffer,
            scene,
            file.name,
            handleProgress
          );
          
          sceneManagerRef.current.addModel(model);
          
          console.log(`IFC模型加载完成: ${model.name}, ${model.elements.length}个构件`);
          
          if (onModelLoaded) {
            onModelLoaded(model);
          }
        } catch (error) {
          console.error('加载 IFC 失败:', error);
          setLoadError((error as Error).message);
        } finally {
          setIsLoading(false);
          setLoadProgress(null);
        }
      },
      fitView: () => {
        sceneManagerRef.current?.fitView();
      },
      resetView: () => {
        sceneManagerRef.current?.resetView();
      },
      setLightingMode: (mode: 'day' | 'night') => {
        setLightingMode(mode);
        sceneManagerRef.current?.setLightingMode(mode);
      },
      getLightingMode: () => lightingMode,
      toggleClippingBox: () => {
        const enabled = sceneManagerRef.current?.toggleClippingBox() || false;
        setIsClippingBoxEnabled(enabled);
        return enabled;
      },
      isClippingBoxEnabled: () => sceneManagerRef.current?.isClippingBoxEnabled() || false
    }));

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
        
        {/* 加载进度显示 */}
        {isLoading && loadProgress && (
          <div style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            backgroundColor: 'rgba(0, 0, 0, 0.85)',
            padding: '24px',
            borderRadius: '8px',
            minWidth: '350px',
            zIndex: 1000,
          }}>
            <Space direction="vertical" style={{ width: '100%' }} size="middle">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <LoadingOutlined style={{ color: '#1890ff', fontSize: '20px' }} />
                <Text style={{ color: '#fff', fontSize: '16px', fontWeight: 'bold' }}>
                  正在加载 IFC 文件
                </Text>
              </div>
              
              <Progress 
                percent={loadProgress.current}
                status="active"
                strokeColor={{ from: '#108ee9', to: '#87d068' }}
              />
              
              <Text style={{ color: '#aaa', fontSize: '14px' }}>
                {loadProgress.message}
              </Text>
              
              <Button 
                icon={<CloseCircleOutlined />}
                onClick={handleCancel}
                danger
                size="small"
                style={{ width: '100%' }}
              >
                取消加载
              </Button>
            </Space>
          </div>
        )}
        
        {/* 错误提示 */}
        {loadError && (
          <div style={{
            position: 'absolute',
            top: '20px',
            left: '50%',
            transform: 'translateX(-50%)',
            backgroundColor: 'rgba(255, 77, 79, 0.9)',
            padding: '12px 24px',
            borderRadius: '4px',
            zIndex: 1000,
          }}>
            <Text style={{ color: '#fff' }}>
              加载失败: {loadError}
            </Text>
          </div>
        )}

        {/* 光照切换按钮 */}
        <Button
          type="primary"
          shape="circle"
          icon={lightingMode === 'day' ? <MoonOutlined /> : <SunOutlined />}
          onClick={handleToggleLighting}
          style={{
            position: 'absolute',
            top: '20px',
            right: '20px',
            zIndex: 100,
            width: '48px',
            height: '48px',
            fontSize: '20px',
            backgroundColor: lightingMode === 'day' ? '#1890ff' : '#722ed1',
            borderColor: lightingMode === 'day' ? '#1890ff' : '#722ed1',
          }}
          title={lightingMode === 'day' ? '切换到夜晚模式' : '切换到白天模式'}
        />

        {/* 剖切盒子按钮 */}
        <Button
          type={isClippingBoxEnabled ? 'primary' : 'default'}
          shape="circle"
          icon={<BoxPlotOutlined />}
          onClick={handleToggleClippingBox}
          style={{
            position: 'absolute',
            top: '80px',
            right: '20px',
            zIndex: 100,
            width: '48px',
            height: '48px',
            fontSize: '20px',
            backgroundColor: isClippingBoxEnabled ? '#52c41a' : undefined,
            borderColor: isClippingBoxEnabled ? '#52c41a' : undefined,
          }}
          title={isClippingBoxEnabled ? '关闭剖切盒子' : '开启剖切盒子'}
        />
      </div>
    );
  }
);

Viewer3D.displayName = 'Viewer3D';
