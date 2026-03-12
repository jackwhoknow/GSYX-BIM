// src/components/ModelingToolbar.tsx
// 建模工具栏 - 提供墙体、楼板、扫掠、放样等建模工具

import { useState } from 'react';
import { Button, Space, Divider, Tooltip, Drawer, Form, InputNumber, Select } from 'antd';
import { 
  BlockOutlined,
  BorderOutlined,
  ColumnWidthOutlined,
  NodeExpandOutlined,
  FunctionOutlined,
  PlusOutlined
} from '@ant-design/icons';
import type { BIMElement } from '../modeling/builders/WallBuilder';

const { Option } = Select;

interface ModelingToolbarProps {
  onCreateWall?: (type: 'straight' | 'arc') => void;
  onCreateSlab?: () => void;
  onCreateSweep?: () => void;
  onCreateLoft?: () => void;
  selectedElement?: BIMElement | null;
}

export const ModelingToolbar = ({
  onCreateWall,
  onCreateSlab,
  onCreateSweep,
  onCreateLoft,
  selectedElement
}: ModelingToolbarProps) => {
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [activeTool, setActiveTool] = useState<string | null>(null);

  const tools = [
    {
      key: 'wall',
      label: '墙体',
      icon: <BlockOutlined />,
      children: [
        { key: 'wall_straight', label: '直墙', onClick: () => onCreateWall?.('straight') },
        { key: 'wall_arc', label: '弧形墙', onClick: () => onCreateWall?.('arc') }
      ]
    },
    {
      key: 'slab',
      label: '楼板',
      icon: <BorderOutlined />,
      onClick: () => onCreateSlab?.()
    },
    {
      key: 'sweep',
      label: '扫掠',
      icon: <ColumnWidthOutlined />,
      onClick: () => {
        setActiveTool('sweep');
        setDrawerVisible(true);
        onCreateSweep?.();
      }
    },
    {
      key: 'loft',
      label: '放样',
      icon: <NodeExpandOutlined />,
      onClick: () => {
        setActiveTool('loft');
        setDrawerVisible(true);
        onCreateLoft?.();
      }
    }
  ];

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
          {tools.map(tool => (
            <Tooltip key={tool.key} title={tool.label} placement="right">
              {tool.children ? (
                <Select
                  style={{ width: '40px' }}
                  bordered={false}
                  dropdownMatchSelectWidth={false}
                  placeholder={tool.icon}
                >
                  {tool.children.map(child => (
                    <Option key={child.key} value={child.key}>
                      <Button 
                        type="text" 
                        size="small"
                        onClick={child.onClick}
                        style={{ color: '#fff' }}
                      >
                        {child.label}
                      </Button>
                    </Option>
                  ))}
                </Select>
              ) : (
                <Button
                  icon={tool.icon}
                  onClick={tool.onClick}
                  style={{ width: '40px', height: '40px' }}
                />
              )}
            </Tooltip>
          ))}
          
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

      {/* 建模参数抽屉 */}
      <Drawer
        title={activeTool === 'sweep' ? '扫掠建模' : activeTool === 'loft' ? '放样建模' : '建模参数'}
        placement="left"
        closable={true}
        onClose={() => setDrawerVisible(false)}
        open={drawerVisible}
        width={320}
        bodyStyle={{ backgroundColor: '#1f1f1f', padding: '16px' }}
        headerStyle={{ backgroundColor: '#1f1f1f', borderBottom: '1px solid #303030' }}
      >
        {activeTool === 'sweep' && <SweepForm />}
        {activeTool === 'loft' && <LoftForm />}
      </Drawer>
    </>
  );
};

/**
 * 扫掠参数表单
 */
const SweepForm = () => {
  return (
    <Form layout="vertical">
      <Form.Item label="路径类型">
        <Select defaultValue="line">
          <Option value="line">直线</Option>
          <Option value="arc">圆弧</Option>
          <Option value="polyline">多段线</Option>
        </Select>
      </Form.Item>
      
      <Form.Item label="路径长度 (mm)">
        <InputNumber style={{ width: '100%' }} defaultValue={5000} min={0} />
      </Form.Item>
      
      <Form.Item label="截面形状">
        <Select defaultValue="rectangle">
          <Option value="rectangle">矩形</Option>
          <Option value="circle">圆形</Option>
          <Option value="polygon">多边形</Option>
        </Select>
      </Form.Item>
      
      <Form.Item label="截面宽度 (mm)">
        <InputNumber style={{ width: '100%' }} defaultValue={200} min={0} />
      </Form.Item>
      
      <Form.Item label="截面高度 (mm)">
        <InputNumber style={{ width: '100%' }} defaultValue={3000} min={0} />
      </Form.Item>
    </Form>
  );
};

/**
 * 放样参数表单
 */
const LoftForm = () => {
  return (
    <Form layout="vertical">
      <Form.Item label="截面数量">
        <InputNumber style={{ width: '100%' }} defaultValue={2} min={2} max={10} />
      </Form.Item>
      
      <Form.Item label="平滑过渡">
        <Select defaultValue={true}>
          <Option value={true}>是</Option>
          <Option value={false}>否</Option>
        </Select>
      </Form.Item>
      
      <Form.Item label="分段数">
        <InputNumber style={{ width: '100%' }} defaultValue={16} min={4} max={64} />
      </Form.Item>
      
      <Form.Item label="起始截面">
        <Select defaultValue="rectangle">
          <Option value="rectangle">矩形</Option>
          <Option value="circle">圆形</Option>
        </Select>
      </Form.Item>
      
      <Form.Item label="结束截面">
        <Select defaultValue="rectangle">
          <Option value="rectangle">矩形</Option>
          <Option value="circle">圆形</Option>
        </Select>
      </Form.Item>
    </Form>
  );
};
