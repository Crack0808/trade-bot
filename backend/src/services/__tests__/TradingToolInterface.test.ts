import { describe, it, expect, beforeEach, vi } from 'vitest'
import * as fc from 'fast-check'
import { TradingToolInterface, AuthorizationCompleteEvent } from '../TradingToolInterface.js'
import { SessionManager } from '../SessionManager.js'
import { WalletType } from '../../types/index.js'

describe('TradingToolInterface', () => {
  let sessionManager: SessionManager
  let tradingTool: TradingToolInterface

  beforeEach(() => {
    sessionManager = new SessionManager()
    sessionManager.clearAll()
    tradingTool = new TradingToolInterface(sessionManager)
    tradingTool.clearCallbacks()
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
   * Property 10: Authorization Callback Invocation
   * When authorization is completed successfully, all registered callbacks SHALL be invoked
   * with the correct session information including wallet address, chain ID, and session ID.
   * 
   * **Feature: wallet-authorization, Property 10: Authorization Callback Invocation**
   * **Validates: Requirements 5.2**
   */
  describe('Property 10: Authorization Callback Invocation', () => {
    it('should invoke all registered callbacks on authorization complete', async () => {
      await fc.assert(
        fc.asyncProperty(
          walletAddressArb,
          walletTypeArb,
          chainIdArb,
          signatureArb,
          fc.integer({ min: 1, max: 5 }),
          async (walletAddress, walletType, chainId, signature, callbackCount) => {
            sessionManager.clearAll()
            tradingTool.clearCallbacks()

            const receivedEvents: AuthorizationCompleteEvent[] = []

            // Register multiple callbacks
            for (let i = 0; i < callbackCount; i++) {
              tradingTool.onAuthorizationComplete((event) => {
                receivedEvents.push(event)
              })
            }

            // Create session and trigger authorization complete
            const session = await sessionManager.createSession({
              linkId: 'test-link',
              walletAddress,
              walletType,
              chainId,
              signature,
              expiresIn: 3600,
            })

            await tradingTool.triggerAuthorizationComplete(session)

            // All callbacks should have been invoked
            expect(receivedEvents.length).toBe(callbackCount)

            // Each callback should receive correct data
            for (const event of receivedEvents) {
              expect(event.sessionId).toBe(session.id)
              expect(event.walletAddress).toBe(walletAddress)
              expect(event.chainId).toBe(chainId)
              expect(event.timestamp).toBeInstanceOf(Date)
            }
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should pass correct session data to callbacks', async () => {
      await fc.assert(
        fc.asyncProperty(
          walletAddressArb,
          walletTypeArb,
          chainIdArb,
          signatureArb,
          async (walletAddress, walletType, chainId, signature) => {
            sessionManager.clearAll()
            tradingTool.clearCallbacks()

            let receivedEvent: AuthorizationCompleteEvent | null = null

            tradingTool.onAuthorizationComplete((event) => {
              receivedEvent = event
            })

            const session = await sessionManager.createSession({
              linkId: 'test-link',
              walletAddress,
              walletType,
              chainId,
              signature,
              expiresIn: 3600,
            })

            await tradingTool.triggerAuthorizationComplete(session)

            expect(receivedEvent).not.toBeNull()
            expect(receivedEvent!.sessionId).toBe(session.id)
            expect(receivedEvent!.walletAddress).toBe(walletAddress)
            expect(receivedEvent!.chainId).toBe(chainId)
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should handle async callbacks', async () => {
      await fc.assert(
        fc.asyncProperty(
          walletAddressArb,
          walletTypeArb,
          chainIdArb,
          signatureArb,
          async (walletAddress, walletType, chainId, signature) => {
            sessionManager.clearAll()
            tradingTool.clearCallbacks()

            let asyncCallbackCompleted = false

            tradingTool.onAuthorizationComplete(async () => {
              await new Promise(resolve => setTimeout(resolve, 10))
              asyncCallbackCompleted = true
            })

            const session = await sessionManager.createSession({
              linkId: 'test-link',
              walletAddress,
              walletType,
              chainId,
              signature,
              expiresIn: 3600,
            })

            await tradingTool.triggerAuthorizationComplete(session)

            expect(asyncCallbackCompleted).toBe(true)
          }
        ),
        { numRuns: 100 }
      )
    })
  })

  describe('Credential Validation', () => {
    it('should validate credentials through session manager', async () => {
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

            // Validate through trading tool interface
            const isValid = await tradingTool.validateCredential(credential)
            expect(isValid).toBe(true)
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should reject invalid credentials', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.uuid(),
          fc.hexaString({ minLength: 64, maxLength: 64 }),
          async (fakeSessionId, fakeToken) => {
            sessionManager.clearAll()

            const fakeCredential = {
              sessionId: fakeSessionId,
              token: fakeToken,
              expiresAt: new Date(Date.now() + 3600000),
            }

            const isValid = await tradingTool.validateCredential(fakeCredential)
            expect(isValid).toBe(false)
          }
        ),
        { numRuns: 100 }
      )
    })
  })

  describe('Authorization Revocation', () => {
    it('should revoke authorization successfully', async () => {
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

            // Session should be valid initially
            expect(await sessionManager.validateSession(session.id)).toBe(true)

            // Revoke authorization
            const revoked = await tradingTool.revokeAuthorization(session.id)
            expect(revoked).toBe(true)

            // Session should be invalid after revocation
            expect(await sessionManager.validateSession(session.id)).toBe(false)
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should return false for non-existent sessions', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.uuid(),
          async (fakeSessionId) => {
            sessionManager.clearAll()

            const revoked = await tradingTool.revokeAuthorization(fakeSessionId)
            expect(revoked).toBe(false)
          }
        ),
        { numRuns: 100 }
      )
    })
  })

  describe('Session Retrieval', () => {
    it('should retrieve session information', async () => {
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

            const retrieved = await tradingTool.getSession(session.id)

            expect(retrieved).not.toBeNull()
            expect(retrieved!.id).toBe(session.id)
            expect(retrieved!.walletAddress).toBe(walletAddress)
            expect(retrieved!.chainId).toBe(chainId)
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should return null for non-existent sessions', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.uuid(),
          async (fakeSessionId) => {
            sessionManager.clearAll()

            const retrieved = await tradingTool.getSession(fakeSessionId)
            expect(retrieved).toBeNull()
          }
        ),
        { numRuns: 100 }
      )
    })
  })
})
