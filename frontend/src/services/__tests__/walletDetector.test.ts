import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as fc from 'fast-check'
import { 
  detectWallets, 
  getWalletInfo, 
  getWalletDetectionResult,
  isWalletInstalled,
  WalletType 
} from '../walletDetector'

// Mock window object for testing
const mockWindow = () => {
  const originalWindow = global.window
  return {
    setup: (ethereum?: any, phantom?: any, okxwallet?: any) => {
      (global as any).window = {
        ethereum,
        phantom,
        okxwallet,
        navigator: {
          userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        },
      }
    },
    restore: () => {
      (global as any).window = originalWindow
    },
  }
}

describe('WalletDetector', () => {
  const windowMock = mockWindow()

  beforeEach(() => {
    windowMock.setup()
  })

  afterEach(() => {
    windowMock.restore()
  })

  describe('detectWallets', () => {
    it('should return an array of wallet info', () => {
      const wallets = detectWallets()
      expect(Array.isArray(wallets)).toBe(true)
      expect(wallets.length).toBeGreaterThan(0)
    })

    it('should include all required wallet types', () => {
      const wallets = detectWallets()
      const types = wallets.map(w => w.type)
      
      expect(types).toContain('metamask')
      expect(types).toContain('coinbase')
      expect(types).toContain('trust')
      expect(types).toContain('okx')
      expect(types).toContain('tokenpocket')
      expect(types).toContain('walletconnect')
    })
  })

  describe('getWalletInfo', () => {
    it('should return correct info for MetaMask', () => {
      windowMock.setup({ isMetaMask: true })
      const info = getWalletInfo('metamask')
      
      expect(info.type).toBe('metamask')
      expect(info.name).toBe('MetaMask')
      expect(info.installed).toBe(true)
      expect(info.downloadUrl).toContain('metamask')
    })

    it('should detect MetaMask as not installed when not present', () => {
      windowMock.setup({})
      const info = getWalletInfo('metamask')
      expect(info.installed).toBe(false)
    })
  })

  /**
   * Property 3: Wallet Detection Consistency
   * For any wallet type in the supported list, the detection function SHALL return
   * consistent results (installed or not installed) for the same browser environment.
   * 
   * **Feature: wallet-authorization, Property 3: Wallet Detection Consistency**
   * **Validates: Requirements 2.4**
   */
  describe('Property 3: Wallet Detection Consistency', () => {
    const walletTypes: WalletType[] = [
      'metamask',
      'coinbase',
      'trust',
      'okx',
      'tokenpocket',
      'phantom',
      'walletconnect',
      'ledger',
    ]

    it('should return consistent results for multiple calls with same environment', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom(...walletTypes),
          fc.boolean(),
          async (walletType, hasMetaMask) => {
            // Setup consistent environment
            windowMock.setup(hasMetaMask ? { isMetaMask: true } : {})

            // Call detection multiple times
            const results: boolean[] = []
            for (let i = 0; i < 10; i++) {
              results.push(isWalletInstalled(walletType))
            }

            // All results should be the same
            const firstResult = results[0]
            expect(results.every(r => r === firstResult)).toBe(true)
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should return consistent wallet info for multiple calls', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom(...walletTypes),
          async (walletType) => {
            windowMock.setup({ isMetaMask: true })

            // Call getWalletInfo multiple times
            const infos = []
            for (let i = 0; i < 5; i++) {
              infos.push(getWalletInfo(walletType))
            }

            // All results should have same properties
            const first = infos[0]
            for (const info of infos) {
              expect(info.type).toBe(first.type)
              expect(info.name).toBe(first.name)
              expect(info.installed).toBe(first.installed)
              expect(info.downloadUrl).toBe(first.downloadUrl)
            }
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should return all required fields for any wallet type', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom(...walletTypes),
          async (walletType) => {
            windowMock.setup()
            const info = getWalletInfo(walletType)

            // All required fields should be present
            expect(info.type).toBeDefined()
            expect(info.name).toBeDefined()
            expect(typeof info.installed).toBe('boolean')
            expect(info.downloadUrl).toBeDefined()
            expect(Array.isArray(info.supportedChains)).toBe(true)
          }
        ),
        { numRuns: 100 }
      )
    })
  })

  describe('getWalletDetectionResult', () => {
    it('should return complete detection result', () => {
      windowMock.setup({ isMetaMask: true })
      const result = getWalletDetectionResult()

      expect(result.available).toBeDefined()
      expect(Array.isArray(result.available)).toBe(true)
      expect(result.recommended).toBeDefined()
      expect(typeof result.isMobile).toBe('boolean')
      expect(typeof result.hasInjectedProvider).toBe('boolean')
    })

    it('should recommend installed wallets', () => {
      windowMock.setup({ isMetaMask: true })
      const result = getWalletDetectionResult()

      expect(result.recommended).toContain('metamask')
    })
  })
})
