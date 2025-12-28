/**
 * UDF (Universal Data Feed) Datafeed API Implementation
 * 
 * TradingView兼容的数据源接口，提供符号搜索、历史数据和实时数据
 * Requirements 3.1: 实现IDatafeed接口
 */

import type {
  IDatafeed,
  DatafeedConfiguration,
  SearchSymbol,
  SymbolInfo,
  PeriodParams,
  HistoryMetadata,
  Bar,
  Timeframe,
  TokenInfo,
} from '../types/tradingview.js';
import { historicalDataService } from './HistoricalDataService.js';
import { priceOracle } from './PriceOracle.js';
import { symbolResolver } from './SymbolResolver.js';
import { symbolSearchService } from './SymbolSearchService.js';

interface UDFConfig {
  debug: boolean;
  enableSearch: boolean;
  enableMarks: boolean;
  enableTimescaleMarks: boolean;
  maxSearchResults: number;
  searchTimeout: number;
}

/**
 * UDF Datafeed实现类
 * 符合TradingView UDF规范
 */
export class UDFDatafeed implements IDatafeed {
  private config: UDFConfig;
  private supportedResolutions: string[] = ['1', '5', '15', '60', '240', '1D', '1W'];
  private exchanges = [
    { value: 'ETHEREUM', name: 'Ethereum', desc: 'Ethereum Mainnet DEXs' },
    { value: 'BSC', name: 'BSC', desc: 'Binance Smart Chain DEXs' },
    { value: 'POLYGON', name: 'Polygon', desc: 'Polygon DEXs' },
    { value: 'ARBITRUM', name: 'Arbitrum', desc: 'Arbitrum DEXs' },
  ];

  constructor(config?: Partial<UDFConfig>) {
    this.config = {
      debug: false,
      enableSearch: true,
      enableMarks: false,
      enableTimescaleMarks: false,
      maxSearchResults: 50,
      searchTimeout: 5000,
      ...config,
    };

    if (this.config.debug) {
      console.log('UDFDatafeed initialized with config:', this.config);
    }
  }

  /**
   * 初始化回调 - 返回数据源配置
   * Requirements 3.1: 创建/config端点
   */
  onReady(callback: (config: DatafeedConfiguration) => void): void {
    if (this.config.debug) {
      console.log('UDF onReady called');
    }

    setTimeout(() => {
      const configuration: DatafeedConfiguration = {
        supported_resolutions: this.supportedResolutions,
        supports_marks: this.config.enableMarks,
        supports_timescale_marks: this.config.enableTimescaleMarks,
        supports_time: true,
        exchanges: this.exchanges,
      };

      if (this.config.debug) {
        console.log('UDF configuration:', configuration);
      }

      callback(configuration);
    }, 0);
  }

  /**
   * 搜索符号
   * Requirements 3.2: 实现模糊搜索算法
   */
  searchSymbols(
    userInput: string,
    exchange: string,
    symbolType: string,
    onResult: (symbols: SearchSymbol[]) => void
  ): void {
    if (this.config.debug) {
      console.log('UDF searchSymbols:', { userInput, exchange, symbolType });
    }

    if (!this.config.enableSearch) {
      onResult([]);
      return;
    }

    // 异步搜索以避免阻塞UI
    this.performSymbolSearch(userInput, exchange, symbolType)
      .then(symbols => {
        if (this.config.debug) {
          console.log(`UDF search results: ${symbols.length} symbols found`);
        }
        onResult(symbols);
      })
      .catch(error => {
        console.error('Symbol search failed:', error);
        onResult([]);
      });
  }

