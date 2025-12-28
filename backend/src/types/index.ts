// Wallet Types
export type WalletType =
  | 'metamask'
  | 'coinbase'
  | 'trust'
  | 'phantom'
  | 'okx'
  | 'tokenpocket'
  | 'walletconnect'
  | 'ledger'
  | 'trezor'

export type ChainType =
  | 'ethereum'
  | 'bsc'
  | 'polygon'
  | 'arbitrum'
  | 'optimism'
  | 'avalanche'
  | 'solana'

// Authorization Link
export interface AuthorizationLinkConfig {
  baseUrl: string
  expiresIn: number // seconds
  callbackUrl: string
  metadata?: Record<string, string>
}

export interface AuthorizationLink {
  id: string
  url: string
  expiresAt: Date
  createdAt: Date
}

export interface AuthLinkEntity {
  id: string
  url: string
  callbackUrl: string
  metadata: Record<string, string>
  createdAt: Date
  expiresAt: Date
  usedAt: Date | null
  isRevoked: boolean
}

export interface IAuthLinkGenerator {
  generate(config: AuthorizationLinkConfig): Promise<AuthorizationLink>
  validate(linkId: string): Promise<boolean>
  revoke(linkId: string): Promise<void>
}

// Session
export interface AuthorizationSession {
  id: string
  linkId: string
  walletAddress: string
  walletType: WalletType
  chainId: number
  signature: string
  createdAt: Date
  expiresAt: Date
  isActive: boolean
}

export interface SessionCredential {
  sessionId: string
  token: string
  expiresAt: Date
}

export interface ISessionManager {
  createSession(params: {
    linkId: string
    walletAddress: string
    walletType: WalletType
    chainId: number
    signature: string
    expiresIn: number
  }): Promise<AuthorizationSession>
  getSession(sessionId: string): Promise<AuthorizationSession | null>
  validateSession(sessionId: string): Promise<boolean>
  invalidateSession(sessionId: string): Promise<void>
  generateCredential(session: AuthorizationSession): SessionCredential
}

// Wallet Info
export interface WalletInfo {
  type: WalletType
  name: string
  icon: string
  installed: boolean
  downloadUrl: string
  supportedChains: ChainType[]
}

export interface ConnectionResult {
  success: boolean
  address?: string
  chainId?: number
  error?: string
}

// Signature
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

export interface ISignatureVerifier {
  createSignatureRequest(address: string): SignatureRequest
  requestSignature(request: SignatureRequest): Promise<SignatureResult>
  verifySignature(result: SignatureResult): Promise<boolean>
}

// Error Handling
export interface ErrorResponse {
  code: string
  message: string
  details?: Record<string, unknown>
  retryable: boolean
  suggestedAction?: string
}

export const ErrorCodes = {
  WALLET_NOT_INSTALLED: 'WALLET_NOT_INSTALLED',
  CONNECTION_REJECTED: 'CONNECTION_REJECTED',
  CONNECTION_TIMEOUT: 'CONNECTION_TIMEOUT',
  NETWORK_ERROR: 'NETWORK_ERROR',
  INVALID_CHAIN: 'INVALID_CHAIN',
  SESSION_EXPIRED: 'SESSION_EXPIRED',
  SESSION_NOT_FOUND: 'SESSION_NOT_FOUND',
  INVALID_SIGNATURE: 'INVALID_SIGNATURE',
  LINK_EXPIRED: 'LINK_EXPIRED',
  LINK_REVOKED: 'LINK_REVOKED',
} as const

// Trading Tool Interface
export interface AuthorizationCallback {
  sessionId: string
  walletAddress: string
  chainId: number
  timestamp: number
  signature: string
}

export interface ITradingToolInterface {
  onAuthorizationComplete(callback: AuthorizationCallback): Promise<void>
  validateCredential(credential: SessionCredential): Promise<boolean>
  revokeAuthorization(sessionId: string): Promise<void>
}
