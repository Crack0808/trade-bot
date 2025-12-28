# Design Document: Wallet Authorization System

## Overview

钱包授权连接系统采用前端为主的架构，使用现代 Web3 库实现多钱包连接。系统通过生成唯一授权链接，引导用户完成钱包连接和签名验证，最终将授权凭证传递给交易工具。

## Architecture

```mermaid
graph TB
    subgraph "Frontend"
        AL[Authorization Link] --> WS[Wallet Selection UI]
        WS --> WC[Wallet Connector]
        WC --> SM[Session Manager]
    end
    
    subgraph "Wallet Providers"
        WC --> MM[MetaMask]
        WC --> CB[Coinbase Wallet]
        WC --> TW[Trust Wallet]
        WC --> PH[Phantom]
        WC --> OKX[OKX Wallet]
        WC --> TP[TokenPocket]
        WC --> WCT[WalletConnect]
        WC --> HW[Hardware Wallets]
    end
    
    subgraph "Backend Services"
        SM --> AS[Auth Service]
        AS --> DB[(Session Storage)]
        AS --> TT[Trading Tool Interface]
    end
```

### 技术选型

- **前端框架**: React + TypeScript
- **Web3 连接库**: wagmi + viem (EVM链) + @solana/wallet-adapter (Solana)
- **多钱包聚合**: RainbowKit 或 Web3Modal
- **状态管理**: Zustand
- **后端**: Node.js + Express
- **数据库**: Redis (会话存储)

## Components and Interfaces

### 1. Authorization Link Generator

```typescript
interface AuthorizationLinkConfig {
  baseUrl: string;
  expiresIn: number; // 秒
  callbackUrl: string;
  metadata?: Record<string, string>;
}

interface AuthorizationLink {
  id: string;
  url: string;
  expiresAt: Date;
  createdAt: Date;
}

interface IAuthLinkGenerator {
  generate(config: AuthorizationLinkConfig): Promise<AuthorizationLink>;
  validate(linkId: string): Promise<boolean>;
  revoke(linkId: string): Promise<void>;
}
```

### 2. Wallet Connector

```typescript
type WalletType = 
  | 'metamask' 
  | 'coinbase' 
  | 'trust' 
  | 'phantom' 
  | 'okx' 
  | 'tokenpocket'
  | 'walletconnect' 
  | 'ledger' 
  | 'trezor';

type ChainType = 
  | 'ethereum' 
  | 'bsc' 
  | 'polygon' 
  | 'arbitrum' 
  | 'optimism' 
  | 'avalanche' 
  | 'solana';

interface WalletInfo {
  type: WalletType;
  name: string;
  icon: string;
  installed: boolean;
  downloadUrl: string;
  supportedChains: ChainType[];
}

interface ConnectionResult {
  success: boolean;
  address?: string;
  chainId?: number;
  error?: string;
}

interface IWalletConnector {
  detectWallets(): Promise<WalletInfo[]>;
  connect(walletType: WalletType): Promise<ConnectionResult>;
  disconnect(): Promise<void>;
  switchChain(chainId: number): Promise<boolean>;
  getAddress(): string | null;
  getChainId(): number | null;
  onAccountChange(callback: (address: string) => void): void;
  onChainChange(callback: (chainId: number) => void): void;
}
```

### 3. Signature Verifier

```typescript
interface SignatureRequest {
  message: string;
  address: string;
  timestamp: number;
  nonce: string;
}

interface SignatureResult {
  signature: string;
  message: string;
  address: string;
}

interface ISignatureVerifier {
  createSignatureRequest(address: string): SignatureRequest;
  requestSignature(request: SignatureRequest): Promise<SignatureResult>;
  verifySignature(result: SignatureResult): Promise<boolean>;
}
```

### 4. Session Manager

```typescript
interface AuthorizationSession {
  id: string;
  linkId: string;
  walletAddress: string;
  walletType: WalletType;
  chainId: number;
  signature: string;
  createdAt: Date;
  expiresAt: Date;
  isActive: boolean;
}

interface SessionCredential {
  sessionId: string;
  token: string;
  expiresAt: Date;
}

interface ISessionManager {
  createSession(params: {
    linkId: string;
    walletAddress: string;
    walletType: WalletType;
    chainId: number;
    signature: string;
    expiresIn: number;
  }): Promise<AuthorizationSession>;
  
  getSession(sessionId: string): Promise<AuthorizationSession | null>;
  validateSession(sessionId: string): Promise<boolean>;
  invalidateSession(sessionId: string): Promise<void>;
  generateCredential(session: AuthorizationSession): SessionCredential;
}
```

### 5. Trading Tool Interface

```typescript
interface AuthorizationCallback {
  sessionId: string;
  walletAddress: string;
  chainId: number;
  timestamp: number;
  signature: string;
}

interface ITradingToolInterface {
  onAuthorizationComplete(callback: AuthorizationCallback): Promise<void>;
  validateCredential(credential: SessionCredential): Promise<boolean>;
  revokeAuthorization(sessionId: string): Promise<void>;
}
```

## Data Models

### Authorization Link

```typescript
interface AuthLinkEntity {
  id: string;           // UUID
  url: string;          // 完整授权URL
  callbackUrl: string;  // 授权成功后的回调URL
  metadata: Record<string, string>;
  createdAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
  isRevoked: boolean;
}
```

### Session Entity

