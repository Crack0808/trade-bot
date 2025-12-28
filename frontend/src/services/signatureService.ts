import { signMessage } from '@wagmi/core'
import { wagmiConfig } from '../config/wagmi'

export interface SignatureRequest {
  message: string
  address: string
  timestamp: number
  nonce: string
}

export interface SignatureResult {
  signature: string
  message: string
  address: string
}

/**
 * 签名服务 - 前端签名功能
 * Requirements: 3.3 - 请求用户签名以验证钱包所有权
 * Requirements: 7.1 - 仅请求必要的钱包权限（签名消息）
 */
export class SignatureService {
  private readonly appName: string
  private readonly domain: string

  constructor(appName: string = 'Wallet Authorization', domain: string = 'wallet-auth.app') {
    this.appName = appName
    this.domain = domain
  }

  /**
   * 创建签名请求消息
   * 使用 EIP-191 格式
   */
  createSignatureRequest(address: string): SignatureRequest {
    const timestamp = Date.now()
    const nonce = this.generateNonce()
    const message = this.buildSignatureMessage(address, timestamp, nonce)

    return {
      message,
      address,
      timestamp,
      nonce,
    }
  }

  /**
   * 生成随机 nonce
   */
  private generateNonce(): string {
    return crypto.randomUUID()
  }

  /**
   * 构建签名消息
   * 符合 EIP-4361 (Sign-In with Ethereum) 格式
   */
  private buildSignatureMessage(address: string, timestamp: number, nonce: string): string {
    const date = new Date(timestamp).toISOString()
    
    return `${this.appName} wants you to sign in with your Ethereum account:
${address}

Sign this message to verify your wallet ownership.

URI: https://${this.domain}
Version: 1
Chain ID: 1
Nonce: ${nonce}
Issued At: ${date}`
  }

  /**
   * 请求用户签名
   * 使用 wagmi 的 signMessage 函数
   */
  async requestSignature(request: SignatureRequest): Promise<SignatureResult> {
    try {
      const signature = await signMessage(wagmiConfig, {
        message: request.message,
      })

      return {
        signature,
        message: request.message,
        address: request.address,
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      
      if (errorMessage.includes('rejected') || errorMessage.includes('denied')) {
        throw new Error('SIGNATURE_REJECTED')
      }
      
      throw error
    }
  }

  /**
   * 完整的签名流程
   * 创建请求 -> 请求签名 -> 返回结果
   */
  async signForAddress(address: string): Promise<SignatureResult> {
    const request = this.createSignatureRequest(address)
    return this.requestSignature(request)
  }
}

// 导出单例实例
export const signatureService = new SignatureService()
