/**
 * K-line Chart Component
 * 
 * Displays candlestick charts for token price data
 */

import { useEffect, useRef, useState } from 'react';
import type { Token } from './TokenSearch';

interface KlineData {
  timestamp: number;
  open: string;
  high: string;
  low: string;
  close: string;
  volume: string;
}

interface KlineChartProps {
  tokenIn: Token;
  tokenOut: Token;
  timeframe?: string;
  onTimeframeChange?: (timeframe: string) => void;
  className?: string;
}

export function KlineChart({ tokenIn, tokenOut, timeframe = '1h', onTimeframeChange, className = "" }: KlineChartProps) {
  const [klineData, setKlineData] = useState<KlineData[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentPrice, setCurrentPrice] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch K-line data
  const fetchKlineData = async () => {
    setIsLoading(true);
    setError(null);
    
    try {
      const response = await fetch(
        `http://localhost:3001/api/trading-bot/market/klines?tokenIn=${tokenIn.address}&tokenOut=${tokenOut.address}&chainId=${tokenIn.chainId}&timeframe=${timeframe}&limit=100`
      );
      
      if (response.ok) {
        const data = await response.json();
        const newKlines = data.klines || [];
        setKlineData(newKlines);
        
        // Update current price
        if (newKlines.length > 0) {
          setCurrentPrice(newKlines[newKlines.length - 1].close);
        }
      } else {
        throw new Error(`Failed to fetch K-line data: ${response.statusText}`);
      }
    } catch (err) {
      console.error('Error fetching K-line data:', err);
      setError(err instanceof Error ? err.message : 'Failed to load chart data');
      setKlineData([]);
    } finally {
      setIsLoading(false);
    }
  };

  // Draw simple candlestick chart
  const drawChart = () => {
    const canvas = canvasRef.current;
    if (!canvas || klineData.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Set canvas size
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

    const width = rect.width;
    const height = rect.height;
    const paddingLeft = 80; // More space for price labels
    const paddingRight = 20;
    const paddingTop = 20;
    const paddingBottom = 40; // Space for time labels
    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;

    // Clear canvas
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(0, 0, width, height);

    // Calculate price range with some padding
    const prices = klineData.flatMap(k => [
      parseFloat(k.open),
      parseFloat(k.high),
      parseFloat(k.low),
      parseFloat(k.close)
    ]);
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    const priceRange = maxPrice - minPrice;
    const pricePadding = priceRange * 0.1; // 10% padding
    const adjustedMinPrice = minPrice - pricePadding;
    const adjustedMaxPrice = maxPrice + pricePadding;
    const adjustedPriceRange = adjustedMaxPrice - adjustedMinPrice;

    if (adjustedPriceRange === 0) return;

    // Draw grid lines
    ctx.strokeStyle = '#374151';
    ctx.lineWidth = 1;
    
    // Horizontal grid lines (price levels)
    const priceGridLines = 8;
    for (let i = 0; i <= priceGridLines; i++) {
      const y = paddingTop + (chartHeight / priceGridLines) * i;
      ctx.beginPath();
      ctx.moveTo(paddingLeft, y);
      ctx.lineTo(width - paddingRight, y);
      ctx.stroke();
    }

    // Vertical grid lines (time)
    const timeGridLines = 6;
    for (let i = 0; i <= timeGridLines; i++) {
      const x = paddingLeft + (chartWidth / timeGridLines) * i;
      ctx.beginPath();
      ctx.moveTo(x, paddingTop);
      ctx.lineTo(x, height - paddingBottom);
      ctx.stroke();
    }

    // Draw candlesticks
    const candleWidth = Math.max(chartWidth / klineData.length * 0.8, 2);
    const candleSpacing = chartWidth / klineData.length;

    klineData.forEach((candle, index) => {
      const x = paddingLeft + (index + 0.5) * candleSpacing;
      const open = parseFloat(candle.open);
      const high = parseFloat(candle.high);
      const low = parseFloat(candle.low);
      const close = parseFloat(candle.close);

      // Calculate y positions
      const openY = paddingTop + chartHeight - ((open - adjustedMinPrice) / adjustedPriceRange) * chartHeight;
      const highY = paddingTop + chartHeight - ((high - adjustedMinPrice) / adjustedPriceRange) * chartHeight;
      const lowY = paddingTop + chartHeight - ((low - adjustedMinPrice) / adjustedPriceRange) * chartHeight;
      const closeY = paddingTop + chartHeight - ((close - adjustedMinPrice) / adjustedPriceRange) * chartHeight;

      const isGreen = close >= open;
      const color = isGreen ? '#10b981' : '#ef4444';
      
      // Draw wick (high-low line)
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, highY);
      ctx.lineTo(x, lowY);
      ctx.stroke();

      // Draw body (open-close rectangle)
      const bodyTop = Math.min(openY, closeY);
      const bodyHeight = Math.abs(closeY - openY) || 1;

      ctx.fillStyle = color;
      ctx.fillRect(x - candleWidth / 2, bodyTop, candleWidth, bodyHeight);
    });

    // Draw price labels on the left
    ctx.fillStyle = '#9ca3af';
    ctx.font = '11px monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    
    for (let i = 0; i <= priceGridLines; i++) {
      const price = adjustedMaxPrice - (adjustedPriceRange / priceGridLines) * i;
      const y = paddingTop + (chartHeight / priceGridLines) * i;
      ctx.fillText(price.toFixed(2), paddingLeft - 5, y);
    }

    // Draw time labels at the bottom
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const timeStep = Math.max(1, Math.floor(klineData.length / 6));
    
    for (let i = 0; i < klineData.length; i += timeStep) {
      const x = paddingLeft + (i + 0.5) * candleSpacing;
      const timestamp = klineData[i].timestamp;
      const date = new Date(timestamp * 1000);
      const timeStr = date.toLocaleTimeString('zh-CN', { 
        hour: '2-digit', 
        minute: '2-digit'
      });
      ctx.fillText(timeStr, x, height - paddingBottom + 5);
    }

    // Draw current price line
    if (currentPrice) {
      const price = parseFloat(currentPrice);
      const priceY = paddingTop + chartHeight - ((price - adjustedMinPrice) / adjustedPriceRange) * chartHeight;
      
      // Price line
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(paddingLeft, priceY);
      ctx.lineTo(width - paddingRight, priceY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Price label
      ctx.fillStyle = '#3b82f6';
      ctx.fillRect(width - paddingRight, priceY - 10, paddingRight, 20);
      ctx.fillStyle = 'white';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(price.toFixed(2), width - paddingRight / 2, priceY);
    }
  };

  // Fetch data when props change
  useEffect(() => {
    fetchKlineData();
    
    // Set up auto-refresh based on timeframe
    const refreshInterval = {
      '1m': 10000,   // 10 seconds
      '5m': 30000,   // 30 seconds  
      '15m': 60000,  // 1 minute
      '1h': 300000,  // 5 minutes
      '4h': 600000,  // 10 minutes
      '1d': 1800000, // 30 minutes
    }[timeframe] || 60000;

    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }

    intervalRef.current = setInterval(() => {
      fetchKlineData();
    }, refreshInterval);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [tokenIn.address, tokenOut.address, tokenIn.chainId, timeframe]);

  // Redraw chart when data changes
  useEffect(() => {
    if (klineData.length > 0) {
      drawChart();
    }
  }, [klineData]);

  // Handle canvas resize and cleanup
  useEffect(() => {
    const handleResize = () => {
      if (klineData.length > 0) {
        setTimeout(drawChart, 100);
      }
    };

    window.addEventListener('resize', handleResize);
    
    // Cleanup function
    return () => {
      window.removeEventListener('resize', handleResize);
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [klineData]);

  return (
    <div className={`bg-gray-900 rounded-lg p-4 ${className}`}>
      {/* Chart Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <h3 className="text-lg font-semibold text-white">
            {tokenIn.symbol}/{tokenOut.symbol}
          </h3>
          <span className="text-sm text-gray-400">
            {timeframe.toUpperCase()}
          </span>
        </div>
        
        {/* Timeframe Selector */}
        <div className="flex gap-1">
          {['1m', '5m', '15m', '1h', '4h', '1d'].map((tf) => (
            <button
              key={tf}
              onClick={() => onTimeframeChange?.(tf)}
              className={`px-2 py-1 text-xs rounded transition-colors ${
                tf === timeframe
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
            >
              {tf.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* Chart Content */}
      <div className="relative h-80">
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-900/50">
            <div className="flex items-center gap-2 text-gray-400">
              <div className="w-5 h-5 border-2 border-gray-400 border-t-blue-500 rounded-full animate-spin" />
              <span>加载图表数据...</span>
            </div>
          </div>
        )}

        {error && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
            <div className="text-center">
              <div className="text-red-400 mb-2">📊</div>
              <div className="text-red-400 text-sm">{error}</div>
              <button
                onClick={fetchKlineData}
                className="mt-2 px-3 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700 transition-colors"
              >
                重试
              </button>
            </div>
          </div>
        )}

        {!isLoading && !error && klineData.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
            <div className="text-center text-gray-400">
              <div className="text-2xl mb-2">📈</div>
              <div className="text-sm">暂无图表数据</div>
            </div>
          </div>
        )}

        <canvas
          ref={canvasRef}
          className="w-full h-full"
          style={{ display: klineData.length > 0 ? 'block' : 'none' }}
        />
      </div>

      {/* Chart Info */}
      {klineData.length > 0 && (
        <div className="mt-4 flex items-center justify-between text-xs text-gray-400">
          <div className="flex items-center gap-4">
            <span>数据点: {klineData.length}</span>
            <span>
              最新价格: {currentPrice ? 
                parseFloat(currentPrice).toFixed(6) : 
                'N/A'
              }
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
            <span>实时更新</span>
          </div>
        </div>
      )}
    </div>
  );
}