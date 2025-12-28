import type { WalletAdapter } from '@solana/wallet-adapter-base'
import { WalletReadyState } from '@solana/wallet-adapter-base'
import { PhantomWalletAdapter } from '@solana/wallet-adapter-wallets'
import { SOLANA_CHAIN_ID, isSolanaAddress } from '../config/solana'

export interface SolanaConnectionResult {
  success: boolean
  address?: string
  chainId: number
  error?: string
}

export interface ISolanaConnector {
  connect(): Promise<SolanaConnectionResult>
  disconnect(): Promise<void>
  getAddress(): string | null
  isConnected(): boolean
  signMessage(message: Uint8Array): Promise<Uint8Array | null>
}

/**
 * SolanaConnector - Solana 钱包连接器
 * Requirements: 2.1 - 支持 Phantom 钱包
 * Requirements: 6.2 - 支持 Solana 链
 */
export class SolanaConnector implements ISolanaConnector {
  private adapter: WalletAdapter
  private _address: string | null = null

  constructor() {
    this.adapter = new PhantomWalletAdapter()
  }

  /**
   * 检测 Phantom 钱包是否已安装
   */
  isPhantomInstalled(): boolean {
    return this.adapter.readyState === WalletReadyState.Installed ||
           this.adapter.readyState === WalletReadyState.Loadable
  }

  /**
   * 获取 Phantom 下载链接
   */
  getPhantomDownloadUrl(): string {
    return 'https://phantom.app/download'
  }

  /**
   * 连接 Phantom 钱包
   * Requirements: 3.1 - 触发钱包连接请求
   * Requirements: 3.2 - 获取用户的钱包地址
   */
  async connect(): Promise<SolanaConnectionResult> {
    try {
      if (!this.isPhantomInstalled()) {
        return {
          success: false,
          chainId: SOLANA_CHAIN_ID,
          error: 'WALLET_NOT_INSTALLED',
        }
      }

      await this.adapter.connect()

      if (this.adapter.publicKey) {
        this._address = this.adapter.publicKey.toBase58()
        
        return {
          success: true,
          address: this._address,
          chainId: SOLANA_CHAIN_ID,
        }
      }

      return {
        success: false,
        chainId: SOLANA_CHAIN_ID,
        error: 'No public key returned',
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      
      if (errorMessage.includes('rejected') || errorMessage.includes('denied')) {
        return {
          success: false,
          chainId: SOLANA_CHAIN_ID,
          error: 'CONNECTION_REJECTED',
        }
      }

      return {
        success: false,
        chainId: SOLANA_CHAIN_ID,
        error: errorMessage,
      }
    }
  }

  /**
   * 断开连接
   */
  async disconnect(): Promise<void> {
    try {
      await this.adapter.disconnect()
      this._address = null
    } catch (error) {
      console.error('Solana disconnect error:', error)
    }
  }

  /**
   * 获取当前连接的地址
   */
  getAddress(): string | null {
    if (this.adapter.publicKey) {
      return this.adapter.publicKey.toBase58()
    }
    return this._address
  }

  /**
   * 检查是否已连接
   */
  isConnected(): boolean {
    return this.adapter.connected
  }

  /**
   * 签名消息
   * Requirements: 3.3 - 请求用户签名
   */
  async signMessage(message: Uint8Array): Promise<Uint8Array | null> {
    try {
      if (!this.adapter.connected) {
        return null
      }

      // PhantomWalletAdapter 有 signMessage 方法
      const phantomAdapter = this.adapter as any
      if (typeof phantomAdapter.signMessage !== 'function') {
        return null
      }

      const signature = await phantomAdapter.signMessage(message)
      return signature
    } catch (error) {
      console.error('Solana sign message error:', error)
      return null
    }
  }

  /**
   * 验证 Solana 地址格式
   */
  static isValidAddress(address: string): boolean {
    return isSolanaAddress(address)
  }
}

// 导出单例实例
export const solanaConnector = new SolanaConnector()
