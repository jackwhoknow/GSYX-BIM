import { useState, useCallback, useRef } from 'react';
import { Toolbar } from './components/Toolbar';
import { Viewer3D, Viewer3DRef } from './components/Viewer3D';
import { PropertyPanel } from './components/PropertyPanel';
import { IFCElement, IFCModel, ToolType } from './types';

function App() {
  const [currentTool, setCurrentTool] = useState<ToolType>('orbit');
  const [selectedElements, setSelectedElements] = useState<IFCElement[]>([]);
  const [models, setModels] = useState<IFCModel[]>([]);
  const viewerRef = useRef<Viewer3DRef>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 处理选择变更
  const handleSelectionChange = useCallback((elements: IFCElement[]) => {
    setSelectedElements(elements);
  }, []);

  // 处理模型加载完成
  const handleModelLoaded = useCallback((model: IFCModel) => {
    setModels(prev => [...prev, model]);
  }, []);

  // 处理打开文件
  const handleOpenFile = useCallback(() => {
    // 触发文件选择器
    fileInputRef.current?.click();
  }, []);

  // 处理文件选择
  const handleFileChange = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // 检查文件类型
    if (!file.name.toLowerCase().endsWith('.ifc')) {
      alert('请选择 IFC 文件');
      return;
    }

    // 调用Viewer3D的加载方法
    await viewerRef.current?.loadIFCFile(file);
    
    // 清空input，允许再次选择同一文件
    event.target.value = '';
  }, []);

  // 处理保存文件
  const handleSaveFile = useCallback(async () => {
    console.log('保存文件...');
    alert('保存功能开发中...');
  }, []);

  // 处理碰撞检测
  const handleCollisionCheck = useCallback(() => {
    console.log('碰撞检测...');
    alert('碰撞检测功能开发中...');
  }, []);

  // 处理构件旋转
  const handleRotateElement = useCallback((expressID: number, axis: 'x' | 'y' | 'z', angle: number) => {
    // 通过Viewer3D的ref访问场景管理器
    console.log('旋转构件:', expressID, axis, angle);
  }, []);

  // 处理构件移动
  const handleMoveElement = useCallback((expressID: number, x: number, y: number, z: number) => {
    console.log('移动构件:', expressID, x, y, z);
  }, []);

  // 处理视图操作
  const handleFitView = useCallback(() => {
    viewerRef.current?.fitView();
  }, []);

  const handleResetView = useCallback(() => {
    viewerRef.current?.resetView();
  }, []);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      width: '100vw',
      height: '100vh',
      backgroundColor: '#1a1a1a',
    }}>
      {/* 隐藏的文件选择器 */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".ifc"
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />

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
            ref={viewerRef}
            onSelectionChange={handleSelectionChange}
            currentTool={currentTool}
            onModelLoaded={handleModelLoaded}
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
      }}
      >
        <span>
          {selectedElements.length > 0 
            ? `已选择 ${selectedElements.length} 个构件` 
            : `已加载 ${models.length} 个模型`}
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
