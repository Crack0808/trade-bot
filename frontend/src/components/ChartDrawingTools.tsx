/**
 * Chart Drawing Tools Component
 * 
 * 图表绘图工具组件 - 类似 DEXScreener 的左侧工具栏
 * 支持画线、箭头、文字标注等功能
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';

// 绘图工具类型
export type DrawingTool = 'cursor' | 'line' | 'horizontalLine' | 'verticalLine' | 'arrow' | 'text' | 'rectangle' | 'fibonacci';

// 绘图对象接口
export interface DrawingObject {
  id: string;
  type: DrawingTool;
  points: Array<{ x: number; y: number; time?: number; price?: number }>;
  color: string;
  lineWidth: number;
  text?: string;
  fontSize?: number;
  completed: boolean;
}

interface ChartDrawingToolsProps {
  onToolChange: (tool: DrawingTool) => void;
  onClearAll: () => void;
  onUndo: () => void;
  activeTool: DrawingTool;
  canUndo: boolean;
  className?: string;
}

// 工具配置
const TOOLS: Array<{
  id: DrawingTool;
  icon: React.ReactNode;
  label: string;
  shortcut?: string;
}> = [
  {
    id: 'cursor',
    label: '选择',
    shortcut: 'V',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" />
      </svg>
    ),
  },
  {
    id: 'line',
    label: '趋势线',
    shortcut: 'L',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 20L20 4" />
      </svg>
    ),
  },
  {
    id: 'horizontalLine',
    label: '水平线',
    shortcut: 'H',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 12h16" />
      </svg>
    ),
  },
  {
    id: 'verticalLine',
    label: '垂直线',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16" />
      </svg>
    ),
  },
  {
    id: 'arrow',
    label: '箭头',
    shortcut: 'A',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
      </svg>
    ),
  },
  {
    id: 'text',
    label: '文字',
    shortcut: 'T',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
      </svg>
    ),
  },
  {
    id: 'rectangle',
    label: '矩形',
    shortcut: 'R',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 18h16M4 6v12M20 6v12" />
      </svg>
    ),
  },
  {
    id: 'fibonacci',
    label: '斐波那契',
    shortcut: 'F',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
        <circle cx="6" cy="6" r="1" fill="currentColor" />
        <circle cx="10" cy="10" r="1" fill="currentColor" />
        <circle cx="16" cy="14" r="1" fill="currentColor" />
      </svg>
    ),
  },
];

// 颜色选项
const COLORS = [
  '#4ade80', // green
  '#f87171', // red
  '#60a5fa', // blue
  '#fbbf24', // yellow
  '#a78bfa', // purple
  '#f472b6', // pink
  '#ffffff', // white
];

/**
 * 图表绘图工具栏组件
 */