  /**
   * 解析符号信息
   * Requirements 3.3: 创建/symbols端点
   * Requirements 3.7: 统一错误格式
   */
  resolveSymbol(
    symbolName: string,
    onResolve: (symbolInfo: SymbolInfo) => void,
    onError: (reason: string) => void
  ): void {
    if (this.config.debug) {
      console.log('UDF resolveSymbol:', symbolName);
    }

    // 验证符号格式
    if (!this.isValidSymbolFormat(symbolName)) {
      const error = this.formatError('INVALID_SYMBOL', `Invalid symbol format: ${symbolName}`, {
        symbol: symbolName,
        expectedFormat: 'TOKEN1/TOKEN2 or CHAIN:TOKEN1/TOKEN2'
      });
      onError(error.message);
      return;
    }

    this.performSymbolResolve(symbolName)
      .then(symbolInfo => {
        if (this.config.debug) {
          console.log('UDF symbol resolved:', symbolInfo);
        }
        onResolve(symbolInfo);
      })
      .catch(error => {
        const formattedError = this.formatError('SYMBOL_RESOLUTION_FAILED', 
          `Failed to resolve symbol ${symbolName}`, {
          symbol: symbolName,
          originalError: error.message
        });
        console.error('Symbol resolution error:', formattedError);
        onError(formattedError.message);
      });
  }

  /**
   * 获取历史数据
   * Requirements 3.4: 创建/history端点
   * Requirements 7.3: 数据格式转换和分页机制
   * Requirements 3.7: 统一错误格式
   */
  getBars(
    symbolInfo: SymbolInfo,
    resolution: string,
    periodParams: PeriodParams,
    onResult: (bars: Bar[], meta: HistoryMetadata) => void,
    onError: (reason: string) => void
  ): void {
    if (this.config.debug) {
      console.log('UDF getBars:', { 
        symbol: symbolInfo.name, 
        resolution, 
        from: new Date(periodParams.from * 1000).toISOString(),
        to: new Date(periodParams.to * 1000).toISOString(),
        firstDataRequest: periodParams.firstDataRequest,
        countBack: periodParams.countBack
      });
    }

    // 验证时间框架
    if (!this.isValidResolution(resolution)) {
      const error = this.formatError('INVALID_RESOLUTION', 
        `Unsupported resolution: ${resolution}`, {
        resolution,
        supportedResolutions: this.supportedResolutions
      });
      onError(error.message);
      return;
    }

    // 验证时间参数
    if (!this.isValidTimeRange(periodParams)) {
      const error = this.formatError('INVALID_TIME_RANGE', 
        'Invalid time range parameters', {
        from: periodParams.from,
        to: periodParams.to,
        countBack: periodParams.countBack
      });
      onError(error.message);
      return;
    }

    this.fetchHistoricalBars(symbolInfo, resolution, periodParams)
      .then(({ bars, meta }) => {
        if (this.config.debug) {
          console.log(`UDF bars fetched: ${bars.length} bars, noData: ${meta.noData}`);
        }
        onResult(bars, meta);
      })
      .catch(error => {
        const formattedError = this.formatError('HISTORICAL_DATA_FAILED', 
          `Failed to fetch bars for ${symbolInfo.name}`, {
          symbol: symbolInfo.name,
          resolution,
          timeRange: { from: periodParams.from, to: periodParams.to },
          originalError: error.message
        });
        console.error('Historical data error:', formattedError);
        onError(formattedError.message);
      });
  }

  /**
   * 订阅实时数据
   * Requirements 3.5: WebSocket连接管理
   */
  subscribeBars(
    symbolInfo: SymbolInfo,
    resolution: string,
    onTick: (bar: Bar) => void,
    listenerGuid: string,
    onResetCacheNeededCallback: () => void
  ): void {
    if (this.config.debug) {
      console.log('UDF subscribeBars:', { 
        symbol: symbolInfo.name, 
        resolution, 
        listenerGuid 
      });
    }

    // 这里应该建立WebSocket连接或轮询机制
    // 目前使用简单的轮询实现
    this.startRealTimeUpdates(symbolInfo, resolution, onTick, listenerGuid);
  }

  /**
   * 取消订阅实时数据
   */
  unsubscribeBars(listenerGuid: string): void {
    if (this.config.debug) {
      console.log('UDF unsubscribeBars:', listenerGuid);
    }

    this.stopRealTimeUpdates(listenerGuid);
  }

  /**
   * 执行符号搜索
   */
  private async performSymbolSearch(
    userInput: string,
    exchange: string,
    symbolType: string
  ): Promise<SearchSymbol[]> {
    try {
      // 获取链ID
      const chainId = this.getChainIdFromExchange(exchange);
      
      // 使用SymbolSearchService进行搜索
      const symbols = await symbolSearchService.searchSymbols(userInput, chainId, exchange);
      
      return symbols.slice(0, this.config.maxSearchResults);
    } catch (error) {
      console.error('Symbol search error:', error);
      return [];
    }
  }

