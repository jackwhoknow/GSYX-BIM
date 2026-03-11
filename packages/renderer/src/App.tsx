import { useState, useCallback, useRef } from 'react';
import { Toolbar } from './components/Toolbar';
import { Viewer3D } from './components/Viewer3D';
import { PropertyPanel } from './components/PropertyPanel';
import { BabylonSceneManager } from './services/BabylonSceneManager';
import { IFCElement, IFCModel, ToolType } from './types';

function App() {
  const [currentTool, setCurrentTool] = useState<ToolType>('orbit');
  const [selectedElements, setSelectedElements] = useState<IFCElement[]>([]);
  const [models, setModels] = useState<IFCModel[]>([]);
  const sceneManagerRef = useRef<BabylonSceneManager | null>(null);

  // 处理选择变更
  const handleSelectionChange = useCallback((elements: IFCElement[]) => {
    setSelectedElements(elements);
  }, []);

  // 处理打开文件
  const handleOpenFile = useCallback(() => {
    // 触发主进程的文件选择对话框
    // 实际打开操作由主进程处理，通过 IPC 发送给渲染进程
    console.log('打开文件...');
  }, []);

  // 处理保存文件
  const handleSaveFile = useCallback(async () => {
    // 这里可以实现保存逻辑
    console.log('保存文件...');
  }, []);

  // 处理碰撞检测
  const handleCollisionCheck = useCallback(() => {
    console.log('碰撞检测...');
    // 实现碰撞检测逻辑
    alert('碰撞检测功能开发中...');
  }, []);

  // 处理构件旋转
  const handleRotateElement = useCallback((expressID: number, axis: 'x' | 'y' | 'z', angle: number) => {
    sceneManagerRef.current?.rotateElement(expressID, axis, angle);
  }, []);

  // 处理构件移动
  const handleMoveElement = useCallback((expressID: number, x: number, y: number, z: number) => {
    sceneManagerRef.current?.moveElement(expressID, x, y, z);
  }, []);

  // 处理视图操作
  const handleFitView = useCallback(() => {
    sceneManagerRef.current?.fitView();
  }, []);

  const handleResetView = useCallback(() => {
    sceneManagerRef.current?.resetView();
  }, []);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      width: '100vw',
      height: '100vh',
      backgroundColor: '#1a1a1a',
    }}>
      {/* 工具栏 */}
      <Toolbar
        currentTool={currentTool}
        onToolChange={setCurrentTool}
        onOpenFile={handleOpenFile}
        onSaveFile={handleSaveFile}
        onCollisionCheck={handleCollisionCheck}
        onFitView={handleFitView}
        onResetView={handleResetView}
      />

      {/* 主内容区 */}
      <div style={{
        display: 'flex',
        flex: 1,
        overflow: 'hidden',
      }}>
        {/* 3D 视图 */}
        <div style={{
          flex: 1,
          position: 'relative',
        }}>
          <Viewer3D
            onSelectionChange={handleSelectionChange}
            currentTool={currentTool}
          />
        </div>

        {/* 属性面板 */}
        <PropertyPanel
          selectedElements={selectedElements}
          models={models}
          onRotateElement={handleRotateElement}
          onMoveElement={handleMoveElement}
        />
      </div>

      {/* 状态栏 */}
      <div style={{
        padding: '4px 16px',
        backgroundColor: '#2a2a2a',
        borderTop: '1px solid #3a3a3a',
        fontSize: '12px',
        color: '#888',
        display: 'flex',
        justifyContent: 'space-between',
      }}>
        <span>
          {selectedElements.length > 0 
            ? `已选择 ${selectedElements.length} 个构件` 
            : '就绪'}
        </span>
        <span>
          当前工具: {currentTool === 'select' ? '选择' : 
                   currentTool === 'orbit' ? '旋转视图' : 
                   currentTool === 'pan' ? '平移' : 
                   currentTool === 'measure' ? '测量' : currentTool}
        </span>
      </div>
    </div>
  );
}

export default App;
