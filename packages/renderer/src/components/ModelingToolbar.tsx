// src/components/ModelingToolbar.tsx
// 建模工具栏 - 简化版

import { useState } from 'react';
import { Button, Space, Divider, Tooltip, Drawer, Form, InputNumber } from 'antd';
import { 
  BlockOutlined,
  BorderOutlined,
  ColumnWidthOutlined,
  NodeExpandOutlined,
  PlusOutlined
} from '@ant-design/icons';

interface ModelingToolbarProps {
  onCreateWall?: (type: 'straight' | 'arc') => void;
  onCreateSlab?: () => void;
  onCreateSweep?: () => void;
  onCreateLoft?: () => void;
}

export const ModelingToolbar = ({
  onCreateWall,
  onCreateSlab,
  onCreateSweep,
  onCreateLoft: _onCreateLoft
}: ModelingToolbarProps) => {
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [activeTool, setActiveTool] = useState<string | null>(null);

  return (
    <>
      <div style={{
        position: 'absolute',
        left: '16px',
        top: '50%',
        transform: 'translateY(-50%)',
        backgroundColor: '#1f1f1f',
        border: '1px solid #303030',
        borderRadius: '8px',
        padding: '8px',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        zIndex: 100
      }}>
        <Space direction="vertical">
          <Tooltip title="直墙" placement="right">
            <Button
              icon={<BlockOutlined />}
              onClick={() => onCreateWall?.('straight')}
              style={{ width: '40px', height: '40px' }}
            />
          </Tooltip>

          <Tooltip title="弧形墙" placement="right">
            <Button
              icon={<BorderOutlined />}
              onClick={() => onCreateWall?.('arc')}
              style={{ width: '40px', height: '40px' }}
            />
          </Tooltip>

          <Tooltip title="楼板" placement="right">
            <Button
              icon={<ColumnWidthOutlined />}
              onClick={onCreateSlab}
              style={{ width: '40px', height: '40px' }}
            />
          </Tooltip>

          <Tooltip title="扫掠" placement="right">
            <Button
              icon={<NodeExpandOutlined />}
              onClick={() => {
                setActiveTool('sweep');
                setDrawerVisible(true);
                onCreateSweep?.();
              }}
              style={{ width: '40px', height: '40px' }}
            />
          </Tooltip>
          
          <Divider style={{ margin: '8px 0', backgroundColor: '#303030' }} />
          
          <Tooltip title="添加构件" placement="right">
            <Button
              icon={<PlusOutlined />}
              type="primary"
              style={{ width: '40px', height: '40px' }}
            />
          </Tooltip>
        </Space>
      </div>

      <Drawer
        title={activeTool === 'sweep' ? '扫掠建模' : '建模参数'}
        placement="left"
        closable={true}
        onClose={() => setDrawerVisible(false)}
        open={drawerVisible}
        width={320}
        styles={{ 
          body: { backgroundColor: '#1f1f1f', padding: '16px' },
          header: { backgroundColor: '#1f1f1f', borderBottom: '1px solid #303030' }
        }}
      >
        {activeTool === 'sweep' && <SweepForm />}
      </Drawer>
    </>
  );
};

const SweepForm = () => (
  <Form layout="vertical">
    <Form.Item label="路径长度 (mm)">
      <InputNumber style={{ width: '100%' }} defaultValue={5000} min={0} />
    </Form.Item>
    
    <Form.Item label="截面宽度 (mm)">
      <InputNumber style={{ width: '100%' }} defaultValue={200} min={0} />
    </Form.Item>
    
    <Form.Item label="截面高度 (mm)">
      <InputNumber style={{ width: '100%' }} defaultValue={3000} min={0} />
    </Form.Item>
  </Form>
);
