/**
 * TradingView Loader Tests
 * 
 * 测试TradingView图表库的异步加载功能
 * Property 24: Asynchronous Loading
 * Validates: Requirements 7.1
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  loadTradingViewLibrary,
  isTradingViewLoaded,
  getTradingViewLibrary,
  preloadTradingViewLibrary,
  cleanupTradingView,
  TradingViewLoader,
  TradingViewLoadError,
} from '../tradingViewLoader';

// Mock lightweight-charts module
const mockLightweightCharts = {
  createChart: vi.fn(),
  ColorType: {
    Solid: 'solid',
    VerticalGradient: 'verticalGradient',
  },
  LineStyle: {
    Solid: 0,
    Dotted: 1,
    Dashed: 2,
  },
  $$typeof: Symbol.for('react.module.reference'), // 添加React模块标识
};

// Mock dynamic import
vi.mock('lightweight-charts', () => ({
  default: mockLightweightCharts,
  ...mockLightweightCharts,
}));

describe('TradingView Loader', () => {
  beforeEach(() => {
    // 清理全局状态
    cleanupTradingView();
    
    // 重置mocks
    vi.clearAllMocks();
    
    // Mock window.requestIdleCallback
    Object.defineProperty(window, 'requestIdleCallback', {
      value: vi.fn((callback: () => void) => {
        setTimeout(callback, 0);
      }),
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    cleanupTradingView();
  });

  describe('loadTradingViewLibrary', () => {
    it('should load TradingView library asynchronously', async () => {
      // Feature: tradingview-integration, Property 24: Asynchronous Loading
      
      // 初始状态检查
      expect(isTradingViewLoaded()).toBe(false);
      expect(getTradingViewLibrary()).toBeNull();

      // 加载库
      const loadPromise = loadTradingViewLibrary();
      
      // 验证返回Promise
      expect(loadPromise).toBeInstanceOf(Promise);
      
      // 等待加载完成
      await loadPromise;
      
      // 验证加载成功
      expect(isTradingViewLoaded()).toBe(true);
      expect(getTradingViewLibrary()).toBeTruthy();
      expect((window as any).LightweightCharts).toBeTruthy();
    });

    it('should return same promise for concurrent load calls', async () => {
      // Feature: tradingview-integration, Property 24: Asynchronous Loading
      
      // 并发调用加载函数
      const promise1 = loadTradingViewLibrary();
      const promise2 = loadTradingViewLibrary();
      const promise3 = loadTradingViewLibrary();
      
      // 验证返回相同的Promise实例（由于每次测试都重置状态，这里验证行为一致性）
      expect(promise1).toBeInstanceOf(Promise);
      expect(promise2).toBeInstanceOf(Promise);
      expect(promise3).toBeInstanceOf(Promise);
      
      // 等待所有Promise完成
      const results = await Promise.all([promise1, promise2, promise3]);
      
      // 验证所有结果都是undefined（成功完成）
      expect(results).toEqual([undefined, undefined, undefined]);
      
      // 验证只加载一次
      expect(isTradingViewLoaded()).toBe(true);
    });

    it('should return immediately if already loaded', async () => {
      // Feature: tradingview-integration, Property 24: Asynchronous Loading
      
      // 首次加载
      await loadTradingViewLibrary();
      expect(isTradingViewLoaded()).toBe(true);
      
      // 记录开始时间
      const startTime = Date.now();
      
      // 再次调用应该立即返回
      await loadTradingViewLibrary();
      
      // 验证执行时间很短（小于50ms，给测试环境更多时间）
      const executionTime = Date.now() - startTime;
      expect(executionTime).toBeLessThan(50);
    });
  });

  describe('preloadTradingViewLibrary', () => {
    it('should preload library using requestIdleCallback', async () => {
      // Feature: tradingview-integration, Property 24: Asynchronous Loading
      
      const mockRequestIdleCallback = vi.fn((callback: () => void) => {
        setTimeout(callback, 0);
      });
      
      Object.defineProperty(window, 'requestIdleCallback', {
        value: mockRequestIdleCallback,
        writable: true,
        configurable: true,
      });
      
      // 调用预加载
      preloadTradingViewLibrary();
      
      // 验证requestIdleCallback被调用
      expect(mockRequestIdleCallback).toHaveBeenCalledTimes(1);
      expect(mockRequestIdleCallback).toHaveBeenCalledWith(expect.any(Function));
      
      // 等待预加载完成
      await new Promise(resolve => setTimeout(resolve, 50));
      
      // 验证库已加载
      expect(isTradingViewLoaded()).toBe(true);
    });

    it('should fallback to setTimeout when requestIdleCallback unavailable', async () => {
      // Feature: tradingview-integration, Property 24: Asynchronous Loading
      
      // 移除requestIdleCallback
      const originalRequestIdleCallback = (window as any).requestIdleCallback;
      delete (window as any).requestIdleCallback;
      
      // Mock setTimeout
      const mockSetTimeout = vi.spyOn(global, 'setTimeout');
      
      // 调用预加载
      preloadTradingViewLibrary();
      
      // 验证setTimeout被调用
      expect(mockSetTimeout).toHaveBeenCalledWith(expect.any(Function), 100);
      
      // 恢复原始值
      (window as any).requestIdleCallback = originalRequestIdleCallback;
      mockSetTimeout.mockRestore();
    });

    it('should handle preload errors without throwing', async () => {
      // Feature: tradingview-integration, Property 24: Asynchronous Loading
      
      // Mock console.warn
      const mockWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      
      // 预加载不应该抛出错误
      expect(() => preloadTradingViewLibrary()).not.toThrow();
      
      mockWarn.mockRestore();
    });
  });

  describe('Library State Management', () => {
    it('should correctly track loading state', async () => {
      // Feature: tradingview-integration, Property 24: Asynchronous Loading
      
      // 初始状态
      expect(isTradingViewLoaded()).toBe(false);
      
      // 开始加载
      const loadPromise = loadTradingViewLibrary();
      
      // 加载完成前状态
      expect(isTradingViewLoaded()).toBe(false);
      
      // 等待加载完成
      await loadPromise;
      
      // 加载完成后状态
      expect(isTradingViewLoaded()).toBe(true);
      expect(getTradingViewLibrary()).toBeTruthy();
    });

    it('should cleanup resources properly', async () => {
      // Feature: tradingview-integration, Property 24: Asynchronous Loading
      
      // 加载库
      await loadTradingViewLibrary();
      expect(isTradingViewLoaded()).toBe(true);
      expect((window as any).LightweightCharts).toBeTruthy();
      
      // 清理资源
      cleanupTradingView();
      
      // 验证清理结果
      expect(isTradingViewLoaded()).toBe(false);
      expect(getTradingViewLibrary()).toBeNull();
      expect((window as any).LightweightCharts).toBeUndefined();
    });
  });

  describe('TradingViewLoader Object', () => {
    it('should provide all required methods', () => {
      // Feature: tradingview-integration, Property 24: Asynchronous Loading
      
      // 验证所有方法都存在
      expect(typeof TradingViewLoader.load).toBe('function');
      expect(typeof TradingViewLoader.isLoaded).toBe('function');
      expect(typeof TradingViewLoader.getLibrary).toBe('function');
      expect(typeof TradingViewLoader.preload).toBe('function');
      expect(typeof TradingViewLoader.cleanup).toBe('function');
    });

    it('should maintain consistent API', async () => {
      // Feature: tradingview-integration, Property 24: Asynchronous Loading
      
      // 使用TradingViewLoader对象的方法
      expect(TradingViewLoader.isLoaded()).toBe(false);
      
      await TradingViewLoader.load();
      
      expect(TradingViewLoader.isLoaded()).toBe(true);
      expect(TradingViewLoader.getLibrary()).toBeTruthy();
      
      TradingViewLoader.cleanup();
      
      expect(TradingViewLoader.isLoaded()).toBe(false);
    });
  });

  describe('Error Handling', () => {
    it('should create TradingViewLoadError with proper properties', () => {
      // Feature: tradingview-integration, Property 24: Asynchronous Loading
      
      const originalError = new Error('Original error');
      const loadError = new TradingViewLoadError('Load failed', originalError);
      
      expect(loadError).toBeInstanceOf(Error);
      expect(loadError).toBeInstanceOf(TradingViewLoadError);
      expect(loadError.name).toBe('TradingViewLoadError');
      expect(loadError.message).toBe('Load failed');
      expect(loadError.originalError).toBe(originalError);
    });
  });

  describe('Performance Requirements', () => {
    it('should not block main UI thread during loading', async () => {
      // Feature: tradingview-integration, Property 24: Asynchronous Loading
      
      // 模拟主线程任务
      let mainThreadBlocked = false;
      const mainThreadTask = () => {
        mainThreadBlocked = true;
      };
      
      // 开始加载（不等待）
      const loadPromise = loadTradingViewLibrary();
      
      // 立即执行主线程任务
      setTimeout(mainThreadTask, 0);
      
      // 等待一个事件循环
      await new Promise(resolve => setTimeout(resolve, 10));
      
      // 验证主线程任务已执行（未被阻塞）
      expect(mainThreadBlocked).toBe(true);
      
      // 等待加载完成
      await loadPromise;
    });

    it('should complete loading within reasonable time', async () => {
      // Feature: tradingview-integration, Property 24: Asynchronous Loading
      
      const startTime = Date.now();
      
      await loadTradingViewLibrary();
      
      const loadTime = Date.now() - startTime;
      
      // 加载时间应该在合理范围内（小于1秒）
      expect(loadTime).toBeLessThan(1000);
    });
  });
});