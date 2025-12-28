import { describe, it, expect, beforeEach } from 'vitest'
import * as fc from 'fast-check'
import { AuthLinkGenerator } from '../AuthLinkGenerator.js'

describe('AuthLinkGenerator', () => {
  let generator: AuthLinkGenerator

  beforeEach(() => {
    generator = new AuthLinkGenerator()
    generator.clearAll()
  })

  describe('generate', () => {
    it('should generate a link with all required fields', async () => {
      const link = await generator.generate({
        baseUrl: 'https://example.com',
        expiresIn: 3600,
        callbackUrl: 'https://callback.com',
      })

      expect(link.id).toBeDefined()
      expect(link.url).toContain(link.id)
      expect(link.createdAt).toBeInstanceOf(Date)
      expect(link.expiresAt).toBeInstanceOf(Date)
    })
  })

  /**
   * Property 1: Authorization Link Uniqueness
   * For any set of generated authorization links, each link SHALL have a unique identifier,
   * and no two links SHALL share the same ID.
   * 
   * **Feature: wallet-authorization, Property 1: Authorization Link Uniqueness**
   * **Validates: Requirements 1.1**
   */
  describe('Property 1: Authorization Link Uniqueness', () => {
    it('should generate unique IDs for all links', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 2, max: 100 }),
          async (count) => {
            generator.clearAll()
            const ids = new Set<string>()

            for (let i = 0; i < count; i++) {
              const link = await generator.generate({
                baseUrl: 'https://example.com',
                expiresIn: 3600,
                callbackUrl: 'https://callback.com',
              })
              ids.add(link.id)
            }

            // All IDs should be unique
            expect(ids.size).toBe(count)
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should never generate duplicate IDs across multiple batches', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.array(fc.integer({ min: 1, max: 20 }), { minLength: 2, maxLength: 5 }),
          async (batchSizes) => {
            generator.clearAll()
            const allIds = new Set<string>()
            let totalCount = 0

            for (const batchSize of batchSizes) {
              for (let i = 0; i < batchSize; i++) {
                const link = await generator.generate({
                  baseUrl: 'https://example.com',
                  expiresIn: 3600,
                  callbackUrl: 'https://callback.com',
                })
                allIds.add(link.id)
                totalCount++
              }
            }

            // All IDs across all batches should be unique
            expect(allIds.size).toBe(totalCount)
          }
        ),
        { numRuns: 100 }
      )
    })
  })

  /**
   * Property 2: Authorization Link Expiration Validity
   * For any generated authorization link, the expiration timestamp SHALL be greater than
   * the creation timestamp, and the difference SHALL equal the configured expiration duration.
   * 
   * **Feature: wallet-authorization, Property 2: Authorization Link Expiration Validity**
   * **Validates: Requirements 1.1**
   */
  describe('Property 2: Authorization Link Expiration Validity', () => {
    it('should have expiration time greater than creation time', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 86400 * 30 }), // 1 second to 30 days
          async (expiresIn) => {
            generator.clearAll()
            const link = await generator.generate({
              baseUrl: 'https://example.com',
              expiresIn,
              callbackUrl: 'https://callback.com',
            })

            // Expiration should be after creation
            expect(link.expiresAt.getTime()).toBeGreaterThan(link.createdAt.getTime())
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should have correct expiration duration', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 86400 * 30 }), // 1 second to 30 days
          async (expiresIn) => {
            generator.clearAll()
            const link = await generator.generate({
              baseUrl: 'https://example.com',
              expiresIn,
              callbackUrl: 'https://callback.com',
            })

            const actualDuration = link.expiresAt.getTime() - link.createdAt.getTime()
            const expectedDuration = expiresIn * 1000 // convert to milliseconds

            // Duration should match exactly
            expect(actualDuration).toBe(expectedDuration)
          }
        ),
        { numRuns: 100 }
      )
    })

    it('should validate correctly based on expiration', async () => {
      await fc.assert(
        fc.asyncProperty(
          fc.integer({ min: 1, max: 3600 }),
          async (expiresIn) => {
            generator.clearAll()
            const link = await generator.generate({
              baseUrl: 'https://example.com',
              expiresIn,
              callbackUrl: 'https://callback.com',
            })

            // Should be valid immediately after creation
            const isValid = await generator.validate(link.id)
            expect(isValid).toBe(true)
          }
        ),
        { numRuns: 100 }
      )
    })
  })
})
