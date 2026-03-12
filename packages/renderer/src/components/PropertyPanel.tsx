import { useState } from 'react';
import { 
  Tabs, 
  Empty, 
  Descriptions, 
  InputNumber, 
  Button, 
  Space, 
  Typography, 
  List 
} from 'antd';
import { 
  ArrowLeftOutlined,
  ArrowRightOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined
} from '@ant-design/icons';
import { IFCElement, IFCModel } from '../types';

const { Title, Text } = Typography;

interface PropertyPanelProps {
  selectedElements: IFCElement[];
  models: IFCModel[];
  onRotateElement?: (expressID: number, axis: 'x' | 'y' | 'z', angle: number) => void;
  onMoveElement?: (expressID: number, x: number, y: number, z: number) => void;
}

export const PropertyPanel = ({
  selectedElements,
  models,
  onRotateElement,
  onMoveElement,
}: PropertyPanelProps) => {
  const [activeTab, setActiveTab] = useState('properties');
  const [rotateAngle, setRotateAngle] = useState(90);
  const [moveDistance, setMoveDistance] = useState(1000); // mm

  const selectedElement = selectedElements.length === 1 ? selectedElements[0] : null;

  const handleRotate = (axis: 'x' | 'y' | 'z') => {
    if (selectedElement && onRotateElement) {
      onRotateElement(selectedElement.expressID, axis, rotateAngle);
    }
  };

  const handleMove = (axis: 'x' | 'y' | 'z', direction: 1 | -1) => {
    if (selectedElement && onMoveElement) {
      const distance = moveDistance * direction;
      onMoveElement(
        selectedElement.expressID,
        axis === 'x' ? distance : 0,
        axis === 'y' ? distance : 0,
        axis === 'z' ? distance : 0
      );
    }
  };

  const cardStyle = {
    border: '1px solid #303030',
    borderRadius: '8px',
    padding: '12px',
    backgroundColor: '#2a2a2a',
    marginBottom: '16px'
  };

  const renderProperties = () => {
    if (selectedElements.length === 0) {
      return (
        <Empty 
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="请选择一个构件查看属性"
        />
      );
    }

    if (selectedElements.length > 1) {
      return (
        <Empty 
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={`已选择 ${selectedElements.length} 个构件`}
        />
      );
    }

    if (!selectedElement) return null;

    const items = [
      { key: 'id', label: 'ID', children: selectedElement.expressID },
      { key: 'type', label: '类型', children: selectedElement.type },
      { key: 'name', label: '名称', children: selectedElement.name },
    ];

    if (selectedElement.description) {
      items.push({
        key: 'description',
        label: '描述',
        children: selectedElement.description,
      });
    }

    return (
      <>
        <Descriptions 
          column={1} 
          size="small" 
          bordered
          items={items}
        />
        
        {Object.entries(selectedElement.properties).length > 0 && (
          <>
            <Title level={5} style={{ marginTop: 16, marginBottom: 8 }}>
              自定义属性
            </Title>
            <Descriptions column={1} size="small" bordered>
              {Object.entries(selectedElement.properties).map(([key, value]: [string, unknown]) => (
                <Descriptions.Item key={key} label={key}>
                  {String(value)}
                </Descriptions.Item>
              ))}
            </Descriptions>
          </>
        )}
      </>
    );
  };

  const renderTransform = () => {
    if (!selectedElement) {
      return (
        <Empty 
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="请选择一个构件进行变换"
        />
      );
    }

    return (
      <Space direction="vertical" style={{ width: '100%' }} size="large">
        {/* 旋转控制 */}
        <div style={cardStyle}>
          <div style={{ fontWeight: 'bold', marginBottom: '12px', color: '#fff' }}>
            旋转构件
          </div>
          <Space direction="vertical" style={{ width: '100%' }}>
            <div>
              <Text type="secondary">角度 (度)</Text>
              <InputNumber
                style={{ width: '100%', marginTop: 8 }}
                value={rotateAngle}
                onChange={(value: number | null) => setRotateAngle(value || 0)}
                min={-360}
                max={360}
              />
            </div>
            <Space style={{ width: '100%', justifyContent: 'space-between' }}>
              <Button onClick={() => handleRotate('x')}>X轴</Button>
              <Button onClick={() => handleRotate('y')}>Y轴</Button>
              <Button onClick={() => handleRotate('z')}>Z轴</Button>
            </Space>
          </Space>
        </div>

        {/* 移动控制 */}
        <div style={cardStyle}>
          <div style={{ fontWeight: 'bold', marginBottom: '12px', color: '#fff' }}>
            移动构件
          </div>
          <Space direction="vertical" style={{ width: '100%' }}>
            <div>
              <Text type="secondary">距离 (mm)</Text>
              <InputNumber
                style={{ width: '100%', marginTop: 8 }}
                value={moveDistance}
                onChange={(value: number | null) => setMoveDistance(value || 0)}
                min={0}
                step={100}
              />
            </div>
            <Space direction="vertical" style={{ width: '100%' }}>
              <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                <Button icon={<ArrowLeftOutlined />} onClick={() => handleMove('x', -1)}>X-</Button>
                <Button icon={<ArrowRightOutlined />} onClick={() => handleMove('x', 1)}>X+</Button>
              </Space>
              <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                <Button icon={<ArrowDownOutlined />} onClick={() => handleMove('y', -1)}>Y-</Button>
                <Button icon={<ArrowUpOutlined />} onClick={() => handleMove('y', 1)}>Y+</Button>
              </Space>
              <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                <Button onClick={() => handleMove('z', -1)}>Z-</Button>
                <Button onClick={() => handleMove('z', 1)}>Z+</Button>
              </Space>
            </Space>
          </Space>
        </div>
      </Space>
    );
  };

  const items = [
    {
      key: 'properties',
      label: '属性',
      children: renderProperties(),
    },
    {
      key: 'transform',
      label: '变换',
      children: renderTransform(),
    },
  ];

  return (
    <div style={{
      width: '320px',
      backgroundColor: '#1f1f1f',
      borderLeft: '1px solid #303030',
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
    }}
    >
      <Title 
        level={5} 
        style={{ 
          margin: 0, 
          padding: '12px 16px',
          borderBottom: '1px solid #303030',
          color: '#fff'
        }}
      >
        属性面板
      </Title>

      <div style={{ flex: 1, overflow: 'auto', padding: '16px' }}>
        <Tabs 
          activeKey={activeTab} 
          onChange={setActiveTab}
          items={items}
          style={{ color: '#fff' }}
        />
      </div>

      {/* 模型列表 */}
      <div 
        style={{ 
          borderTop: '1px solid #303030',
          padding: '12px 16px',
        }}
      >
        <div style={{ fontWeight: 'bold', marginBottom: '12px', color: '#aaa' }}>
          已加载模型 ({models.length})
        </div>
        <List
          size="small"
          dataSource={models}
          renderItem={(model) => (
            <List.Item>
              <List.Item.Meta
                title={<Text style={{ color: '#fff' }}>{model.name}</Text>}
                description={<Text type="secondary">{model.elements.length} 个构件</Text>}
              />
            </List.Item>
          )}
        />
      </div>
    </div>
  );
};
