import { ToolType } from '../types';
import { Button, Space, Divider, Tooltip } from 'antd';
import { 
  FolderOpenOutlined, 
  SaveOutlined,
  SelectOutlined,
  RotateRightOutlined,
  DragOutlined,
  ColumnWidthOutlined,
  WarningOutlined,
  ExpandOutlined,
  HomeOutlined
} from '@ant-design/icons';

interface ToolbarProps {
  currentTool: ToolType;
  onToolChange: (tool: ToolType) => void;
  onOpenFile: () => void;
  onSaveFile: () => void;
  onCollisionCheck: () => void;
  onFitView?: () => void;
  onResetView?: () => void;
}

export const Toolbar = ({
  currentTool,
  onToolChange,
  onOpenFile,
  onSaveFile,
  onCollisionCheck,
  onFitView,
  onResetView,
}: ToolbarProps) => {
  const tools = [
    { type: 'select' as ToolType, label: '选择', icon: <SelectOutlined /> },
    { type: 'orbit' as ToolType, label: '旋转视图', icon: <RotateRightOutlined /> },
    { type: 'pan' as ToolType, label: '平移', icon: <DragOutlined /> },
    { type: 'measure' as ToolType, label: '测量', icon: <ColumnWidthOutlined /> },
  ];

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      padding: '8px 16px',
      backgroundColor: '#1f1f1f',
      borderBottom: '1px solid #303030',
      gap: '16px',
    }}>
      {/* 文件操作 */}
      <Space>
        <Tooltip title="打开 IFC 文件 (Ctrl+O)">
          <Button 
            type="primary" 
            icon={<FolderOpenOutlined />}
            onClick={onOpenFile}
          >
            打开
          </Button>
        </Tooltip>
        <Tooltip title="保存 IFC 文件 (Ctrl+S)">
          <Button 
            icon={<SaveOutlined />}
            onClick={onSaveFile}
          >
            保存
          </Button>
        </Tooltip>
      </Space>

      <Divider type="vertical" style={{ height: '24px', backgroundColor: '#303030' }} />

      {/* 工具 */}
      <Space>
        {tools.map(tool => (
          <Tooltip key={tool.type} title={tool.label}>
            <Button
              type={currentTool === tool.type ? 'primary' : 'default'}
              icon={tool.icon}
              onClick={() => onToolChange(tool.type)}
            />
          </Tooltip>
        ))}
      </Space>

      <Divider type="vertical" style={{ height: '24px', backgroundColor: '#303030' }} />

      {/* 分析工具 */}
      <Tooltip title="碰撞检测">
        <Button 
          icon={<WarningOutlined />}
          onClick={onCollisionCheck}
        >
          碰撞检测
        </Button>
      </Tooltip>

      <div style={{ flex: 1 }} />

      {/* 视图操作 */}
      <Space>
        <Tooltip title="适应窗口 (Ctrl+F)">
          <Button 
            icon={<ExpandOutlined />}
            onClick={onFitView}
          >
            适应窗口
          </Button>
        </Tooltip>
        <Tooltip title="重置视图 (Ctrl+R)">
          <Button 
            icon={<HomeOutlined />}
            onClick={onResetView}
          >
            重置视图
          </Button>
        </Tooltip>
      </Space>
    </div>
  );
};
