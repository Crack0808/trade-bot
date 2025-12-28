/**
 * Token Database Service
 * 
 * 代币信息数据库服务（前端模拟实现）
 * 在实际项目中应该连接到后端数据库
 */

import { TokenInfo } from '../types/tradingview';

interface TokenRecord extends TokenInfo {
  createdAt: number;
  updatedAt: number;
}

export class TokenDatabase {
  private tokens = new Map<string, TokenRecord>(); // key: chainId:address
  private readonly STORAGE_KEY = 'tradingview_tokens';

  constructor() {
    this.loadFromStorage();
  }

  /**
   * 保存代币信息
   */
  async saveToken(token: TokenInfo): Promise<void> {
    const key = `${token.chainId}:${token.address.toLowerCase()}`;
    const now = Date.now();
    
    const existing = this.tokens.get(key);
    const record: TokenRecord = {
      ...token,
      address: token.address.toLowerCase(),
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    this.tokens.set(key, record);
    await this.saveToStorage();
  }

  /**
   * 获取代币信息
   */
  async getToken(address: string, chainId: number): Promise<TokenInfo | null> {
    const key = `${chainId}:${address.toLowerCase()}`;
    const record = this.tokens.get(key);
    
    if (!record) return null;

    // 返回TokenInfo（不包含数据库字段）
    const { createdAt, updatedAt, ...tokenInfo } = record;
    return tokenInfo;
  }

  /**
   * 搜索代币
   */
  async searchTokens(query: string, chainId: number, limit = 50): Promise<TokenInfo[]> {
    const queryLower = query.toLowerCase();
    const results: TokenInfo[] = [];

    for (const [key, record] of this.tokens) {
      if (record.chainId !== chainId) continue;

      // 匹配符号、名称或地址
      if (
        record.symbol.toLowerCase().includes(queryLower) ||
        record.name.toLowerCase().includes(queryLower) ||
        record.address.toLowerCase().includes(queryLower)
      ) {
        const { createdAt, updatedAt, ...tokenInfo } = record;
        results.push(tokenInfo);
      }

      if (results.length >= limit) break;
    }

    return results;
  }

  /**
   * 获取已验证的代币
   */
  async getVerifiedTokens(chainId: number, limit = 100): Promise<TokenInfo[]> {
    const results: TokenInfo[] = [];

    for (const [key, record] of this.tokens) {
      if (record.chainId !== chainId || !record.verified) continue;

      const { createdAt, updatedAt, ...tokenInfo } = record;
      results.push(tokenInfo);

      if (results.length >= limit) break;
    }

    return results;
  }

  /**
   * 批量保存代币
   */
  async saveTokens(tokens: TokenInfo[]): Promise<void> {
    const now = Date.now();

    for (const token of tokens) {
      const key = `${token.chainId}:${token.address.toLowerCase()}`;
      const existing = this.tokens.get(key);
      
      const record: TokenRecord = {
        ...token,
        address: token.address.toLowerCase(),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };

      this.tokens.set(key, record);
    }

    await this.saveToStorage();
  }

  /**
   * 删除代币
   */
  async deleteToken(address: string, chainId: number): Promise<boolean> {
    const key = `${chainId}:${address.toLowerCase()}`;
    const deleted = this.tokens.delete(key);
    
    if (deleted) {
      await this.saveToStorage();
    }
    
    return deleted;
  }

  /**
   * 获取代币统计
   */
  async getStats(): Promise<{
    totalTokens: number;
    verifiedTokens: number;
    tokensByChain: Record<number, number>;
  }> {
    let totalTokens = 0;
    let verifiedTokens = 0;
    const tokensByChain: Record<number, number> = {};

    for (const [key, record] of this.tokens) {
      totalTokens++;
      
      if (record.verified) {
        verifiedTokens++;
      }

      tokensByChain[record.chainId] = (tokensByChain[record.chainId] || 0) + 1;
    }

    return {
      totalTokens,
      verifiedTokens,
      tokensByChain,
    };
  }

  /**
   * 清理过期数据
   */
  async cleanup(maxAge = 30 * 24 * 60 * 60 * 1000): Promise<number> { // 30天
    const cutoff = Date.now() - maxAge;
    let deletedCount = 0;

    for (const [key, record] of this.tokens) {
      // 保留已验证的代币，只清理未验证的过期代币
      if (!record.verified && record.updatedAt < cutoff) {
        this.tokens.delete(key);
        deletedCount++;
      }
    }

    if (deletedCount > 0) {
      await this.saveToStorage();
    }

    return deletedCount;
  }

  /**
   * 从localStorage加载数据
   */
  private loadFromStorage(): void {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (stored) {
        const data = JSON.parse(stored);
        this.tokens = new Map(data);
      }
    } catch (error) {
      console.warn('Failed to load tokens from storage:', error);
    }
  }

  /**
   * 保存数据到localStorage
   */
  private async saveToStorage(): Promise<void> {
    try {
      const data = Array.from(this.tokens.entries());
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      console.warn('Failed to save tokens to storage:', error);
    }
  }

  /**
   * 导出数据
   */
  exportData(): TokenRecord[] {
    return Array.from(this.tokens.values());
  }

  /**
   * 导入数据
   */
  async importData(tokens: TokenRecord[]): Promise<void> {
    for (const token of tokens) {
      const key = `${token.chainId}:${token.address.toLowerCase()}`;
      this.tokens.set(key, token);
    }
    
    await this.saveToStorage();
  }

  /**
   * 清空所有数据
   */
  async clear(): Promise<void> {
    this.tokens.clear();
    await this.saveToStorage();
  }
}

// 导出单例实例
export const tokenDatabase = new TokenDatabase();

// 定期清理过期数据
if (typeof window !== 'undefined') {
  setInterval(async () => {
    try {
      const deletedCount = await tokenDatabase.cleanup();
      if (deletedCount > 0) {
        console.log(`Cleaned up ${deletedCount} expired tokens`);
      }
    } catch (error) {
      console.warn('Token cleanup failed:', error);
    }
  }, 24 * 60 * 60 * 1000); // 每24小时清理一次
}