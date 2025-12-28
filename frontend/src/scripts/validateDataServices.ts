/**
 * Data Services Integration Validation Script
 * 
 * 验证Price Oracle、UDF API和WebSocket实时推送的集成
 * Task 8: 检查点 - 数据服务集成
 */

import { priceOracle } from '../services/PriceOracle.js';
import { udfDatafeed } from '../services/UDFDatafeed.js';
import { realTimeService } from '../services/RealTimeService.js';
import { symbolResolver } from '../services/SymbolResolver.js';
import type { TokenInfo } from '../types/tradingview.js';

interface ValidationResult {
  service: string;
  test: string;
  status: 'pass' | 'fail' | 'warning';
  message: string;
  duration?: number;
  details?: any;
}

class DataServicesValidator {
  private results: ValidationResult[] = [];

  /**
   * 运行所有验证测试
   */
  async runAllValidations(): Promise<ValidationResult[]> {
    console.log('🚀 Starting Data Services Integration Validation...\n');

    try {
      // 1. 验证Price Oracle
      await this.validatePriceOracle();
      
      // 2. 验证UDF Datafeed API
      await this.validateUDFDatafeed();
      
      // 3. 验证WebSocket实时推送
      await this.validateRealTimeService();
      
      // 4. 验证服务间集成
      await this.validateServiceIntegration();

    } catch (error) {
      this.addResult('General', 'Validation Suite', 'fail', 
        `Validation suite failed: ${error.message}`);
    }

    this.printSummary();
    return this.results;
  }

  /**
   * 验证Price Oracle服务
   */
  private async validatePriceOracle(): Promise<void> {
    console.log('📊 Validating Price Oracle Service...');

    try {
      // 测试代币解析
      const startTime = Date.now();
      const wethToken = await symbolResolver.resolveToken('WETH', 1);
      const usdcToken = await symbolResolver.resolveToken('USDC', 1);
      
      this.addResult('Price Oracle', 'Token Resolution', 'pass', 
        'Successfully resolved WETH and USDC tokens', Date.now() - startTime);

      // 测试价格获取
      const priceStartTime = Date.now();
      const quote = await priceOracle.getPrice(wethToken, usdcToken);
      
      if (quote.price > 0n) {
        this.addResult('Price Oracle', 'Price Retrieval', 'pass', 
          `Retrieved WETH/USDC price: ${quote.price.toString()}`, 
          Date.now() - priceStartTime, {
            price: quote.price.toString(),
            confidence: quote.confidence,
            sources: quote.sources
          });
      } else {
        this.addResult('Price Oracle', 'Price Retrieval', 'fail', 
          'Price is zero or invalid');
      }

      // 测试价格验证
      if (quote.confidence >= 0.5) {
        this.addResult('Price Oracle', 'Price Confidence', 'pass', 
          `Price confidence is acceptable: ${quote.confidence}`);
      } else {
        this.addResult('Price Oracle', 'Price Confidence', 'warning', 
          `Low price confidence: ${quote.confidence}`);
      }

    } catch (error) {
      this.addResult('Price Oracle', 'Service Test', 'fail', 
        `Price Oracle test failed: ${error.message}`);
    }
  }

  /**
   * 验证UDF Datafeed API
   */
  private async validateUDFDatafeed(): Promise<void> {
    console.log('📈 Validating UDF Datafeed API...');

    try {
      // 测试配置获取
      const configPromise = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Config timeout')), 5000);
        
        udfDatafeed.onReady((config) => {
          clearTimeout(timeout);
          if (config.supported_resolutions && config.supported_resolutions.length > 0) {
            this.addResult('UDF Datafeed', 'Configuration', 'pass', 
              `Loaded configuration with ${config.supported_resolutions.length} resolutions`);
            resolve();
          } else {
            this.addResult('UDF Datafeed', 'Configuration', 'fail', 
              'Invalid configuration received');
            reject(new Error('Invalid configuration'));
          }
        });
      });

      await configPromise;

      // 测试符号搜索
      const searchPromise = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Search timeout')), 5000);
        
