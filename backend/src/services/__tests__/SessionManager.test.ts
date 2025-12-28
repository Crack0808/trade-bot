import { describe, it, expect, beforeEach } from 'vitest'
import * as fc from 'fast-check'
import { SessionManager } from '../SessionManager.js'
import { WalletType } from '../../types/index.js'

describe('SessionManager', () => {
  let sessionManager: SessionManager

  beforeEach(() => {
    sessionManager = new SessionManager()
    sessionManager.clearAll()
  })

  // 生成有效的钱包地址
  const walletAddressArb = fc.array(
    fc.constantFrom(...'0123456789abcdef'.split('')),
    { minLength: 40, maxLength: 40 }
  ).map(chars => `0x${chars.join('')}`)

  // 生成有效的钱包类型
  const walletTypeArb = fc.constantFrom<WalletType>(
    'metamask', 'coinbase', 'trust', 'phantom', 'okx', 'tokenpocket', 'walletconnect', 'ledger'
  )

  // 生成有效的链ID
  const chainIdArb = fc.constantFrom(1, 56, 137, 42161, 10, 43114)

  // 生成有效的签名
  const signatureArb = fc.array(
    fc.constantFrom(...'0123456789abcdef'.split('')),
    { minLength: 130, maxLength: 130 }
  ).map(chars => `0x${chars.join('')}`)

  /**
   * Property 5: Session Data Completeness
   * For any created authorization session, the session object SHALL contain all required fields:
   * wallet address, signature, timestamp, session ID, chain ID, and wallet type.
   * 
   * **Feature: wallet-authorization, Property 5: Session Data Completeness**
   * **Validates: Requirements 4.1**
   */
  describe('Property 5: Session Data Completeness', () => {
    it('should create sessions with all required fields', async () => {
      await fc.assert(
        fc.asyncProperty(
          walletAddressArb,
          walletTypeArb,
          chainIdArb,
          signatureArb,
          fc.integer({ min: 60, max: 86400 }),
          async (walletAddress, walletType, chainId, signature, expiresIn) => {
            sessionManager.clearAll()
            
            const session = await sessionManager.createSession({
              linkId: 'test-link-id',
              walletAddress,
              walletType,
              chainId,
              signature,
              expiresIn,
            })

            // All required fields should be present
            expect(session.id).toBeDefined()
            expect(session.id.length).toBeGreaterThan(0)
            expect(session.walletAddress).toBe(walletAddress)
            expect(session.walletType).toBe(walletType)
            expect(session.chainId).toBe(chainId)
            expect(session.signature).toBe(signature)
            expect(session.createdAt).toBeInstanceOf(Date)
            expect(session.expiresAt).toBeInstanceOf(Date)
            expect(session.isActive).toBe(true)
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should have unique session IDs', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 2, max: 50 }),
          async (count) => {
            sessionManager.clearAll()
            const ids = new Set<string>()

            for (let i = 0; i < count; i++) {
              const session = await sessionManager.createSession({
                linkId: `link-${i}`,
                walletAddress: `0x${'a'.repeat(40)}`,
                walletType: 'metamask',
                chainId: 1,
                signature: `0x${'b'.repeat(130)}`,
                expiresIn: 3600,
              })
              ids.add(session.id)
            }

            expect(ids.size).toBe(count)
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should preserve all data when retrieving session', async () => {
      await fc.assert(
        fc.asyncProperty(
          walletAddressArb,
          walletTypeArb,
          chainIdArb,
          signatureArb,
          async (walletAddress, walletType, chainId, signature) => {
            sessionManager.clearAll()
            
            const created = await sessionManager.createSession({
              linkId: 'test-link',
              walletAddress,
              walletType,
              chainId,
              signature,
              expiresIn: 3600,
            })

            const retrieved = await sessionManager.getSession(created.id)

            expect(retrieved).not.toBeNull()
            expect(retrieved!.id).toBe(created.id)
            expect(retrieved!.walletAddress).toBe(walletAddress)
            expect(retrieved!.walletType).toBe(walletType)
            expect(retrieved!.chainId).toBe(chainId)
            expect(retrieved!.signature).toBe(signature)
          }
        ),
        { numRuns: 100 }
      )
    })
  })

  /**
   * Property 6: Session Credential Round-Trip
   * For any valid session, generating a credential and then validating it SHALL return true,
   * and the credential SHALL contain the correct session ID and expiration time.
   * 
   * **Feature: wallet-authorization, Property 6: Session Credential Round-Trip**
   * **Validates: Requirements 4.3, 5.3**
   */
  describe('Property 6: Session Credential Round-Trip', () => {
    it('should generate valid credentials that can be validated', async () => {
      await fc.assert(
        fc.asyncProperty(
          walletAddressArb,
          walletTypeArb,
          chainIdArb,
          signatureArb,
          fc.integer({ min: 60, max: 86400 }),
          async (walletAddress, walletType, chainId, signature, expiresIn) => {
            sessionManager.clearAll()
            
            const session = await sessionManager.createSession({
              linkId: 'test-link',
              walletAddress,
              walletType,
              chainId,
              signature,
              expiresIn,
            })

            const credential = sessionManager.generateCredential(session)

            // Credential should have correct session ID
            expect(credential.sessionId).toBe(session.id)
            // Credential should have same expiration as session
            expect(credential.expiresAt.getTime()).toBe(session.expiresAt.getTime())
            // Token should be a valid hex string
            expect(credential.token).toMatch(/^[a-f0-9]{64}$/)

            // Credential should be valid
            const isValid = await sessionManager.validateCredential(credential)
            expect(isValid).toBe(true)
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should retrieve session by token', async () => {
      await fc.assert(
        fc.asyncProperty(
          walletAddressArb,
          walletTypeArb,
          chainIdArb,
          signatureArb,
          async (walletAddress, walletType, chainId, signature) => {
            sessionManager.clearAll()
            
            const session = await sessionManager.createSession({
              linkId: 'test-link',
              walletAddress,
              walletType,
              chainId,
              signature,
              expiresIn: 3600,
            })

            const credential = sessionManager.generateCredential(session)
            const retrieved = await sessionManager.getSessionByToken(credential.token)

            expect(retrieved).not.toBeNull()
            expect(retrieved!.id).toBe(session.id)
            expect(retrieved!.walletAddress).toBe(walletAddress)
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should reject invalid tokens', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.hexaString({ minLength: 64, maxLength: 64 }),
          async (fakeToken) => {
            sessionManager.clearAll()
            
            const session = await sessionManager.createSession({
              linkId: 'test-link',
              walletAddress: `0x${'a'.repeat(40)}`,
              walletType: 'metamask',
              chainId: 1,
              signature: `0x${'b'.repeat(130)}`,
              expiresIn: 3600,
            })

            // Generate real credential but use fake token
            const credential = sessionManager.generateCredential(session)
            const fakeCredential = { ...credential, token: fakeToken }

            const isValid = await sessionManager.validateCredential(fakeCredential)
            // Should be invalid unless by extreme coincidence the fake token matches
            const realSession = await sessionManager.getSessionByToken(fakeToken)
            if (!realSession) {
              expect(isValid).toBe(false)
            }
          }
        ),
        { numRuns: 100 }
      )
    })
  })

  /**
   * Property 7: Session Expiration Enforcement
   * For any session with expiration time T, validation SHALL return true before T
   * and SHALL return false after T.
   * 
   * **Feature: wallet-authorization, Property 7: Session Expiration Enforcement**
   * **Validates: Requirements 4.4**
   */
  describe('Property 7: Session Expiration Enforcement', () => {
    it('should validate active sessions before expiration', async () => {
      await fc.assert(
        fc.asyncProperty(
          walletAddressArb,
          walletTypeArb,
          chainIdArb,
          signatureArb,
          fc.integer({ min: 60, max: 86400 }),
          async (walletAddress, walletType, chainId, signature, expiresIn) => {
            sessionManager.clearAll()
            
            const session = await sessionManager.createSession({
              linkId: 'test-link',
              walletAddress,
              walletType,
              chainId,
              signature,
              expiresIn,
            })

            // Session should be valid immediately after creation
            const isValid = await sessionManager.validateSession(session.id)
            expect(isValid).toBe(true)
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should reject expired sessions', async () => {
      await fc.assert(
        fc.asyncProperty(
          walletAddressArb,
          walletTypeArb,
          async (walletAddress, walletType) => {
            sessionManager.clearAll()
            
            // Create session with 1 second expiration
            const session = await sessionManager.createSession({
              linkId: 'test-link',
              walletAddress,
              walletType,
              chainId: 1,
              signature: `0x${'b'.repeat(130)}`,
              expiresIn: 1,
            })

            // Manually set expiration to past
            const expiredSession = await sessionManager.getSession(session.id)
            if (expiredSession) {
              expiredSession.expiresAt = new Date(Date.now() - 1000)
            }

            const isValid = await sessionManager.validateSession(session.id)
            expect(isValid).toBe(false)
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should reject credentials for expired sessions', async () => {
      await fc.assert(
        fc.asyncProperty(
          walletAddressArb,
          walletTypeArb,
          async (walletAddress, walletType) => {
            sessionManager.clearAll()
            
            const session = await sessionManager.createSession({
              linkId: 'test-link',
              walletAddress,
              walletType,
              chainId: 1,
              signature: `0x${'b'.repeat(130)}`,
              expiresIn: 1,
            })

            const credential = sessionManager.generateCredential(session)

            // Manually expire the session
            const storedSession = await sessionManager.getSession(session.id)
            if (storedSession) {
              storedSession.expiresAt = new Date(Date.now() - 1000)
            }

            const isValid = await sessionManager.validateCredential(credential)
            expect(isValid).toBe(false)
          }
        ),
        { numRuns: 100 }
      )
    })
  })

  /**
   * Property 8: Session Invalidation Immediacy
   * When a session is invalidated, subsequent validation calls SHALL immediately return false,
   * regardless of the original expiration time.
   * 
   * **Feature: wallet-authorization, Property 8: Session Invalidation Immediacy**
   * **Validates: Requirements 4.5**
   */
  describe('Property 8: Session Invalidation Immediacy', () => {
    it('should immediately invalidate sessions', async () => {
      await fc.assert(
        fc.asyncProperty(
          walletAddressArb,
          walletTypeArb,
          chainIdArb,
          signatureArb,
          fc.integer({ min: 3600, max: 86400 }), // Long expiration
          async (walletAddress, walletType, chainId, signature, expiresIn) => {
            sessionManager.clearAll()
            
            const session = await sessionManager.createSession({
              linkId: 'test-link',
              walletAddress,
              walletType,
              chainId,
              signature,
              expiresIn,
            })

            // Session should be valid initially
            expect(await sessionManager.validateSession(session.id)).toBe(true)

            // Invalidate the session
            await sessionManager.invalidateSession(session.id)

            // Session should be invalid immediately
            expect(await sessionManager.validateSession(session.id)).toBe(false)
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should invalidate credentials when session is invalidated', async () => {
      await fc.assert(
        fc.asyncProperty(
          walletAddressArb,
          walletTypeArb,
          chainIdArb,
          signatureArb,
          async (walletAddress, walletType, chainId, signature) => {
            sessionManager.clearAll()
            
            const session = await sessionManager.createSession({
              linkId: 'test-link',
              walletAddress,
              walletType,
              chainId,
              signature,
              expiresIn: 86400, // Long expiration
            })

            const credential = sessionManager.generateCredential(session)

            // Credential should be valid initially
            expect(await sessionManager.validateCredential(credential)).toBe(true)

            // Invalidate the session
            await sessionManager.invalidateSession(session.id)

            // Credential should be invalid immediately
            expect(await sessionManager.validateCredential(credential)).toBe(false)
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should mark session as inactive after invalidation', async () => {
      await fc.assert(
        fc.asyncProperty(
          walletAddressArb,
          walletTypeArb,
          async (walletAddress, walletType) => {
            sessionManager.clearAll()
            
            const session = await sessionManager.createSession({
              linkId: 'test-link',
              walletAddress,
              walletType,
              chainId: 1,
              signature: `0x${'b'.repeat(130)}`,
              expiresIn: 3600,
            })

            expect(session.isActive).toBe(true)

            await sessionManager.invalidateSession(session.id)

            const retrieved = await sessionManager.getSession(session.id)
            expect(retrieved).not.toBeNull()
            expect(retrieved!.isActive).toBe(false)
          }
        ),
        { numRuns: 100 }
      )
    })
  })
})