  /**
   * 执行符号解析
   */
  private async performSymbolResolve(symbolName: string): Promise<SymbolInfo> {
    try {
      // 解析符号名称 (格式: TOKEN1/TOKEN2 或 ADDRESS1/ADDRESS2)
      const { base, quote, chainId } = this.parseSymbolName(symbolName);
      
      // 解析代币信息
      const baseToken = await symbolResolver.resolveToken(base, chainId);
      const quoteToken = await symbolResolver.resolveToken(quote, chainId);
      
      // 构建SymbolInfo
      const symbolInfo: SymbolInfo = {
        name: symbolName,
        full_name: `${baseToken.symbol}/${quoteToken.symbol}`,
        description: `${baseToken.name} / ${quoteToken.name}`,
        type: 'crypto',
        session: '24x7',
        timezone: 'Etc/UTC',
        ticker: symbolName,
        exchange: this.getExchangeFromChainId(chainId),
        minmov: 1,
        pricescale: Math.pow(10, Math.max(6, quoteToken.decimals)),
        has_intraday: true,
        has_weekly_and_monthly: true,
        supported_resolutions: this.supportedResolutions,
        volume_precision: 2,
        data_status: 'streaming',
      };

      return symbolInfo;
    } catch (error) {
      throw new Error(`Symbol resolution failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * 获取历史K线数据
   * Requirements 3.4: 实现分页机制
   * Requirements 7.3: 数据格式转换
   */
  private async fetchHistoricalBars(
    symbolInfo: SymbolInfo,
    resolution: string,
    periodParams: PeriodParams
  ): Promise<{ bars: Bar[]; meta: HistoryMetadata }> {
    try {
      // 解析符号获取代币信息
      const { base, quote, chainId } = this.parseSymbolName(symbolInfo.name);
      
      // 检查 base 和 quote 是否已经是地址格式
      const isBaseAddress = base.startsWith('0x') && base.length === 42;
      const isQuoteAddress = quote.startsWith('0x') && quote.length === 42;
      
      let baseTokenAddress: string;
      let quoteTokenAddress: string;
      
      if (isBaseAddress) {
        baseTokenAddress = base;
      } else {
        const baseToken = await symbolResolver.resolveToken(base, chainId);
        baseTokenAddress = baseToken.address;
      }
      
      if (isQuoteAddress) {
        quoteTokenAddress = quote;
      } else {
        const quoteToken = await symbolResolver.resolveToken(quote, chainId);
        quoteTokenAddress = quoteToken.address;
      }

      // 转换时间框架
      const timeframe = this.resolutionToTimeframe(resolution);
      
      // 实现分页机制
      const limit = this.calculateDataLimit(periodParams, timeframe);
      const adjustedPeriodParams = this.adjustPeriodForPagination(periodParams, timeframe);
      
      // 获取历史数据
      const historicalParams = {
        tokenIn: baseTokenAddress,
        tokenOut: quoteTokenAddress,
        chainId,
        timeframe,
        from: adjustedPeriodParams.from * 1000, // 转换为毫秒
        to: adjustedPeriodParams.to * 1000,
        limit,
      };

      console.log('UDFDatafeed fetchHistoricalBars params:', historicalParams);

      // 如果是首次数据请求，清除该代币对的缓存以确保获取最新数据
      if (periodParams.firstDataRequest) {
        historicalDataService.clearTokenPairCache(baseTokenAddress, quoteTokenAddress, chainId);
      }

      const ohlcvData = await historicalDataService.getHistoricalData(historicalParams);
      
      // 转换为TradingView Bar格式
      const bars: Bar[] = ohlcvData.map(candle => ({
        time: Math.floor(candle.timestamp / 1000), // 转换为秒
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
        volume: candle.volume,
      }));

      // 按时间排序
      bars.sort((a, b) => a.time - b.time);

      // 构建元数据
      const meta: HistoryMetadata = this.buildHistoryMetadata(bars, periodParams, ohlcvData.length);

      return { bars, meta };
    } catch (error) {
      throw new Error(`Historical data fetch failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * 计算数据限制
   */
  private calculateDataLimit(periodParams: PeriodParams, timeframe: Timeframe): number {
    // 如果指定了countBack，使用它
    if (periodParams.countBack && periodParams.countBack > 0) {
      return Math.min(periodParams.countBack, 5000); // 最大5000条
    }

    // 否则根据时间范围计算
    const timeRangeSeconds = periodParams.to - periodParams.from;
    const timeframeSeconds = this.getTimeframeSeconds(timeframe);
    const estimatedBars = Math.ceil(timeRangeSeconds / timeframeSeconds);
    
    return Math.min(estimatedBars, 5000);
  }

  /**
   * 调整分页参数
   */
  private adjustPeriodForPagination(periodParams: PeriodParams, timeframe: Timeframe): PeriodParams {
    // 对于大时间范围，可能需要调整查询范围以避免超时
    const timeRangeSeconds = periodParams.to - periodParams.from;
    const maxTimeRangeSeconds = this.getMaxTimeRange(timeframe);
    
    if (timeRangeSeconds > maxTimeRangeSeconds) {
      // 限制到最大时间范围
      return {
        ...periodParams,
        from: periodParams.to - maxTimeRangeSeconds,
      };
    }
    
    return periodParams;
  }

  /**
   * 构建历史数据元数据
   */
  private buildHistoryMetadata(bars: Bar[], periodParams: PeriodParams, totalDataPoints: number): HistoryMetadata {
    const meta: HistoryMetadata = {
      noData: bars.length === 0,
    };

    // 如果没有数据，设置nextTime为请求的开始时间
    if (bars.length === 0) {
      meta.nextTime = periodParams.from;
    } else {
      // 检查是否还有更多数据
      const oldestBarTime = Math.min(...bars.map(b => b.time));
      const requestedFrom = periodParams.from;
      
      // 如果最旧的数据时间大于请求的开始时间，可能还有更多历史数据
      if (oldestBarTime > requestedFrom && totalDataPoints >= (periodParams.countBack || 1000)) {
        meta.nextTime = oldestBarTime;
      }
    }

    return meta;
  }

  /**
   * 获取时间框架的秒数
   */
  private getTimeframeSeconds(timeframe: Timeframe): number {
    const timeframes = {
      '1m': 60,
      '5m': 5 * 60,
      '15m': 15 * 60,
      '1h': 60 * 60,
      '4h': 4 * 60 * 60,
      '1d': 24 * 60 * 60,
      '1w': 7 * 24 * 60 * 60,
    };
    
    return timeframes[timeframe] || timeframes['1h'];
  }

  /**
   * 获取最大时间范围（秒）
   */
  private getMaxTimeRange(timeframe: Timeframe): number {
    const maxRanges = {
      '1m': 7 * 24 * 60 * 60,      // 7天
      '5m': 30 * 24 * 60 * 60,     // 30天
      '15m': 90 * 24 * 60 * 60,    // 90天
      '1h': 365 * 24 * 60 * 60,    // 1年
      '4h': 2 * 365 * 24 * 60 * 60, // 2年
      '1d': 5 * 365 * 24 * 60 * 60, // 5年
      '1w': 10 * 365 * 24 * 60 * 60, // 10年
    };
    
    return maxRanges[timeframe] || maxRanges['1h'];
  }

  /**
   * 开始实时数据更新
   */
  private realTimeSubscriptions = new Map<string, NodeJS.Timeout>();

  private startRealTimeUpdates(
    symbolInfo: SymbolInfo,
    resolution: string,
    onTick: (bar: Bar) => void,
    listenerGuid: string
  ): void {
    // 清理现有订阅
    this.stopRealTimeUpdates(listenerGuid);

    // 创建轮询更新
    const interval = setInterval(async () => {
      try {
        // 解析符号获取代币信息
        const { base, quote, chainId } = this.parseSymbolName(symbolInfo.name);
        const baseToken = await symbolResolver.resolveToken(base, chainId);
        const quoteToken = await symbolResolver.resolveToken(quote, chainId);
        
        // 获取最新数据
        const timeframe = this.resolutionToTimeframe(resolution);
        const latestData = await historicalDataService.getLatestData(
          baseToken, 
          quoteToken, 
          timeframe
        );

        if (latestData) {
          const bar: Bar = {
            time: Math.floor(latestData.timestamp / 1000),
            open: latestData.open,
            high: latestData.high,
            low: latestData.low,
            close: latestData.close,
            volume: latestData.volume,
          };

          onTick(bar);
        }
      } catch (error) {
        console.error('Real-time update error:', error);
      }
    }, this.getUpdateInterval(resolution));

    this.realTimeSubscriptions.set(listenerGuid, interval);
  }

  /**
   * 停止实时数据更新
   */
  private stopRealTimeUpdates(listenerGuid: string): void {
    const interval = this.realTimeSubscriptions.get(listenerGuid);
    if (interval) {
      clearInterval(interval);
      this.realTimeSubscriptions.delete(listenerGuid);
    }
  }

  /**
   * 工具方法：从交易所名称获取链ID
   */
  private getChainIdFromExchange(exchange: string): number {
    const exchangeToChainId: Record<string, number> = {
      'ETHEREUM': 1,
      'BSC': 56,
      'POLYGON': 137,
      'ARBITRUM': 42161,
      'BASE': 8453,
      'OPTIMISM': 10,
      'AVALANCHE': 43114,
      'FANTOM': 250,
      'CRONOS': 25,
      'GNOSIS': 100,
      'CELO': 42220,
      'MOONBEAM': 1284,
      'MOONRIVER': 1285,
      'KLAYTN': 8217,
      'AURORA': 1313161554,
      'METIS': 1088,
      'BOBA': 288,
      'FUSE': 122,
      'EVMOS': 9001,
      'KAVA': 2222,
      'MANTLE': 5000,
      'LINEA': 59144,
      'SCROLL': 534352,
      'POLYGON_ZKEVM': 1101,
      'ZKSYNC': 324,
      'BLAST': 81457,
      'MANTA': 169,
    };
    return exchangeToChainId[exchange] || 1;
  }

  /**
   * 工具方法：从链ID获取交易所名称
   */
  private getExchangeFromChainId(chainId: number): string {
    const chainIdToExchange: Record<number, string> = {
      1: 'ETHEREUM',
      56: 'BSC',
      137: 'POLYGON',
      42161: 'ARBITRUM',
      8453: 'BASE',
      10: 'OPTIMISM',
      43114: 'AVALANCHE',
      250: 'FANTOM',
      25: 'CRONOS',
      100: 'GNOSIS',
      42220: 'CELO',
      1284: 'MOONBEAM',
      1285: 'MOONRIVER',
      8217: 'KLAYTN',
      1313161554: 'AURORA',
      1088: 'METIS',
      288: 'BOBA',
      122: 'FUSE',
      9001: 'EVMOS',
      2222: 'KAVA',
      5000: 'MANTLE',
      59144: 'LINEA',
      534352: 'SCROLL',
      1101: 'POLYGON_ZKEVM',
      324: 'ZKSYNC',
      81457: 'BLAST',
      169: 'MANTA',
    };
    return chainIdToExchange[chainId] || 'ETHEREUM';
  }

  /**
   * 工具方法：解析符号名称
   */
  private parseSymbolName(symbolName: string): { base: string; quote: string; chainId: number } {
    // 支持格式: TOKEN1/TOKEN2, ADDRESS1/ADDRESS2, CHAIN:TOKEN1/TOKEN2
    let chainId = 1; // 默认以太坊
    let pairString = symbolName;

    // 检查是否包含链前缀
    if (symbolName.includes(':')) {
      const [chainPrefix, pair] = symbolName.split(':', 2);
      chainId = this.getChainIdFromExchange(chainPrefix);
      pairString = pair;
    }

    const [base, quote] = pairString.split('/', 2);
    if (!base || !quote) {
      throw new Error(`Invalid symbol format: ${symbolName}`);
    }

    return { base, quote, chainId };
  }

  /**
   * 工具方法：转换代币为搜索符号
   */
  private tokenToSearchSymbol(token: TokenInfo, exchange: string): SearchSymbol {
    // 默认与USDC配对
    const quoteSymbol = 'USDC';
    const symbolName = `${token.symbol}/${quoteSymbol}`;
    
    return {
      symbol: symbolName,
      full_name: `${exchange}:${symbolName}`,
      description: `${token.name} / USD Coin`,
      exchange,
      ticker: symbolName,
      type: 'crypto',
    };
  }

  /**
   * 工具方法：分辨率转时间框架
   */
  private resolutionToTimeframe(resolution: string): Timeframe {
    const resolutionMap: Record<string, Timeframe> = {
      '1': '1m',
      '5': '5m',
      '15': '15m',
      '60': '1h',
      '240': '4h',
      '1D': '1d',
      '1W': '1w',
    };
    return resolutionMap[resolution] || '1h';
  }

  /**
   * 工具方法：获取更新间隔
   */
  private getUpdateInterval(resolution: string): number {
    const intervals: Record<string, number> = {
      '1': 1000,     // 1秒
      '5': 5000,     // 5秒
      '15': 15000,   // 15秒
      '60': 30000,   // 30秒
      '240': 60000,  // 1分钟
      '1D': 300000,  // 5分钟
      '1W': 600000,  // 10分钟
    };
    return intervals[resolution] || 30000;
  }

  /**
   * 错误处理：验证符号格式
   */
  private isValidSymbolFormat(symbolName: string): boolean {
    // 支持格式: 
    // - TOKEN1/TOKEN2
    // - ADDRESS1/ADDRESS2
    // - CHAIN:TOKEN1/TOKEN2
    // - CHAIN:ADDRESS1/ADDRESS2
    const symbolPattern = /^([A-Z_]+:)?[A-Za-z0-9_]+\/[A-Za-z0-9_]+$/;
    const addressPattern = /^([A-Z_]+:)?0x[a-fA-F0-9]{40}\/0x[a-fA-F0-9]{40}$/;
    
    return symbolPattern.test(symbolName) || addressPattern.test(symbolName);
  }

  /**
   * 错误处理：验证时间框架
   */
  private isValidResolution(resolution: string): boolean {
    return this.supportedResolutions.includes(resolution);
  }

  /**
   * 错误处理：验证时间范围
   */
  private isValidTimeRange(periodParams: PeriodParams): boolean {
    // 基本验证
    if (periodParams.from >= periodParams.to) {
      return false;
    }

    // 检查时间范围是否合理（不超过10年）
    const maxTimeRange = 10 * 365 * 24 * 60 * 60; // 10年的秒数
    if (periodParams.to - periodParams.from > maxTimeRange) {
      return false;
    }

    // 检查countBack是否合理
    if (periodParams.countBack && (periodParams.countBack < 0 || periodParams.countBack > 10000)) {
      return false;
    }

    return true;
  }

  /**
   * 错误处理：格式化错误信息
   * Requirements 3.7: 统一错误格式
   */
  private formatError(code: string, message: string, details?: any): { code: string; message: string; details?: any } {
    const timestamp = new Date().toISOString();
    const errorId = `udf_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    
    const formattedError = {
      code,
      message: `[${code}] ${message}`,
      timestamp,
      errorId,
      service: 'UDFDatafeed',
      ...(details && { details })
    };

    // 在调试模式下记录详细错误
    if (this.config.debug) {
      console.error('UDF Error:', formattedError);
    }

    return formattedError;
  }

  /**
   * 清理资源
   */
  public cleanup(): void {
    // 清理所有实时订阅
    for (const [guid, interval] of this.realTimeSubscriptions) {
      clearInterval(interval);
    }
    this.realTimeSubscriptions.clear();

    if (this.config.debug) {
      console.log('UDFDatafeed cleanup completed');
    }
  }

  /**
   * 获取配置信息
   */
  public getConfig(): UDFConfig {
    return { ...this.config };
  }

  /**
   * 获取统计信息
   */
  public getStats() {
    return {
      activeSubscriptions: this.realTimeSubscriptions.size,
      supportedResolutions: this.supportedResolutions.length,
      supportedExchanges: this.exchanges.length,
      config: this.config,
    };
  }
}

// 导出单例实例
export const udfDatafeed = new UDFDatafeed({
  debug: process.env.NODE_ENV === 'development',
  enableSearch: true,
  enableMarks: false,
  enableTimescaleMarks: false,
  maxSearchResults: 50,
  searchTimeout: 5000,
});

// 清理函数
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    udfDatafeed.cleanup();
  });
}