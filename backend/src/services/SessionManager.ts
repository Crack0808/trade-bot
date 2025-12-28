import { v4 as uuidv4 } from 'uuid'
import { createHash } from 'crypto'
import {
  AuthorizationSession,
  SessionCredential,
  ISessionManager,
  WalletType,
} from '../types/index.js'

// In-memory storage (replace with Redis in production)
const sessionStorage = new Map<string, AuthorizationSession>()
// Token to session mapping for credential validation
const tokenToSessionMap = new Map<string, string>()

/**
 * SessionManager - 会话管理服务
 * Requirements: 4.1 - 会话包含钱包地址、签名、时间戳和会话ID
 * Requirements: 4.4 - 支持设置过期时间
 * Requirements: 4.5 - 用户主动断开连接时立即使会话失效
 */
export class SessionManager implements ISessionManager {
  /**
   * 创建授权会话
   * Requirements: 4.1 - 会话包含所有必需字段
   */
  async createSession(params: {
    linkId: string
    walletAddress: string
    walletType: WalletType
    chainId: number
    signature: string
    expiresIn: number
  }): Promise<AuthorizationSession> {
    const id = uuidv4()
    const createdAt = new Date()
    const expiresAt = new Date(createdAt.getTime() + params.expiresIn * 1000)

    const session: AuthorizationSession = {
      id,
      linkId: params.linkId,
      walletAddress: params.walletAddress,
      walletType: params.walletType,
      chainId: params.chainId,
      signature: params.signature,
      createdAt,
      expiresAt,
      isActive: true,
    }

    sessionStorage.set(id, session)

    return session
  }

  /**
   * 获取会话信息
   */
  async getSession(sessionId: string): Promise<AuthorizationSession | null> {
    return sessionStorage.get(sessionId) || null
  }

  /**
   * 验证会话是否有效
   * Requirements: 4.4 - 检查过期时间
   */
  async validateSession(sessionId: string): Promise<boolean> {
    const session = sessionStorage.get(sessionId)
    if (!session) {
      return false
    }

    if (!session.isActive) {
      return false
    }

    if (new Date() > session.expiresAt) {
      return false
    }

    return true
  }

  /**
   * 使会话失效
   * Requirements: 4.5 - 立即使会话失效
   */
  async invalidateSession(sessionId: string): Promise<void> {
    const session = sessionStorage.get(sessionId)
    if (session) {
      session.isActive = false
      sessionStorage.set(sessionId, session)
    }
  }

  /**
   * 生成授权凭证
   * Requirements: 4.3 - 返回授权凭证给交易工具
   */
  generateCredential(session: AuthorizationSession): SessionCredential {
    const token = createHash('sha256')
      .update(`${session.id}:${session.walletAddress}:${Date.now()}:${uuidv4()}`)
      .digest('hex')

    // 存储 token 到 session 的映射
    tokenToSessionMap.set(token, session.id)

    return {
      sessionId: session.id,
      token,
      expiresAt: session.expiresAt,
    }
  }

  /**
   * 验证凭证
   * Requirements: 5.3 - 支持验证授权凭证的有效性
   */
  async validateCredential(credential: SessionCredential): Promise<boolean> {
    // 检查 token 是否存在
    const sessionId = tokenToSessionMap.get(credential.token)
    if (!sessionId || sessionId !== credential.sessionId) {
      return false
    }

    // 检查会话是否有效
    return this.validateSession(sessionId)
  }

  /**
   * 通过 token 获取会话
   */
  async getSessionByToken(token: string): Promise<AuthorizationSession | null> {
    const sessionId = tokenToSessionMap.get(token)
    if (!sessionId) {
      return null
    }
    return this.getSession(sessionId)
  }

  /**
   * 更新会话的链ID
   * Requirements: 6.5 - 网络切换成功后更新会话中的网络信息
   */
  async updateChainId(sessionId: string, chainId: number): Promise<boolean> {
    const session = sessionStorage.get(sessionId)
    if (!session || !session.isActive) {
      return false
    }

    session.chainId = chainId
    sessionStorage.set(sessionId, session)
    return true
  }

  /**
   * 获取所有会话ID（用于测试）
   */
  getAllSessionIds(): string[] {
    return Array.from(sessionStorage.keys())
  }

  /**
   * 清除所有会话（用于测试）
   */
  clearAll(): void {
    sessionStorage.clear()
    tokenToSessionMap.clear()
  }
}
