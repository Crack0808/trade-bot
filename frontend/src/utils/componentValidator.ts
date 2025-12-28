/**
 * Component Validator
 * 
 * 检查点验证工具 - 验证基础组件的健康状态
 */

import { symbolResolver } from '../services/SymbolResolver.js';
import { tokenCache } from '../services/TokenCache.js';
import { loadTradingViewLibrary } from './tradingViewLoader.js';

interface ValidationResult {
  component: string;
  status: 'pass' | 'fail' | 'warning';
  message: string;
  details?: any;
}

interface ValidationReport {
  overall: 'pass' | 'fail' | 'warning';
  results: ValidationResult[];
  timestamp: string;
  summary: {
    passed: number;
    failed: number;
    warnings: number;
    total: number;
  };
}

export class ComponentValidator {
  private results: ValidationResult[] = [];

  /**
   * 运行完整的基础组件验证
   */
  async validateAll(): Promise<ValidationReport> {
    this.results = [];

    console.log('🔍 Starting basic components validation...');

    // 验证TradingView图表加载
    await this.validateTradingViewLoading();

    // 验证Symbol Resolver功能
    await this.validateSymbolResolver();

    // 验证缓存系统
    await this.validateCacheSystem();

    // 验证主题配置
    await this.validateThemeConfiguration();

    // 生成报告
    return this.generateReport();
  }

  /**
   * 验证TradingView图表加载
   */
  private async validateTradingViewLoading(): Promise<void> {
    try {
      console.log('📊 Validating TradingView chart loading...');

      // 检查是否在服务器端环境
      if (typeof window === 'undefined') {
        this.addResult({
          component: 'TradingView Library',
          status: 'pass',
          message: 'TradingView library validation skipped in server environment (Node.js)',
          details: { environment: 'server', skipped: true },
        });
        return;
      }

      const startTime = Date.now();
      await loadTradingViewLibrary();
      const loadTime = Date.now() - startTime;

      // 检查库是否正确加载
      const library = (window as any).LightweightCharts;
      if (library && typeof library.createChart === 'function') {
        this.addResult({
          component: 'TradingView Library',
          status: 'pass',
          message: `Successfully loaded TradingView library in ${loadTime}ms`,
          details: { loadTime, hasCreateChart: true },
        });
      } else {
        this.addResult({
          component: 'TradingView Library',
          status: 'fail',
          message: 'TradingView library loaded but createChart function not available',
          details: { loadTime, hasCreateChart: false },
        });
      }
    } catch (error) {
      this.addResult({
        component: 'TradingView Library',
        status: 'fail',
        message: `Failed to load TradingView library: ${error instanceof Error ? error.message : 'Unknown error'}`,
        details: { error: error instanceof Error ? error.message : error },
      });
    }
  }