export function ChartDrawingToolbar({
  onToolChange,
  onClearAll,
  onUndo,
  activeTool,
  canUndo,
  className = '',
}: ChartDrawingToolsProps) {
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [selectedColor, setSelectedColor] = useState(COLORS[0]);

  // 键盘快捷键
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // 如果正在输入文字，不处理快捷键
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      const key = e.key.toUpperCase();
      const tool = TOOLS.find(t => t.shortcut === key);
      if (tool) {
        e.preventDefault();
        onToolChange(tool.id);
      }

      // Ctrl+Z 撤销
      if (e.ctrlKey && e.key === 'z') {
        e.preventDefault();
        onUndo();
      }

      // Delete 清除所有
      if (e.key === 'Delete' && e.shiftKey) {
        e.preventDefault();
        onClearAll();
      }

      // Escape 返回选择工具
      if (e.key === 'Escape') {
        onToolChange('cursor');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onToolChange, onUndo, onClearAll]);

  return (
    <div className={`flex flex-col gap-1 p-1 bg-gray-900/90 backdrop-blur-sm rounded-lg border border-gray-700 ${className}`}>
      {/* 绘图工具 */}
      {TOOLS.map((tool) => (
        <button
          key={tool.id}
          onClick={() => onToolChange(tool.id)}
          className={`p-2 rounded transition-colors relative group ${
            activeTool === tool.id
              ? 'bg-blue-600 text-white'
              : 'text-gray-400 hover:text-white hover:bg-gray-700'
          }`}
          title={`${tool.label}${tool.shortcut ? ` (${tool.shortcut})` : ''}`}
        >
          {tool.icon}
          {/* Tooltip */}
          <div className="absolute left-full ml-2 px-2 py-1 bg-gray-800 text-white text-xs rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
            {tool.label}
            {tool.shortcut && <span className="ml-1 text-gray-400">({tool.shortcut})</span>}
          </div>
        </button>
      ))}

      {/* 分隔线 */}
      <div className="h-px bg-gray-700 my-1"></div>

      {/* 颜色选择器 */}
      <div className="relative">
        <button
          onClick={() => setShowColorPicker(!showColorPicker)}
          className="p-2 rounded transition-colors text-gray-400 hover:text-white hover:bg-gray-700 group relative"
          title="颜色"
        >
          <div 
            className="w-4 h-4 rounded border border-gray-600"
            style={{ backgroundColor: selectedColor }}
          />
          <div className="absolute left-full ml-2 px-2 py-1 bg-gray-800 text-white text-xs rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
            颜色
          </div>
        </button>
        
        {showColorPicker && (
          <div className="absolute left-full ml-2 p-2 bg-gray-800 rounded-lg border border-gray-700 z-50">
            <div className="grid grid-cols-4 gap-1">
              {COLORS.map((color) => (
                <button
                  key={color}
                  onClick={() => {
                    setSelectedColor(color);
                    setShowColorPicker(false);
                  }}
                  className={`w-6 h-6 rounded border-2 transition-transform hover:scale-110 ${
                    selectedColor === color ? 'border-white' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 分隔线 */}
      <div className="h-px bg-gray-700 my-1"></div>

      {/* 撤销 */}
      <button
        onClick={onUndo}
        disabled={!canUndo}
        className={`p-2 rounded transition-colors group relative ${
          canUndo
            ? 'text-gray-400 hover:text-white hover:bg-gray-700'
            : 'text-gray-600 cursor-not-allowed'
        }`}
        title="撤销 (Ctrl+Z)"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
        </svg>
        <div className="absolute left-full ml-2 px-2 py-1 bg-gray-800 text-white text-xs rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
          撤销 (Ctrl+Z)
        </div>
      </button>

      {/* 清除所有 */}
      <button
        onClick={onClearAll}
        className="p-2 rounded transition-colors text-gray-400 hover:text-red-400 hover:bg-gray-700 group relative"
        title="清除所有 (Shift+Delete)"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
        </svg>
        <div className="absolute left-full ml-2 px-2 py-1 bg-gray-800 text-white text-xs rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
          清除所有
        </div>
      </button>
    </div>
  );
}

/**
 * 图表绘图画布组件
 * 覆盖在 lightweight-charts 上方的 Canvas 层
 */
interface ChartDrawingCanvasProps {
  width: number;
  height: number;
  activeTool: DrawingTool;
  drawings: DrawingObject[];
  onDrawingComplete: (drawing: DrawingObject) => void;
  onDrawingUpdate: (id: string, drawing: Partial<DrawingObject>) => void;
  chartRef?: any; // lightweight-charts 实例引用
  color?: string;
  lineWidth?: number;
}

export function ChartDrawingCanvas({
  width,
  height,
  activeTool,
  drawings,
  onDrawingComplete,
  onDrawingUpdate,
  chartRef,
  color = '#4ade80',
  lineWidth = 2,
}: ChartDrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentDrawing, setCurrentDrawing] = useState<DrawingObject | null>(null);
  const [textInput, setTextInput] = useState<{ x: number; y: number; visible: boolean }>({ x: 0, y: 0, visible: false });
  const [textValue, setTextValue] = useState('');

  // 生成唯一ID
  const generateId = () => `drawing-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  // 获取鼠标在画布上的位置
  const getMousePos = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }, []);

  // 绘制所有图形
  const drawAll = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 清除画布
    ctx.clearRect(0, 0, width, height);

    // 绘制所有已完成的图形
    drawings.forEach(drawing => {
      drawShape(ctx, drawing);
    });

    // 绘制当前正在绘制的图形
    if (currentDrawing) {
      drawShape(ctx, currentDrawing);
    }
  }, [drawings, currentDrawing, width, height]);

  // 绘制单个图形
  const drawShape = (ctx: CanvasRenderingContext2D, drawing: DrawingObject) => {
    ctx.strokeStyle = drawing.color;
    ctx.fillStyle = drawing.color;
    ctx.lineWidth = drawing.lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const points = drawing.points;
    if (points.length === 0) return;

    switch (drawing.type) {
      case 'line':
        if (points.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(points[0].x, points[0].y);
          ctx.lineTo(points[1].x, points[1].y);
          ctx.stroke();
        }
        break;

      case 'horizontalLine':
        ctx.beginPath();
        ctx.moveTo(0, points[0].y);
        ctx.lineTo(width, points[0].y);
        ctx.stroke();
        // 显示价格标签
        ctx.font = '11px Inter, sans-serif';
        ctx.fillStyle = drawing.color;
        ctx.fillText(`${points[0].y.toFixed(0)}`, width - 40, points[0].y - 5);
        break;

      case 'verticalLine':
        ctx.beginPath();
        ctx.moveTo(points[0].x, 0);
        ctx.lineTo(points[0].x, height);
        ctx.stroke();
        break;

      case 'arrow':
        if (points.length >= 2) {
          const [start, end] = points;
          const angle = Math.atan2(end.y - start.y, end.x - start.x);
          const arrowLength = 12;
          const arrowAngle = Math.PI / 6;

          // 画线
          ctx.beginPath();
          ctx.moveTo(start.x, start.y);
          ctx.lineTo(end.x, end.y);
          ctx.stroke();

          // 画箭头
          ctx.beginPath();
          ctx.moveTo(end.x, end.y);
          ctx.lineTo(
            end.x - arrowLength * Math.cos(angle - arrowAngle),
            end.y - arrowLength * Math.sin(angle - arrowAngle)
          );
          ctx.moveTo(end.x, end.y);
          ctx.lineTo(
            end.x - arrowLength * Math.cos(angle + arrowAngle),
            end.y - arrowLength * Math.sin(angle + arrowAngle)
          );
          ctx.stroke();
        }
        break;

      case 'text':
        if (drawing.text) {
          ctx.font = `${drawing.fontSize || 14}px Inter, sans-serif`;
          ctx.fillText(drawing.text, points[0].x, points[0].y);
        }
        break;

      case 'rectangle':
        if (points.length >= 2) {
          const [p1, p2] = points;
          ctx.strokeRect(
            Math.min(p1.x, p2.x),
            Math.min(p1.y, p2.y),
            Math.abs(p2.x - p1.x),
            Math.abs(p2.y - p1.y)
          );
          // 半透明填充
          ctx.fillStyle = drawing.color + '20';
          ctx.fillRect(
            Math.min(p1.x, p2.x),
            Math.min(p1.y, p2.y),
            Math.abs(p2.x - p1.x),
            Math.abs(p2.y - p1.y)
          );
        }
        break;

      case 'fibonacci':
        if (points.length >= 2) {
          const [p1, p2] = points;
          const fibLevels = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
          const priceRange = p2.y - p1.y;

          fibLevels.forEach((level, index) => {
            const y = p1.y + priceRange * level;
            ctx.globalAlpha = index === 0 || index === fibLevels.length - 1 ? 1 : 0.5;
            ctx.beginPath();
            ctx.moveTo(Math.min(p1.x, p2.x), y);
            ctx.lineTo(Math.max(p1.x, p2.x), y);
            ctx.stroke();
            
            // 标签
            ctx.font = '10px Inter, sans-serif';
            ctx.fillStyle = drawing.color;
            ctx.fillText(`${(level * 100).toFixed(1)}%`, Math.max(p1.x, p2.x) + 5, y + 4);
          });
          ctx.globalAlpha = 1;
        }
        break;
    }
  };

  // 鼠标按下
  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (activeTool === 'cursor') return;

    const pos = getMousePos(e);

    if (activeTool === 'text') {
      setTextInput({ x: pos.x, y: pos.y, visible: true });
      return;
    }

    setIsDrawing(true);
    const newDrawing: DrawingObject = {
      id: generateId(),
      type: activeTool,
      points: [pos],
      color,
      lineWidth,
      completed: false,
    };
    setCurrentDrawing(newDrawing);
  }, [activeTool, getMousePos, color, lineWidth]);

  // 鼠标移动
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !currentDrawing) return;

    const pos = getMousePos(e);
    
    // 更新当前绘图的第二个点
    setCurrentDrawing(prev => {
      if (!prev) return null;
      const newPoints = [...prev.points];
      if (newPoints.length === 1) {
        newPoints.push(pos);
      } else {
        newPoints[1] = pos;
      }
      return { ...prev, points: newPoints };
    });
  }, [isDrawing, currentDrawing, getMousePos]);

  // 鼠标释放
  const handleMouseUp = useCallback(() => {
    if (!isDrawing || !currentDrawing) return;

    setIsDrawing(false);
    
    // 完成绘制
    const completedDrawing = { ...currentDrawing, completed: true };
    onDrawingComplete(completedDrawing);
    setCurrentDrawing(null);
  }, [isDrawing, currentDrawing, onDrawingComplete]);

  // 处理文字输入
  const handleTextSubmit = useCallback(() => {
    if (!textValue.trim()) {
      setTextInput({ x: 0, y: 0, visible: false });
      setTextValue('');
      return;
    }

    const newDrawing: DrawingObject = {
      id: generateId(),
      type: 'text',
      points: [{ x: textInput.x, y: textInput.y }],
      color,
      lineWidth,
      text: textValue,
      fontSize: 14,
      completed: true,
    };
    onDrawingComplete(newDrawing);
    setTextInput({ x: 0, y: 0, visible: false });
    setTextValue('');
  }, [textValue, textInput, color, lineWidth, onDrawingComplete]);

  // 重绘
  useEffect(() => {
    drawAll();
  }, [drawAll]);

  // 监听画布尺寸变化
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = width;
      canvas.height = height;
      drawAll();
    }
  }, [width, height, drawAll]);

  return (
    <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 10 }}>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        className={`absolute inset-0 ${activeTool !== 'cursor' ? 'pointer-events-auto cursor-crosshair' : ''}`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />
      
      {/* 文字输入框 */}
      {textInput.visible && (
        <div
          className="absolute pointer-events-auto"
          style={{ left: textInput.x, top: textInput.y - 30 }}
        >
          <input
            type="text"
            value={textValue}
            onChange={(e) => setTextValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleTextSubmit();
              if (e.key === 'Escape') {
                setTextInput({ x: 0, y: 0, visible: false });
                setTextValue('');
              }
            }}
            onBlur={handleTextSubmit}
            autoFocus
            placeholder="输入文字..."
            className="px-2 py-1 bg-gray-800 border border-gray-600 rounded text-white text-sm focus:outline-none focus:border-blue-500"
            style={{ minWidth: '120px' }}
          />
        </div>
      )}
    </div>
  );
}

