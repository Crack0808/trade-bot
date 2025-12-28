import { v4 as uuidv4 } from 'uuid'
import { 
  AuthorizationLink, 
  AuthorizationLinkConfig, 
  IAuthLinkGenerator,
  AuthLinkEntity 
} from '../types/index.js'

// In-memory storage (replace with Redis in production)
const linkStorage = new Map<string, AuthLinkEntity>()

export class AuthLinkGenerator implements IAuthLinkGenerator {
  /**
   * Generate a new authorization link with unique ID and expiration
   * Requirements: 1.1 - 授权链接包含唯一标识符和过期时间戳
   */
  async generate(config: AuthorizationLinkConfig): Promise<AuthorizationLink> {
    const id = uuidv4()
    const createdAt = new Date()
    const expiresAt = new Date(createdAt.getTime() + config.expiresIn * 1000)
    const url = `${config.baseUrl}/authorize/${id}`

    const entity: AuthLinkEntity = {
      id,
      url,
      callbackUrl: config.callbackUrl,
      metadata: config.metadata || {},
      createdAt,
      expiresAt,
      usedAt: null,
      isRevoked: false,
    }

    linkStorage.set(id, entity)

    return {
      id,
      url,
      expiresAt,
      createdAt,
    }
  }

  /**
   * Validate if a link is still valid (not expired, not revoked)
   * Requirements: 1.3 - 过期链接显示过期提示
   */
  async validate(linkId: string): Promise<boolean> {
    const entity = linkStorage.get(linkId)
    if (!entity) {
      return false
    }

    if (entity.isRevoked) {
      return false
    }

    if (new Date() > entity.expiresAt) {
      return false
    }

    return true
  }

  /**
   * Revoke an authorization link
   */
  async revoke(linkId: string): Promise<void> {
    const entity = linkStorage.get(linkId)
    if (entity) {
      entity.isRevoked = true
      linkStorage.set(linkId, entity)
    }
  }

  /**
   * Mark a link as used
   */
  async markAsUsed(linkId: string): Promise<void> {
    const entity = linkStorage.get(linkId)
    if (entity) {
      entity.usedAt = new Date()
      linkStorage.set(linkId, entity)
    }
  }

  /**
   * Get link entity by ID
   */
  getLink(linkId: string): AuthLinkEntity | undefined {
    return linkStorage.get(linkId)
  }

  /**
   * Get all generated link IDs (for testing)
   */
  getAllLinkIds(): string[] {
    return Array.from(linkStorage.keys())
  }

  /**
   * Clear all links (for testing)
   */
  clearAll(): void {
    linkStorage.clear()
  }
}
