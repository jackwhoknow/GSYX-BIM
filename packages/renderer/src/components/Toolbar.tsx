import React from 'react';
import { ToolType } from '../types';

interface ToolbarProps {
  currentTool: ToolType;
  onToolChange: (tool: ToolType) => void;
  onOpenFile: () => void;
  onSaveFile: () => void;
  onCollisionCheck: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  currentTool,
  onToolChange,
  onOpenFile,
  onSaveFile,
  onCollisionCheck,
}) => {
  const tools: { type: ToolType; label: string; icon: string }[] = [
    { type: 'select', label: '选择', icon: '◉' },
    { type: 'orbit', label: '旋转视图', icon: '↻' },
    { type: 'pan', label: '平移', icon: '✥' },
    { type: 'measure', label: '测量', icon: '━' },
  ];

  return (
    <div className="toolbar" style={{
      display: 'flex',
      alignItems: 'center',
      padding: '8px 16px',
      backgroundColor: '#2a2a2a',
      borderBottom: '1px solid #3a3a3a',
      gap: '16px',
    }}>
      {/* 文件操作 */}
      <div style={{ display: 'flex', gap: '8px' }}>
        <button 
          className="btn btn-primary"
          onClick={onOpenFile}
          title="打开 IFC 文件 (Ctrl+O)"
        >
          📂 打开
        </button>
        <button 
          className="btn"
          onClick={onSaveFile}
          title="保存 IFC 文件 (Ctrl+S)"
        >
          💾 保存
        </button>
      </div>

      <div style={{ width: '1px', height: '24px', backgroundColor: '#3a3a3a' }} />

      {/* 工具 */}
      <div style={{ display: 'flex', gap: '4px' }}>
        {tools.map(tool => (
          <button
            key={tool.type}
            className="btn"
            onClick={() => onToolChange(tool.type)}
            title={tool.label}
            style={{
              backgroundColor: currentTool === tool.type ? '#0066cc' : undefined,
              minWidth: '36px',
            }}
          >
            {tool.icon}
          </button>
        ))}
      </div>

      <div style={{ width: '1px', height: '24px', backgroundColor: '#3a3a3a' }} />

      {/* 分析工具 */}
      <div style={{ display: 'flex', gap: '8px' }}>
        <button 
          className="btn"
          onClick={onCollisionCheck}
          title="碰撞检测"
        >
          ⚠️ 碰撞检测
        </button>
      </div>

      <div style={{ flex: 1 }} />

      {/* 视图操作 */}
      <div style={{ display: 'flex', gap: '8px' }}>
        <button 
          className="btn"
          onClick={() => window.electronAPI?.onViewFit(() => {})}
          title="适应窗口 (Ctrl+F)"
        >
          ⊡ 适应窗口
        </button>
        <button 
          className="btn"
          onClick={() => window.electronAPI?.onViewReset(() => {})}
          title="重置视图 (Ctrl+R)"
        >
          ⌂ 重置视图
        </button>
      </div>
    </div>
  );
};