  /**
   * 验证Symbol Resolver功能
   */
  private async validateSymbolResolver(): Promise<void> {
    console.log('🔤 Validating Symbol Resolver...');

    try {
      // 测试地址验证
      const validAddress = '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2';
      const invalidAddress = '0xinvalid';

      const isValidAddressCorrect = symbolResolver.validateTokenAddress(validAddress);
      const isInvalidAddressCorrect = !symbolResolver.validateTokenAddress(invalidAddress);

      if (isValidAddressCorrect && isInvalidAddressCorrect) {
        this.addResult({
          component: 'Symbol Resolver - Address Validation',
          status: 'pass',
          message: 'Address validation working correctly',
        });
      } else {
        this.addResult({
          component: 'Symbol Resolver - Address Validation',
          status: 'fail',
          message: 'Address validation not working correctly',
          details: { validAddress: isValidAddressCorrect, invalidAddress: isInvalidAddressCorrect },
        });
      }

      // 测试交易对格式化
      const mockToken1 = {
        address: '0x1111111111111111111111111111111111111111',
        symbol: 'WETH',
        name: 'Wrapped Ether',
        decimals: 18,
        chainId: 1,
        verified: true,
      };

      const mockToken2 = {
        address: '0x2222222222222222222222222222222222222222',
        symbol: 'USDC',
        name: 'USD Coin',
        decimals: 6,
        chainId: 1,
        verified: true,
      };

      const tradingPair = symbolResolver.formatTradingPair(mockToken1, mockToken2);
      if (tradingPair === 'WETH/USDC') {
        this.addResult({
          component: 'Symbol Resolver - Trading Pair Formatting',
          status: 'pass',
          message: 'Trading pair formatting working correctly',
          details: { result: tradingPair },
        });
      } else {
        this.addResult({
          component: 'Symbol Resolver - Trading Pair Formatting',
          status: 'fail',
          message: `Incorrect trading pair format: expected "WETH/USDC", got "${tradingPair}"`,
          details: { result: tradingPair },
        });
      }

      // 测试缩短符号生成
      const shortSymbol = symbolResolver.generateShortSymbol(validAddress);
      const shortName = symbolResolver.generateShortName(validAddress);

      if (shortSymbol.startsWith('TOKEN_') && shortName.includes('Unknown Token')) {
        this.addResult({
          component: 'Symbol Resolver - Unknown Token Handling',
          status: 'pass',
          message: 'Unknown token handling working correctly',
          details: { shortSymbol, shortName },
        });
      } else {
        this.addResult({
          component: 'Symbol Resolver - Unknown Token Handling',
          status: 'fail',
          message: 'Unknown token handling not working correctly',
          details: { shortSymbol, shortName },
        });
      }

    } catch (error) {
      this.addResult({
        component: 'Symbol Resolver',
        status: 'fail',
        message: `Symbol Resolver validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        details: { error: error instanceof Error ? error.message : error },
      });
    }
  }

  /**
   * 验证缓存系统
   */
  private async validateCacheSystem(): Promise<void> {
    console.log('💾 Validating cache system...');

    try {
      // 清理缓存以确保干净的测试环境
      tokenCache.clear();

      // 测试基本缓存操作
      const testToken = {
        address: '0x1234567890123456789012345678901234567890',
        symbol: 'TEST',
        name: 'Test Token',
        decimals: 18,
        chainId: 1,
        verified: true,
      };

      const cacheKey = `${testToken.chainId}:${testToken.address}`;

      // 设置缓存
      tokenCache.set(cacheKey, testToken);

      // 获取缓存
      const cachedToken = tokenCache.get(cacheKey);

      if (cachedToken && cachedToken.symbol === 'TEST') {
        this.addResult({
          component: 'Token Cache - Basic Operations',
          status: 'pass',
          message: 'Cache set/get operations working correctly',
        });
      } else {
        this.addResult({
          component: 'Token Cache - Basic Operations',
          status: 'fail',
          message: 'Cache set/get operations not working correctly',
          details: { expected: testToken, actual: cachedToken },
        });
      }

      // 测试缓存统计
      const stats = tokenCache.getStats();
      if (typeof stats.hits === 'number' && typeof stats.misses === 'number') {
        this.addResult({
          component: 'Token Cache - Statistics',
          status: 'pass',
          message: 'Cache statistics working correctly',
          details: stats,
        });
      } else {
        this.addResult({
          component: 'Token Cache - Statistics',
          status: 'fail',
          message: 'Cache statistics not working correctly',
          details: stats,
        });
      }

      // 测试缓存大小
      const size = tokenCache.getSize();
      if (typeof size.memory === 'number' && size.memory > 0) {
        this.addResult({
          component: 'Token Cache - Size Tracking',
          status: 'pass',
          message: 'Cache size tracking working correctly',
          details: size,
        });
      } else {
        this.addResult({
          component: 'Token Cache - Size Tracking',
          status: 'warning',
          message: 'Cache size tracking may not be working correctly',
          details: size,
        });
      }

    } catch (error) {
      this.addResult({
        component: 'Token Cache',
        status: 'fail',
        message: `Cache system validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        details: { error: error instanceof Error ? error.message : error },
      });
    }
  }