/**
 * 绘图状态管理 Hook
 */
export function useChartDrawings() {
  const [drawings, setDrawings] = useState<DrawingObject[]>([]);
  const [activeTool, setActiveTool] = useState<DrawingTool>('cursor');
  const [selectedColor, setSelectedColor] = useState('#4ade80');
  const [lineWidth, setLineWidth] = useState(2);
  const historyRef = useRef<DrawingObject[][]>([]);

  const addDrawing = useCallback((drawing: DrawingObject) => {
    // 保存历史记录
    historyRef.current.push([...drawings]);
    if (historyRef.current.length > 50) {
      historyRef.current.shift();
    }
    setDrawings(prev => [...prev, drawing]);
  }, [drawings]);

  const updateDrawing = useCallback((id: string, updates: Partial<DrawingObject>) => {
    setDrawings(prev => prev.map(d => d.id === id ? { ...d, ...updates } : d));
  }, []);

  const removeDrawing = useCallback((id: string) => {
    historyRef.current.push([...drawings]);
    setDrawings(prev => prev.filter(d => d.id !== id));
  }, [drawings]);

  const undo = useCallback(() => {
    const previousState = historyRef.current.pop();
    if (previousState) {
      setDrawings(previousState);
    }
  }, []);

  const clearAll = useCallback(() => {
    if (drawings.length > 0) {
      historyRef.current.push([...drawings]);
      setDrawings([]);
    }
  }, [drawings]);

  const canUndo = historyRef.current.length > 0;

  return {
    drawings,
    activeTool,
    setActiveTool,
    selectedColor,
    setSelectedColor,
    lineWidth,
    setLineWidth,
    addDrawing,
    updateDrawing,
    removeDrawing,
    undo,
    clearAll,
    canUndo,
  };
}

export default ChartDrawingToolbar;
