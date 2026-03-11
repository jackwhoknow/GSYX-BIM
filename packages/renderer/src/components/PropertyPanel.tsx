import React, { useState } from 'react';
import { IFCElement, IFCModel } from '../types';

interface PropertyPanelProps {
  selectedElements: IFCElement[];
  models: IFCModel[];
  onRotateElement?: (expressID: number, axis: 'x' | 'y' | 'z', angle: number) => void;
  onMoveElement?: (expressID: number, x: number, y: number, z: number) => void;
}

export const PropertyPanel: React.FC<PropertyPanelProps> = ({
  selectedElements,
  models,
  onRotateElement,
  onMoveElement,
}) => {
  const [activeTab, setActiveTab] = useState<'properties' | 'transform'>('properties');
  const [rotateAngle, setRotateAngle] = useState(90);
  const [moveDistance, setMoveDistance] = useState(1);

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

  return (
    <div style={{
      width: '300px',
      backgroundColor: '#2a2a2a',
      borderLeft: '1px solid #3a3a3a',
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
    }}>
      {/* 标题 */}
      <div style={{
        padding: '12px 16px',
        borderBottom: '1px solid #3a3a3a',
        fontWeight: 600,
        fontSize: '14px',
      }}>
        属性面板
      </div>

      {/* 标签页 */}
      <div style={{
        display: 'flex',
        borderBottom: '1px solid #3a3a3a',
      }}>
        <button
          className="btn"
          onClick={() => setActiveTab('properties')}
          style={{
            flex: 1,
            borderRadius: 0,
            backgroundColor: activeTab === 'properties' ? '#3a3a3a' : 'transparent',
          }}
        >
          属性
        </button>
        <button
          className="btn"
          onClick={() => setActiveTab('transform')}
          style={{
            flex: 1,
            borderRadius: 0,
            backgroundColor: activeTab === 'transform' ? '#3a3a3a' : 'transparent',
          }}
        >
          变换
        </button>
      </div>

      {/* 内容区域 */}
      <div style={{ flex: 1, overflow: 'auto', padding: '16px' }}>
        {selectedElements.length === 0 ? (
          <div style={{ color: '#888', textAlign: 'center', marginTop: '40px' }}>
            请选择一个构件查看属性
          </div>
        ) : selectedElements.length > 1 ? (
          <div style={{ color: '#888', textAlign: 'center', marginTop: '40px' }}>
            已选择 {selectedElements.length} 个构件
          </div>
        ) : activeTab === 'properties' ? (
          <div className="property-list">
            <div className="property-item">
              <span className="property-label">ID</span>
              <span className="property-value">{selectedElement.expressID}</span>
            </div>
            <div className="property-item">
              <span className="property-label">类型</span>
              <span className="property-value">{selectedElement.type}</span>
            </div>
            <div className="property-item">
              <span className="property-label">名称</span>
              <span className="property-value">{selectedElement.name}</span>
            </div>
            {selectedElement.description && (
              <div className="property-item">
                <span className="property-label">描述</span>
                <span className="property-value">{selectedElement.description}</span>
              </div>
            )}
            
            {/* 自定义属性 */}
            {Object.entries(selectedElement.properties).length > 0 && (
              <>
                <div style={{ marginTop: '16px', fontWeight: 600, fontSize: '12px', color: '#aaa' }}>
                  自定义属性
                </div>
                {Object.entries(selectedElement.properties).map(([key, value]) => (
                  <div key={key} className="property-item">
                    <span className="property-label">{key}</span>
                    <span className="property-value">{String(value)}</span>
                  </div>
                ))}
              </>
            )}
          </div>
        ) : (
          <div>
            {/* 旋转控制 */}
            <div style={{ marginBottom: '24px' }}>
              <div style={{ fontWeight: 600, fontSize: '12px', color: '#aaa', marginBottom: '12px' }}>
                旋转构件
              </div>
              <div style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', fontSize: '12px', color: '#888', marginBottom: '4px' }}>
                  角度 (度)
                </label>
                <input
                  type="number"
                  value={rotateAngle}
                  onChange={(e) => setRotateAngle(Number(e.target.value))}
                  style={{
                    width: '100%',
                    padding: '8px',
                    backgroundColor: '#333',
                    border: '1px solid #444',
                    borderRadius: '4px',
                    color: '#fff',
                  }}
                />
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button className="btn" onClick={() => handleRotate('x')} style={{ flex: 1 }}>
                  绕 X 轴
                </button>
                <button className="btn" onClick={() => handleRotate('y')} style={{ flex: 1 }}>
                  绕 Y 轴
                </button>
                <button className="btn" onClick={() => handleRotate('z')} style={{ flex: 1 }}>
                  绕 Z 轴
                </button>
              </div>
            </div>

            {/* 移动控制 */}
            <div>
              <div style={{ fontWeight: 600, fontSize: '12px', color: '#aaa', marginBottom: '12px' }}>
                移动构件
              </div>
              <div style={{ marginBottom: '12px' }}>
                <label style={{ display: 'block', fontSize: '12px', color: '#888', marginBottom: '4px' }}>
                  距离 (米)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={moveDistance}
                  onChange={(e) => setMoveDistance(Number(e.target.value))}
                  style={{
                    width: '100%',
                    padding: '8px',
                    backgroundColor: '#333',
                    border: '1px solid #444',
                    borderRadius: '4px',
                    color: '#fff',
                  }}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button className="btn" onClick={() => handleMove('x', -1)} style={{ flex: 1 }}>
                    ← X
                  </button>
                  <button className="btn" onClick={() => handleMove('x', 1)} style={{ flex: 1 }}>
                    X →
                  </button>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button className="btn" onClick={() => handleMove('y', -1)} style={{ flex: 1 }}>
                    ← Y
                  </button>
                  <button className="btn" onClick={() => handleMove('y', 1)} style={{ flex: 1 }}>
                    Y →
                  </button>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button className="btn" onClick={() => handleMove('z', -1)} style={{ flex: 1 }}>
                    ← Z
                  </button>
                  <button className="btn" onClick={() => handleMove('z', 1)} style={{ flex: 1 }}>
                    Z →
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 模型列表 */}
      <div style={{
        borderTop: '1px solid #3a3a3a',
        padding: '12px 16px',
        maxHeight: '200px',
        overflow: 'auto',
      }}>
        <div style={{ fontWeight: 600, fontSize: '12px', color: '#aaa', marginBottom: '8px' }}>
          已加载模型 ({models.length})
        </div>
        {models.map(model => (
          <div
            key={model.id}
            style={{
              padding: '8px',
              backgroundColor: '#333',
              borderRadius: '4px',
              marginBottom: '4px',
              fontSize: '12px',
            }}
          >
            <div style={{ color: '#fff' }}>{model.name}</div>
            <div style={{ color: '#888', fontSize: '10px' }}>
              {model.elements.length} 个构件
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
