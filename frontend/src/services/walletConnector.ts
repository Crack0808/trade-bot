import { 
  connect, 
  disconnect, 
  switchChain,
  getAccount,
  watchAccount,
  watchChainId,
} from '@wagmi/core'
import { wagmiConfig, chainIdToType } from '../config/wagmi'
import { WalletType, ChainType } from './walletDetector'

export interface ConnectionResult {
  success: boolean
  address?: string
  chainId?: number
  chainType?: ChainType
  error?: string
}

export interface IWalletConnector {
  connect(walletType: WalletType): Promise<ConnectionResult>
  disconnect(): Promise<void>
  switchChain(chainId: number): Promise<boolean>
  getAddress(): string | null
  getChainId(): number | null
  onAccountChange(callback: (address: string) => void): () => void
  onChainChange(callback: (chainId: number) => void): () => void
}

/**
 * WalletConnector - 钱包连接器核心类
 * Requirements: 3.1 - 触发钱包连接请求
 * Requirements: 6.4 - 支持网络切换
 */
export class WalletConnector implements IWalletConnector {
  private accountUnwatch: (() => void) | null = null
  private chainUnwatch: (() => void) | null = null

  /**
   * 连接指定类型的钱包
   * Requirements: 3.1 - 触发对应钱包的连接请求
   * Requirements: 3.2 - 获取用户的钱包地址
   */
  async connect(_walletType: WalletType): Promise<ConnectionResult> {
    try {
      // 使用 wagmi 的 connect 函数
      // RainbowKit 会处理具体的钱包选择
      const result = await connect(wagmiConfig, {
        connector: wagmiConfig.connectors[0], // 使用第一个可用的连接器
      })

      if (result.accounts && result.accounts.length > 0) {
        const address = result.accounts[0]
        const chainId = result.chainId
        const chainType = chainIdToType[chainId] as ChainType

        return {
          success: true,
          address,
          chainId,
          chainType,
        }
      }

      return {
        success: false,
        error: 'No accounts returned',
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      
      // 处理用户拒绝的情况
      if (errorMessage.includes('rejected') || errorMessage.includes('denied')) {
        return {
          success: false,
          error: 'CONNECTION_REJECTED',
        }
      }

      // 处理超时
      if (errorMessage.includes('timeout')) {
        return {
          success: false,
          error: 'CONNECTION_TIMEOUT',
        }
      }

      return {
        success: false,
        error: errorMessage,
      }
    }
  }

  /**
   * 断开钱包连接
   * Requirements: 4.5 - 用户主动断开连接
   */
  async disconnect(): Promise<void> {
    try {
      await disconnect(wagmiConfig)
    } catch (error) {
      console.error('Disconnect error:', error)
    }
  }

  /**
   * 切换网络
   * Requirements: 6.4 - 支持用户切换网络
   */
  async switchChain(chainId: number): Promise<boolean> {
    try {
      await switchChain(wagmiConfig, { chainId })
      return true
    } catch (error) {
      console.error('Switch chain error:', error)
      return false
    }
  }

  /**
   * 获取当前连接的钱包地址
   */
  getAddress(): string | null {
    const account = getAccount(wagmiConfig)
    return account.address || null
  }

  /**
   * 获取当前连接的链ID
   */
  getChainId(): number | null {
    const account = getAccount(wagmiConfig)
    return account.chainId || null
  }

  /**
   * 监听账户变更
   */
  onAccountChange(callback: (address: string) => void): () => void {
    this.accountUnwatch = watchAccount(wagmiConfig, {
      onChange: (account) => {
        if (account.address) {
          callback(account.address)
        }
      },
    })
    return this.accountUnwatch
  }

  /**
   * 监听链变更
   * Requirements: 6.5 - 网络切换成功后更新会话
   */
  onChainChange(callback: (chainId: number) => void): () => void {
    this.chainUnwatch = watchChainId(wagmiConfig, {
      onChange: (chainId) => {
        callback(chainId)
      },
    })
    return this.chainUnwatch
  }

  /**
   * 清理所有监听器
   */
  cleanup(): void {
    if (this.accountUnwatch) {
      this.accountUnwatch()
      this.accountUnwatch = null
    }
    if (this.chainUnwatch) {
      this.chainUnwatch()
      this.chainUnwatch = null
    }
  }
}

// 导出单例实例
export const walletConnector = new WalletConnector()
