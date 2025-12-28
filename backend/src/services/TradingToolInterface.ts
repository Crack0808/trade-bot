import { SessionCredential, AuthorizationSession } from '../types/index.js'
import { SessionManager } from './SessionManager.js'

export interface AuthorizationCompleteEvent {
  sessionId: string
  walletAddress: string
  chainId: number
  timestamp: Date
}

export type AuthorizationCallback = (event: AuthorizationCompleteEvent) => void | Promise<void>

export interface ITradingToolInterface {
  onAuthorizationComplete(callback: AuthorizationCallback): void
  validateCredential(credential: SessionCredential): Promise<boolean>
  revokeAuthorization(sessionId: string): Promise<boolean>
  getSession(sessionId: string): Promise<AuthorizationSession | null>
}

/**
 * TradingToolInterface - 交易工具接口
 * Requirements: 5.1 - 授权成功后通知交易工具
 * Requirements: 5.2 - 提供回调接口
 * Requirements: 5.3 - 支持验证授权凭证
 * Requirements: 5.4 - 支持撤销授权
 */
export class TradingToolInterface implements ITradingToolInterface {
  private callbacks: AuthorizationCallback[] = []
  private sessionManager: SessionManager

  constructor(sessionManager: SessionManager) {
    this.sessionManager = sessionManager
  }

  /**
   * 注册授权完成回调
   * Requirements: 5.2 - 提供回调接口供交易工具接收授权结果
   */
  onAuthorizationComplete(callback: AuthorizationCallback): void {
    this.callbacks.push(callback)
  }

  /**
   * 触发授权完成事件
   * Requirements: 5.1 - 授权成功后通知交易工具
   */
  async triggerAuthorizationComplete(session: AuthorizationSession): Promise<void> {
    const event: AuthorizationCompleteEvent = {
      sessionId: session.id,
      walletAddress: session.walletAddress,
      chainId: session.chainId,
      timestamp: new Date(),
    }

    for (const callback of this.callbacks) {
      await callback(event)
    }
  }

  /**
   * 验证授权凭证
   * Requirements: 5.3 - 支持验证授权凭证的有效性
   */
  async validateCredential(credential: SessionCredential): Promise<boolean> {
    return this.sessionManager.validateCredential(credential)
  }

  /**
   * 撤销授权
   * Requirements: 5.4 - 支持撤销授权
   */
  async revokeAuthorization(sessionId: string): Promise<boolean> {
    const session = await this.sessionManager.getSession(sessionId)
    if (!session) {
      return false
    }

    await this.sessionManager.invalidateSession(sessionId)
    return true
  }

  /**
   * 获取会话信息
   */
  async getSession(sessionId: string): Promise<AuthorizationSession | null> {
    return this.sessionManager.getSession(sessionId)
  }

  /**
   * 移除所有回调（用于测试）
   */
  clearCallbacks(): void {
    this.callbacks = []
  }

  /**
   * 获取回调数量（用于测试）
   */
  getCallbackCount(): number {
    return this.callbacks.length
  }
}