```typescript
interface SessionEntity {
  id: string;           // UUID
  linkId: string;       // 关联的授权链接ID
  walletAddress: string;
  walletType: WalletType;
  chainType: ChainType;
  chainId: number;
  signatureMessage: string;
  signature: string;
  createdAt: Date;
  expiresAt: Date;
  lastActivityAt: Date;
  isActive: boolean;
  revokedAt: Date | null;
  revokeReason: string | null;
}
```

### Wallet Detection Result

```typescript
interface WalletDetectionResult {
  available: WalletInfo[];
  recommended: WalletType[];
  isMobile: boolean;
  hasInjectedProvider: boolean;
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*



### Property 1: Authorization Link Uniqueness

*For any* set of generated authorization links, each link SHALL have a unique identifier, and no two links SHALL share the same ID.

**Validates: Requirements 1.1**

### Property 2: Authorization Link Expiration Validity

*For any* generated authorization link, the expiration timestamp SHALL be greater than the creation timestamp, and the difference SHALL equal the configured expiration duration.

**Validates: Requirements 1.1**

### Property 3: Wallet Detection Consistency

*For any* wallet type in the supported list, the detection function SHALL return consistent results (installed or not installed) for the same browser environment.

**Validates: Requirements 2.4**

### Property 4: Connection Address Retrieval

*For any* successful wallet connection, the system SHALL return a valid, non-empty wallet address that matches the connected wallet's format (0x... for EVM, base58 for Solana).

**Validates: Requirements 3.2**

### Property 5: Session Data Completeness

*For any* created authorization session, the session object SHALL contain all required fields: wallet address, signature, timestamp, session ID, chain ID, and wallet type.

**Validates: Requirements 4.1**

### Property 6: Session Credential Round-Trip

*For any* valid authorization session, generating a credential and then validating that credential SHALL return true, and the session data SHALL be retrievable.

**Validates: Requirements 4.3, 5.3**

### Property 7: Session Expiration Enforcement

*For any* session with a configured expiration time, validation requests after the expiration time SHALL return false.

**Validates: Requirements 4.4**

### Property 8: Session Invalidation Immediacy

*For any* active session, after calling invalidate/disconnect, subsequent validation requests SHALL return false.

**Validates: Requirements 4.5**

### Property 9: Network Switch Session Update

*For any* active session, after a successful network switch, the session's chain ID SHALL be updated to match the new network.

**Validates: Requirements 6.4, 6.5**

### Property 10: Authorization Callback Invocation

*For any* successful authorization flow, the trading tool callback SHALL be invoked with valid session data including session ID, wallet address, and chain ID.

**Validates: Requirements 5.2**

## Error Handling

### Connection Errors

| Error Type | Handling Strategy |
|------------|-------------------|
| Wallet Not Installed | 显示下载链接和安装指引 |
| User Rejected | 显示友好提示，允许重试 |
| Connection Timeout | 自动重试一次，然后显示超时提示 |
| Network Error | 显示网络错误提示，建议检查网络连接 |
| Invalid Chain | 提示用户切换到支持的网络 |

### Session Errors

| Error Type | Handling Strategy |
|------------|-------------------|
| Session Expired | 返回过期错误，引导用户重新授权 |
| Session Not Found | 返回404错误 |
| Invalid Signature | 拒绝创建会话，提示签名验证失败 |
| Link Expired | 显示过期提示，提供重新生成选项 |

### Error Response Format

```typescript
interface ErrorResponse {
  code: string;
  message: string;
  details?: Record<string, unknown>;
  retryable: boolean;
  suggestedAction?: string;
}

// Error codes
const ErrorCodes = {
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
} as const;
```

## Testing Strategy

### Unit Tests

单元测试覆盖以下核心功能：

1. **Authorization Link Generator**
   - 链接生成格式验证
   - 过期时间计算
   - 链接验证逻辑

2. **Wallet Connector**
   - 钱包检测逻辑
   - 地址格式验证
   - 链ID映射

3. **Session Manager**
   - 会话创建
   - 会话验证
   - 会话失效

4. **Signature Verifier**
   - 签名消息生成
   - 签名验证逻辑

### Property-Based Tests

使用 fast-check 库进行属性测试，每个属性测试运行至少100次迭代。

| Property | Test Description |
|----------|------------------|
| Property 1 | 生成大量链接，验证ID唯一性 |
| Property 2 | 生成不同配置的链接，验证过期时间正确性 |
| Property 3 | 模拟不同钱包环境，验证检测一致性 |
| Property 4 | 模拟各种钱包连接，验证地址格式 |
| Property 5 | 创建多个会话，验证数据完整性 |
| Property 6 | 凭证生成和验证的往返测试 |
| Property 7 | 创建不同过期时间的会话，验证过期逻辑 |
| Property 8 | 创建并失效会话，验证即时失效 |
| Property 9 | 模拟网络切换，验证会话更新 |
| Property 10 | 模拟授权流程，验证回调触发 |

### Integration Tests

1. **端到端授权流程**
   - 生成链接 → 访问链接 → 选择钱包 → 连接 → 签名 → 创建会话 → 回调

2. **多钱包集成测试**
   - 测试各主流钱包的连接流程

3. **多链集成测试**
   - 测试不同区块链网络的连接和切换

### Test Configuration

```typescript
// fast-check 配置
const fcConfig = {
  numRuns: 100,
  verbose: true,
  seed: Date.now(),
};
```