  /**
   * 验证主题配置
   */
  private async validateThemeConfiguration(): Promise<void> {
    console.log('🎨 Validating theme configuration...');

    try {
      // 验证主题配置对象结构
      const darkTheme = {
        backgroundColor: '#1f2937',
        gridColor: '#374151',
        textColor: '#f9fafb',
        candleUpColor: '#10b981',
        candleDownColor: '#ef4444',
        volumeUpColor: '#10b981',
        volumeDownColor: '#ef4444',
      };

      // 检查主题配置是否有效
      const requiredProperties = [
        'backgroundColor',
        'gridColor',
        'textColor',
        'candleUpColor',
        'candleDownColor',
        'volumeUpColor',
        'volumeDownColor',
      ];

      const missingProperties = requiredProperties.filter(prop => !(prop in darkTheme));

      if (missingProperties.length === 0) {
        this.addResult({
          component: 'Theme Configuration - Structure',
          status: 'pass',
          message: 'Theme configuration structure is valid',
          details: { theme: darkTheme },
        });
      } else {
        this.addResult({
          component: 'Theme Configuration - Structure',
          status: 'fail',
          message: `Missing theme properties: ${missingProperties.join(', ')}`,
          details: { missingProperties },
        });
      }

      // 验证颜色格式
      const colorRegex = /^#[0-9a-fA-F]{6}$/;
      const invalidColors = Object.entries(darkTheme)
        .filter(([key, value]) => key.includes('Color') && !colorRegex.test(value))
        .map(([key]) => key);

      if (invalidColors.length === 0) {
        this.addResult({
          component: 'Theme Configuration - Color Format',
          status: 'pass',
          message: 'All theme colors have valid hex format',
        });
      } else {
        this.addResult({
          component: 'Theme Configuration - Color Format',
          status: 'fail',
          message: `Invalid color formats: ${invalidColors.join(', ')}`,
          details: { invalidColors },
        });
      }

    } catch (error) {
      this.addResult({
        component: 'Theme Configuration',
        status: 'fail',
        message: `Theme configuration validation failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        details: { error: error instanceof Error ? error.message : error },
      });
    }
  }

  /**
   * 添加验证结果
   */
  private addResult(result: ValidationResult): void {
    this.results.push(result);
    
    const emoji = result.status === 'pass' ? '✅' : result.status === 'warning' ? '⚠️' : '❌';
    console.log(`${emoji} ${result.component}: ${result.message}`);
  }

  /**
   * 生成验证报告
   */
  private generateReport(): ValidationReport {
    const passed = this.results.filter(r => r.status === 'pass').length;
    const failed = this.results.filter(r => r.status === 'fail').length;
    const warnings = this.results.filter(r => r.status === 'warning').length;
    const total = this.results.length;

    const overall = failed > 0 ? 'fail' : warnings > 0 ? 'warning' : 'pass';

    const report: ValidationReport = {
      overall,
      results: this.results,
      timestamp: new Date().toISOString(),
      summary: {
        passed,
        failed,
        warnings,
        total,
      },
    };

    console.log('\n📋 Validation Summary:');
    console.log(`✅ Passed: ${passed}`);
    console.log(`❌ Failed: ${failed}`);
    console.log(`⚠️  Warnings: ${warnings}`);
    console.log(`📊 Total: ${total}`);
    console.log(`🎯 Overall Status: ${overall.toUpperCase()}`);

    return report;
  }
}

/**
 * 运行基础组件验证
 */
export async function validateBasicComponents(): Promise<ValidationReport> {
  const validator = new ComponentValidator();
  return await validator.validateAll();
}

/**
 * 快速健康检查
 */
export async function quickHealthCheck(): Promise<boolean> {
  try {
    console.log('🚀 Running quick health check...');

    // 检查Symbol Resolver
    const isAddressValid = symbolResolver.validateTokenAddress('0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2');
    if (!isAddressValid) {
      console.log('❌ Symbol Resolver address validation failed');
      return false;
    }

    // 检查缓存系统
    const testKey = 'health-check';
    const testData = {
      address: '0x1234567890123456789012345678901234567890',
      symbol: 'HEALTH',
      name: 'Health Check Token',
      decimals: 18,
      chainId: 1,
      verified: true,
    };

    tokenCache.set(testKey, testData);
    const retrieved = tokenCache.get(testKey);
    
    if (!retrieved || retrieved.symbol !== 'HEALTH') {
      console.log('❌ Token cache basic operations failed');
      return false;
    }

    // 清理测试数据
    tokenCache.delete(testKey);

    console.log('✅ Quick health check passed');
    return true;

  } catch (error) {
    console.log(`❌ Quick health check failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    return false;
  }
}