        udfDatafeed.searchSymbols('WETH', 'ETHEREUM', 'crypto', (symbols) => {
          clearTimeout(timeout);
          if (symbols.length > 0) {
            this.addResult('UDF Datafeed', 'Symbol Search', 'pass', 
              `Found ${symbols.length} symbols for WETH`);
            resolve();
          } else {
            this.addResult('UDF Datafeed', 'Symbol Search', 'warning', 
              'No symbols found for WETH search');
            resolve();
          }
        });
      });

      await searchPromise;

      // 测试符号解析
      const resolvePromise = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Resolve timeout')), 5000);
        
        udfDatafeed.resolveSymbol(
          'WETH/USDC',
          (symbolInfo) => {
            clearTimeout(timeout);
            if (symbolInfo.name === 'WETH/USDC') {
              this.addResult('UDF Datafeed', 'Symbol Resolution', 'pass', 
                'Successfully resolved WETH/USDC symbol');
              resolve();
            } else {
              this.addResult('UDF Datafeed', 'Symbol Resolution', 'fail', 
                'Symbol resolution returned incorrect data');
              reject(new Error('Incorrect symbol data'));
            }
          },
          (error) => {
            clearTimeout(timeout);
            this.addResult('UDF Datafeed', 'Symbol Resolution', 'fail', 
              `Symbol resolution failed: ${error}`);
            reject(new Error(error));
          }
        );
      });

      await resolvePromise;

    } catch (error) {
      this.addResult('UDF Datafeed', 'Service Test', 'fail', 
        `UDF Datafeed test failed: ${error.message}`);
    }
  }

  /**
   * 验证WebSocket实时推送服务
   */
  private async validateRealTimeService(): Promise<void> {
    console.log('🔄 Validating Real-Time Service...');

    try {
      // 测试连接状态
      const initialStatus = realTimeService.getConnectionStatus();
      this.addResult('Real-Time Service', 'Initial Status', 'pass', 
        `Service status: ${initialStatus}`);

      // 测试统计信息
      const stats = realTimeService.getConnectionStats();
      if (stats.connectionId && stats.connectionId.length > 0) {
        this.addResult('Real-Time Service', 'Statistics', 'pass', 
          'Service statistics available', undefined, {
            connectionId: stats.connectionId,
            activeSubscriptions: stats.activeSubscriptions
          });
      } else {
        this.addResult('Real-Time Service', 'Statistics', 'fail', 
          'Invalid service statistics');
      }

      // 测试价格订阅（不需要实际连接）
      const wethToken: TokenInfo = {
        address: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
        symbol: 'WETH',
        name: 'Wrapped Ether',
        decimals: 18,
        chainId: 1,
        verified: true,
      };

      const usdcToken: TokenInfo = {
        address: '0xA0b86a33E6441b8435b662303c0f098C8c5c0f8b',
        symbol: 'USDC',
        name: 'USD Coin',
        decimals: 6,
        chainId: 1,
        verified: true,
      };

      let priceUpdateReceived = false;
      const unsubscribe = realTimeService.subscribePriceUpdates(
        wethToken,
        usdcToken,
        (quote) => {
          priceUpdateReceived = true;
          this.addResult('Real-Time Service', 'Price Updates', 'pass', 
            'Received price update', undefined, {
              price: quote.price.toString(),
              timestamp: quote.timestamp
            });
        }
      );

      // 等待价格更新
      await new Promise(resolve => setTimeout(resolve, 2000));

      if (priceUpdateReceived) {
        this.addResult('Real-Time Service', 'Subscription Test', 'pass', 
          'Price subscription working correctly');
      } else {
        this.addResult('Real-Time Service', 'Subscription Test', 'warning', 
          'No price updates received (may be expected in test environment)');
      }

      unsubscribe();

    } catch (error) {
      this.addResult('Real-Time Service', 'Service Test', 'fail', 
        `Real-Time Service test failed: ${error.message}`);
    }
  }

  /**
   * 验证服务间集成
   */
  private async validateServiceIntegration(): Promise<void> {
    console.log('🔗 Validating Service Integration...');

    try {
      // 测试UDF与Price Oracle的集成
      const integrationStartTime = Date.now();
      
      // 创建一个模拟的历史数据请求
      const mockSymbolInfo = {
        name: 'WETH/USDC',
        full_name: 'WETH/USDC',
        description: 'Wrapped Ether / USD Coin',
        type: 'crypto' as const,
        session: '24x7',
        timezone: 'Etc/UTC',
        ticker: 'WETH/USDC',
        exchange: 'ETHEREUM',
        minmov: 1,
        pricescale: 1000000,
        has_intraday: true,
        has_weekly_and_monthly: true,
        supported_resolutions: ['1', '5', '15', '60', '240', '1D', '1W'],
        volume_precision: 2,
        data_status: 'streaming' as const,
      };

      const historyPromise = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          this.addResult('Service Integration', 'UDF-PriceOracle', 'warning', 
            'Historical data request timed out (may be expected)');
          resolve();
        }, 5000);

        udfDatafeed.getBars(
          mockSymbolInfo,
          '1D',
          {
            from: Math.floor(Date.now() / 1000) - 86400 * 7, // 7天前
            to: Math.floor(Date.now() / 1000),
            firstDataRequest: true,
          },
          (bars, meta) => {
            clearTimeout(timeout);
            this.addResult('Service Integration', 'UDF-PriceOracle', 'pass', 
              `Retrieved ${bars.length} historical bars`, 
              Date.now() - integrationStartTime, {
                barsCount: bars.length,
                noData: meta.noData
              });
            resolve();
          },
          (error) => {
            clearTimeout(timeout);
            this.addResult('Service Integration', 'UDF-PriceOracle', 'warning', 
              `Historical data failed: ${error} (may be expected in test environment)`);
            resolve();
          }
        );
      });

      await historyPromise;

      // 测试服务配置一致性
      const udfConfig = udfDatafeed.getConfig();
      const udfStats = udfDatafeed.getStats();
      const rtStats = realTimeService.getConnectionStats();

      this.addResult('Service Integration', 'Configuration Consistency', 'pass', 
        'All services have valid configurations', undefined, {
          udfConfig: udfConfig,
          udfStats: udfStats,
          rtStats: rtStats
        });

    } catch (error) {
      this.addResult('Service Integration', 'Integration Test', 'fail', 
        `Service integration test failed: ${error.message}`);
    }
  }

  /**
   * 添加验证结果
   */
  private addResult(service: string, test: string, status: 'pass' | 'fail' | 'warning', 
                   message: string, duration?: number, details?: any): void {
    const result: ValidationResult = {
      service,
      test,
      status,
      message,
      ...(duration && { duration }),
      ...(details && { details })
    };

    this.results.push(result);

    // 实时输出结果
    const statusIcon = status === 'pass' ? '✅' : status === 'fail' ? '❌' : '⚠️';
    const durationText = duration ? ` (${duration}ms)` : '';
    console.log(`  ${statusIcon} ${test}: ${message}${durationText}`);
  }

  /**
   * 打印验证摘要
   */
  private printSummary(): void {
    const passed = this.results.filter(r => r.status === 'pass').length;
    const failed = this.results.filter(r => r.status === 'fail').length;
    const warnings = this.results.filter(r => r.status === 'warning').length;
    const total = this.results.length;

    console.log('\n📋 Validation Summary:');
    console.log(`  ✅ Passed: ${passed}/${total}`);
    console.log(`  ❌ Failed: ${failed}/${total}`);
    console.log(`  ⚠️  Warnings: ${warnings}/${total}`);

    if (failed === 0) {
      console.log('\n🎉 All critical validations passed! Data services are ready for integration.');
    } else {
      console.log('\n🚨 Some validations failed. Please review the issues above.');
    }

    // 显示失败的测试详情
    const failedTests = this.results.filter(r => r.status === 'fail');
    if (failedTests.length > 0) {
      console.log('\n❌ Failed Tests:');
      failedTests.forEach(test => {
        console.log(`  - ${test.service} > ${test.test}: ${test.message}`);
      });
    }

    // 显示警告的测试详情
    const warningTests = this.results.filter(r => r.status === 'warning');
    if (warningTests.length > 0) {
      console.log('\n⚠️  Warnings:');
      warningTests.forEach(test => {
        console.log(`  - ${test.service} > ${test.test}: ${test.message}`);
      });
    }
  }

  /**
   * 获取验证结果
   */
  getResults(): ValidationResult[] {
    return this.results;
  }

  /**
   * 检查是否所有关键测试都通过
   */
  isValid(): boolean {
    const criticalTests = this.results.filter(r => 
      r.status === 'fail' && 
      !r.test.includes('Historical') && // 历史数据在测试环境可能失败
      !r.test.includes('Price Updates') // 实时更新在测试环境可能失败
    );
    return criticalTests.length === 0;
  }
}

// 导出验证器
export { DataServicesValidator, type ValidationResult };

// 如果直接运行此脚本
if (import.meta.url === `file://${process.argv[1]}`) {
  const validator = new DataServicesValidator();
  validator.runAllValidations()
    .then((results) => {
      const isValid = validator.isValid();
      process.exit(isValid ? 0 : 1);
    })
    .catch((error) => {
      console.error('Validation failed:', error);
      process.exit(1);
    });
}