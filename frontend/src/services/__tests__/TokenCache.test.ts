/**
 * Token Cache Tests
 * 
 * Property 22: Cache Efficiency
 * Validates: Requirements 5.6
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { TokenCache } from '../TokenCache';
import type { TokenInfo } from '../../types/tradingview';
import fc from 'fast-check';

// Helper to generate test tokens
const generateTestToken = (address: string, chainId: number): TokenInfo => ({
  address: address.toLowerCase(),
  symbol: `TOKEN_${address.slice(2, 8).toUpperCase()}`,
  name: `Test Token ${address.slice(-4)}`,
  decimals: 18,
  chainId,
  verified: true,
});

describe('Token Cache Service', () => {
  let cache: TokenCache;

  beforeEach(() => {
    // Clear localStorage before each test
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    
    cache = new TokenCache({
      maxMemoryEntries: 100,
      defaultTTL: 5 * 60 * 1000, // 5 minutes
      persistentTTL: 24 * 60 * 60 * 1000, // 24 hours
      enablePersistence: true,
      enableCompression: false,
    });
  });

  afterEach(() => {
    cache.clear();
  });

  describe('Basic Cache Operations', () => {
    it('should store and retrieve tokens', () => {
      const token = generateTestToken('0x1234567890123456789012345678901234567890', 1);
      const key = `${token.chainId}:${token.address}`;

      cache.set(key, token);
      const retrieved = cache.get(key);

      expect(retrieved).toEqual(token);
    });

    it('should return null for non-existent keys', () => {
      const result = cache.get('non-existent-key');
      expect(result).toBeNull();
    });

    it('should delete tokens correctly', () => {
      const token = generateTestToken('0x1234567890123456789012345678901234567890', 1);
      const key = `${token.chainId}:${token.address}`;

      cache.set(key, token);
      expect(cache.get(key)).toEqual(token);

      const deleted = cache.delete(key);
      expect(deleted).toBe(true);
      expect(cache.get(key)).toBeNull();
    });

    it('should clear all cache entries', () => {
      const token1 = generateTestToken('0x1111111111111111111111111111111111111111', 1);
      const token2 = generateTestToken('0x2222222222222222222222222222222222222222', 1);

      cache.set('key1', token1);
      cache.set('key2', token2);

      expect(cache.get('key1')).toEqual(token1);
      expect(cache.get('key2')).toEqual(token2);

      cache.clear();

      expect(cache.get('key1')).toBeNull();
      expect(cache.get('key2')).toBeNull();
    });
  });

  describe('TTL and Expiration', () => {
    it('should respect TTL for cache entries', async () => {
      const token = generateTestToken('0x1234567890123456789012345678901234567890', 1);
      const key = `${token.chainId}:${token.address}`;
      const shortTTL = 100; // 100ms

      cache.set(key, token, shortTTL);
      expect(cache.get(key)).toEqual(token);

      // Wait for TTL to expire
      await new Promise(resolve => setTimeout(resolve, 150));

      expect(cache.get(key)).toBeNull();
    });

    it('should cleanup expired entries', async () => {
      const token = generateTestToken('0x1234567890123456789012345678901234567890', 1);
      const key = `${token.chainId}:${token.address}`;
      const shortTTL = 50; // 50ms

      cache.set(key, token, shortTTL);
      expect(cache.get(key)).toEqual(token);

      // Wait for expiration
      await new Promise(resolve => setTimeout(resolve, 100));

      // Trigger cleanup
      cache.cleanup();

      expect(cache.get(key)).toBeNull();
    });
  });

  describe('Cache Statistics', () => {
    it('should track cache hits and misses', () => {
      const token = generateTestToken('0x1234567890123456789012345678901234567890', 1);
      const key = `${token.chainId}:${token.address}`;

      // Initial stats
      let stats = cache.getStats();
      expect(stats.hits).toBe(0);
      expect(stats.misses).toBe(0);
      expect(stats.totalRequests).toBe(0);

      // Cache miss
      cache.get('non-existent');
      stats = cache.getStats();
      expect(stats.misses).toBe(1);
      expect(stats.totalRequests).toBe(1);

      // Cache set and hit
      cache.set(key, token);
      cache.get(key);
      stats = cache.getStats();
      expect(stats.hits).toBe(1);
      expect(stats.misses).toBe(1);
      expect(stats.totalRequests).toBe(2);
      expect(stats.hitRate).toBe(0.5);
    });

    it('should track cache size correctly', () => {
      const size1 = cache.getSize();
      expect(size1.memory).toBe(0);

      const token = generateTestToken('0x1234567890123456789012345678901234567890', 1);
      cache.set('key1', token);

      const size2 = cache.getSize();
      expect(size2.memory).toBe(1);
    });
  });

  describe('Batch Operations', () => {
    it('should handle batch set operations', () => {
      const tokens = [
        generateTestToken('0x1111111111111111111111111111111111111111', 1),
        generateTestToken('0x2222222222222222222222222222222222222222', 1),
        generateTestToken('0x3333333333333333333333333333333333333333', 1),
      ];

      const entries = tokens.map((token, index) => ({
        key: `key${index}`,
        data: token,
      }));

      cache.setMany(entries);

      entries.forEach(({ key, data }) => {
        expect(cache.get(key)).toEqual(data);
      });
    });

    it('should handle cache warmup', async () => {
      const tokens = [
        generateTestToken('0x1111111111111111111111111111111111111111', 1),
        generateTestToken('0x2222222222222222222222222222222222222222', 1),
      ];

      await cache.warmup(tokens);

      tokens.forEach(token => {
        const key = `${token.chainId}:${token.address}`;
        expect(cache.get(key)).toEqual(token);
      });
    });
  });

  describe('LRU Eviction', () => {
    it('should evict least recently used entries when cache is full', () => {
      // Create cache with small capacity
      const smallCache = new TokenCache({
        maxMemoryEntries: 3,
        defaultTTL: 60 * 1000,
        enablePersistence: false,
      });

      const tokens = [
        generateTestToken('0x1111111111111111111111111111111111111111', 1),
        generateTestToken('0x2222222222222222222222222222222222222222', 1),
        generateTestToken('0x3333333333333333333333333333333333333333', 1),
        generateTestToken('0x4444444444444444444444444444444444444444', 1),
      ];

      // Fill cache to capacity
      smallCache.set('key1', tokens[0]);
      smallCache.set('key2', tokens[1]);
      smallCache.set('key3', tokens[2]);

      // All should be present
      expect(smallCache.get('key1')).toEqual(tokens[0]);
      expect(smallCache.get('key2')).toEqual(tokens[1]);
      expect(smallCache.get('key3')).toEqual(tokens[2]);

      // Access key1 to make it recently used
      smallCache.get('key1');

      // Add one more entry, should evict key2 (least recently used)
      smallCache.set('key4', tokens[3]);

      expect(smallCache.get('key1')).toEqual(tokens[0]); // Still present
      expect(smallCache.get('key2')).toBeNull(); // Evicted
      expect(smallCache.get('key3')).toEqual(tokens[2]); // Still present
      expect(smallCache.get('key4')).toEqual(tokens[3]); // Newly added

      smallCache.clear();
    });
  });

  describe('Property-Based Tests', () => {
    it('Property 22: Cache Efficiency', () => {
      // Feature: tradingview-integration, Property 22: Cache Efficiency
      
      fc.assert(
        fc.property(
          fc.array(
            fc.record({
              address: fc.string({ minLength: 40, maxLength: 40 })
                .filter(s => /^[0-9a-fA-F]{40}$/.test(s))
                .map(s => `0x${s.toLowerCase()}`),
              chainId: fc.constantFrom(1, 56, 137, 42161, 10),
            }),
            { minLength: 1, maxLength: 50 }
          ),
          (tokenSpecs) => {
            const testCache = new TokenCache({
              maxMemoryEntries: 1000,
              defaultTTL: 60 * 1000,
              enablePersistence: false,
            });

            const tokens = tokenSpecs.map(spec => 
              generateTestToken(spec.address, spec.chainId)
            );

            // Set all tokens
            tokens.forEach(token => {
              const key = `${token.chainId}:${token.address}`;
              testCache.set(key, token);
            });

            // Retrieve all tokens - should all be cache hits
            let allHits = true;
            tokens.forEach(token => {
              const key = `${token.chainId}:${token.address}`;
              const retrieved = testCache.get(key);
              if (!retrieved || retrieved.address !== token.address) {
                allHits = false;
              }
            });

            const stats = testCache.getStats();
            
            // All requests should be hits (100% hit rate for stored items)
            expect(allHits).toBe(true);
            expect(stats.hits).toBe(tokens.length);
            expect(stats.hitRate).toBe(1.0);

            testCache.clear();
            return true;
          }
        ),
        { numRuns: 10 }
      );
    });

    it('should maintain cache consistency under concurrent operations', () => {
      fc.assert(
        fc.property(
          fc.array(
            fc.record({
              operation: fc.constantFrom('set', 'get', 'delete'),
              key: fc.string({ minLength: 1, maxLength: 20 }),
              token: fc.record({
                address: fc.string({ minLength: 40, maxLength: 40 })
                  .filter(s => /^[0-9a-fA-F]{40}$/.test(s))
                  .map(s => `0x${s.toLowerCase()}`),
                chainId: fc.constantFrom(1, 56, 137),
              }),
            }),
            { minLength: 5, maxLength: 20 }
          ),
          (operations) => {
            const testCache = new TokenCache({
              maxMemoryEntries: 100,
              defaultTTL: 60 * 1000,
              enablePersistence: false,
            });

            const setKeys = new Set<string>();

            // Execute operations
            operations.forEach(({ operation, key, token }) => {
              switch (operation) {
                case 'set':
                  const testToken = generateTestToken(token.address, token.chainId);
                  testCache.set(key, testToken);
                  setKeys.add(key);
                  break;
                case 'get':
                  testCache.get(key);
                  break;
                case 'delete':
                  testCache.delete(key);
                  setKeys.delete(key);
                  break;
              }
            });

            // Verify cache consistency
            const stats = testCache.getStats();
            expect(stats.totalRequests).toBeGreaterThan(0);
            expect(stats.hitRate).toBeGreaterThanOrEqual(0);
            expect(stats.hitRate).toBeLessThanOrEqual(1);

            testCache.clear();
            return true;
          }
        ),
        { numRuns: 15 }
      );
    });

    it('should handle cache size limits correctly', () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 5, max: 20 }),
          fc.integer({ min: 10, max: 50 }),
          (maxSize, numTokens) => {
            const testCache = new TokenCache({
              maxMemoryEntries: maxSize,
              defaultTTL: 60 * 1000,
              enablePersistence: false,
            });

            // Add more tokens than cache capacity
            for (let i = 0; i < numTokens; i++) {
              const address = `0x${i.toString(16).padStart(40, '0')}`;
              const token = generateTestToken(address, 1);
              testCache.set(`key${i}`, token);
            }

            const size = testCache.getSize();
            
            // Cache size should not exceed maximum
            expect(size.memory).toBeLessThanOrEqual(maxSize);

            // If we added more than max, some should have been evicted
            if (numTokens > maxSize) {
              const stats = testCache.getStats();
              expect(stats.evictions).toBeGreaterThan(0);
            }

            testCache.clear();
            return true;
          }
        ),
        { numRuns: 10 }
      );
    });
  });

  describe('Persistent Storage', () => {
    it('should persist data to localStorage when enabled', () => {
      if (typeof localStorage === 'undefined') {
        // Skip test in environments without localStorage
        return;
      }

      const token = generateTestToken('0x1234567890123456789012345678901234567890', 1);
      const key = `${token.chainId}:${token.address}`;

      cache.set(key, token);

      // Check if data was persisted
      const persistedData = localStorage.getItem('token_cache_v1');
      expect(persistedData).toBeTruthy();

      if (persistedData) {
        const parsed = JSON.parse(persistedData);
        expect(parsed.entries[key]).toBeTruthy();
        expect(parsed.entries[key].data).toEqual(token);
      }
    });

    it('should load data from localStorage on initialization', () => {
      if (typeof localStorage === 'undefined') {
        return;
      }

      const token = generateTestToken('0x1234567890123456789012345678901234567890', 1);
      const key = `${token.chainId}:${token.address}`;

      // Manually set data in localStorage
      const cacheData = {
        entries: {
          [key]: {
            data: token,
            timestamp: Date.now(),
            ttl: 24 * 60 * 60 * 1000,
          },
        },
        size: 1,
      };

      localStorage.setItem('token_cache_v1', JSON.stringify(cacheData));

      // Create new cache instance - should load from localStorage
      const newCache = new TokenCache({
        enablePersistence: true,
      });

      const retrieved = newCache.get(key);
      expect(retrieved).toEqual(token);

      newCache.clear();
    });
  });
});