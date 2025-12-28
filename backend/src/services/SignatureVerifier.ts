import { v4 as uuidv4 } from 'uuid'
import { verifyMessage } from 'viem'
import { 
  SignatureRequest, 
  SignatureResult, 
  ISignatureVerifier 
} from '../types/index.js'

/**
 * SignatureVerifier - 签名验证服务
 * Requirements: 3.3 - 请求用户签名以验证钱包所有权
 * Requirements: 7.1 - 仅请求必要的钱包权限
 */
export class SignatureVerifier implements ISignatureVerifier {
  private readonly appName: string
  private readonly domain: string

  constructor(appName: string = 'Wallet Authorization', domain: string = 'wallet-auth.app') {
    this.appName = appName
    this.domain = domain
  }

  /**
   * 创建签名请求消息
   * 使用 EIP-191 格式的消息
   */
  createSignatureRequest(address: string): SignatureRequest {
    const timestamp = Date.now()
    const nonce = uuidv4()
    
    // 构建人类可读的签名消息
    const message = this.buildSignatureMessage(address, timestamp, nonce)

    return {
      message,
      address,
      timestamp,
      nonce,
    }
  }

  /**
   * 构建签名消息
   * 包含应用信息、地址、时间戳和 nonce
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
   * 请求用户签名（前端调用）
   * 这个方法在后端主要用于验证，实际签名在前端完成
   */
  async requestSignature(request: SignatureRequest): Promise<SignatureResult> {
    // 在后端，这个方法主要用于重建签名请求
    // 实际的签名操作在前端通过钱包完成
    return {
      signature: '', // 签名由前端提供
      message: request.message,
      address: request.address,
    }
  }

  /**
   * 验证签名
   * 使用 viem 的 verifyMessage 验证 EIP-191 签名
   */
  async verifySignature(result: SignatureResult): Promise<boolean> {
    try {
      if (!result.signature || !result.message || !result.address) {
        return false
      }

      // 使用 viem 验证签名
      const isValid = await verifyMessage({
        address: result.address as `0x${string}`,
        message: result.message,
        signature: result.signature as `0x${string}`,
      })

      return isValid
    } catch (error) {
      console.error('Signature verification error:', error)
      return false
    }
  }

  /**
   * 从消息中提取 nonce
   */
  extractNonceFromMessage(message: string): string | null {
    const match = message.match(/Nonce: ([a-f0-9-]+)/i)
    return match ? match[1] : null
  }

  /**
   * 从消息中提取时间戳
   */
  extractTimestampFromMessage(message: string): number | null {
    const match = message.match(/Issued At: (.+)$/m)
    if (match) {
      const date = new Date(match[1])
      return isNaN(date.getTime()) ? null : date.getTime()
    }
    return null
  }

  /**
   * 验证消息是否在有效期内
   * @param message 签名消息
   * @param maxAgeMs 最大有效期（毫秒），默认 5 分钟
   */
  isMessageValid(message: string, maxAgeMs: number = 5 * 60 * 1000): boolean {
    const timestamp = this.extractTimestampFromMessage(message)
    if (!timestamp) {
      return false
    }

    const now = Date.now()
    const age = now - timestamp

    return age >= 0 && age <= maxAgeMs
  }
}

// 导出单例实例
export const signatureVerifier = new SignatureVerifier()
