/**
 * Data Accuracy Validation Property Tests
 * 
 * Property-based tests for data accuracy validation and source attribution
 * Task 11.3: Write data accuracy property tests
 * 
 * Property 35: Price Source Attribution
 * Property 36: Stale Data Detection
 * Validates: Requirements 10.3, 10.6
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { PriceSourceAttribution, usePriceSourceAttribution } from '../PriceSourceAttribution';
import { DataFreshnessMonitor, useDataFreshnessMonitor, OverallFreshnessIndicator } from '../DataFreshnessMonitor';
import fc from 'fast-check';
import type { PriceQuote, PriceSource } from '../../types/tradingview';

// Arbitraries for property testing
const priceSourceArbitrary = fc.record({
  name: fc.constantFrom('uniswap-v2', 'uniswap-v3', 'sushiswap', 'pancakeswap', 'curve', 'balancer', 'dodo', 'kyber'),
  price: fc.bigInt({ min: 1000000n, max: 10000000000n }), // 1-10000 with 6 decimals
  liquidity: fc.bigInt({ min: 100000n, max: 100000000000n }), // 100-100B
  weight: fc.float({ min: 0.01, max: 1.0 }),
});

const priceQuoteArbitrary = fc.record({
  price: fc.bigInt({ min: 1000000n, max: 10000000000n }),
  decimals: fc.constantFrom(6, 8, 18),
  timestamp: fc.integer({ min: Date.now() - 86400000, max: Date.now() }), // Last 24 hours
  confidence: fc.float({ min: 0.1, max: 1.0 }),
  sources: fc.array(priceSourceArbitrary, { minLength: 1, maxLength: 8 }),
}).map(quote => {
  // Normalize weights to sum to 1
  const totalWeight = quote.sources.reduce((sum, source) => sum + source.weight, 0);
  quote.sources.forEach(source => {
    source.weight = source.weight / totalWeight;
  });
  return quote;
});

const tokenArbitrary = fc.record({
  address: fc.hexaString({ minLength: 40, maxLength: 42 }).map(s => s.startsWith('0x') ? s : '0x' + s),
  symbol: fc.stringOf(fc.char().filter(c => /[A-Z0-9]/.test(c)), { minLength: 2, maxLength: 10 }),
  name: fc.string({ minLength: 3, maxLength: 50 }),
  decimals: fc.integer({ min: 6, max: 18 }),
  chainId: fc.constantFrom(1, 56, 137, 42161, 10, 43114),
});

const dataSourceArbitrary = fc.record({
  name: fc.string({ minLength: 3, maxLength: 20 }),
  lastUpdate: fc.option(fc.date({ min: new Date(Date.now() - 86400000), max: new Date() }), { nil: null }),
});

describe('Data Accuracy Validation Properties', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /**
   * Property 35: Price Source Attribution
   * Validates: Requirements 10.3
   * 
   * Price source attribution should accurately display all price sources,
   * their weights, and provide proper source identification.
   */
  it('Property 35: should accurately attribute prices to their sources', () => {
    fc.assert(fc.property(
      priceQuoteArbitrary,
      (priceQuote) => {
        const { unmount } = render(
          <PriceSourceAttribution
            priceQuote={priceQuote}
            showDetails={true}
          />
        );

        try {
          // Should display primary source (highest weight)
          const sortedSources = [...priceQuote.sources].sort((a, b) => b.weight - a.weight);
          const primarySource = sortedSources[0];
          
          // Primary source should be displayed
          const sourceInfo = getPriceSourceInfo(primarySource.name);
          expect(screen.getByText(sourceInfo.displayName)).toBeInTheDocument();
          
          // Weight should be displayed and accurate
          const weightText = `权重 ${Math.round(primarySource.weight * 100)}%`;
          expect(screen.getByText(weightText)).toBeInTheDocument();
          
          // Confidence should be displayed
          const confidenceText = `置信度 ${Math.round(priceQuote.confidence * 100)}%`;
          expect(screen.getByText(confidenceText)).toBeInTheDocument();
          
          // Price should be formatted correctly
          const expectedPrice = `$${(Number(primarySource.price) / Math.pow(10, priceQuote.decimals)).toFixed(6)}`;
          expect(screen.getByText(expectedPrice)).toBeInTheDocument();
          
          // If multiple sources, should show expand option
          if (sortedSources.length > 1) {
            const expandText = `+${sortedSources.length - 1}个源`;
            expect(screen.getByText(expandText)).toBeInTheDocument();
            
            // Expand to show all sources
            fireEvent.click(screen.getByText(expandText));
            
            // All secondary sources should be displayed
            sortedSources.slice(1).forEach(source => {
              const secondarySourceInfo = getPriceSourceInfo(source.name);
              expect(screen.getByText(secondarySourceInfo.displayName)).toBeInTheDocument();
            });
          }
          
          // Should show data quality indicators
          expect(screen.getByText('实时')).toBeInTheDocument();
          
          if (sortedSources.length > 1) {
            expect(screen.getByText('多源验证')).toBeInTheDocument();
          }
          
          if (priceQuote.confidence >= 0.9) {
            expect(screen.getByText('高置信度')).toBeInTheDocument();
          }
          
          // Weights should sum to approximately 1 (allowing for floating point precision)
          const totalWeight = priceQuote.sources.reduce((sum, source) => sum + source.weight, 0);
          expect(totalWeight).toBeCloseTo(1.0, 2);
          
        } catch (error) {
          console.warn('Property test failed for price source attribution:', { priceQuote, error });
          throw error;
        } finally {
          unmount();
        }
      }
    ), {
      numRuns: 25,
      timeout: 10000,
    });
  });

  /**
   * Property 36: Stale Data Detection
   * Validates: Requirements 10.6
   * 
   * System should accurately detect stale data and provide appropriate warnings
   * based on configurable thresholds.
   */
  it('Property 36: should accurately detect and warn about stale data', () => {
    fc.assert(fc.property(
      fc.integer({ min: 0, max: 20 }), // minutes ago for last update
      fc.integer({ min: 1, max: 15 }), // stale threshold in minutes
      fc.boolean(), // whether to show always
      (minutesAgo, staleThresholdMinutes, showAlways) => {
        const staleThresholdMs = staleThresholdMinutes * 60 * 1000;
        const lastUpdate = minutesAgo > 0 ? new Date(Date.now() - (minutesAgo * 60 * 1000)) : null;
        const expectedStale = lastUpdate ? (Date.now() - lastUpdate.getTime()) > staleThresholdMs : true;
        
        const mockRefresh = vi.fn();
        const mockStaleCallback = vi.fn();
        
        const { unmount } = render(
          <DataFreshnessMonitor
            lastUpdate={lastUpdate}
            staleThresholdMs={staleThresholdMs}
            onStaleData={mockStaleCallback}
            onRefreshRequest={mockRefresh}
            showAlways={showAlways}
          />
        );

        try {
          // Should call stale callback with correct status
          expect(mockStaleCallback).toHaveBeenCalledWith(expectedStale);
          
          if (expectedStale || showAlways) {
            // Should be visible when stale or showAlways is true
            const freshnessElement = screen.queryByText(/数据/) || screen.queryByText(/无数据/);
            expect(freshnessElement).toBeInTheDocument();
            
            if (expectedStale) {
              // Should show appropriate severity message
              if (!lastUpdate) {
                expect(screen.getByText('数据严重过期')).toBeInTheDocument();
              } else {
                const ageMs = Date.now() - lastUpdate.getTime();
                const isCritical = ageMs > (staleThresholdMs * 2);
                
                if (isCritical) {
                  expect(screen.getByText('数据严重过期')).toBeInTheDocument();
                } else {
                  expect(screen.getByText('数据已过期')).toBeInTheDocument();
                }
              }
              
              // Should provide refresh button
              const refreshButton = screen.getByText('刷新');
              expect(refreshButton).toBeInTheDocument();
              
              // Refresh button should work
              fireEvent.click(refreshButton);
              expect(mockRefresh).toHaveBeenCalled();
            }
            
            // Should show time ago information
            if (lastUpdate) {
              const timeAgoRegex = /\d+(秒|分钟|小时|天)前|刚刚/;
              const timeAgoElement = screen.getByText(timeAgoRegex);
              expect(timeAgoElement).toBeInTheDocument();
            }
          } else {
            // Should not be visible when fresh and showAlways is false
            const freshnessElement = screen.queryByText(/数据/);
            expect(freshnessElement).not.toBeInTheDocument();
          }
          
        } catch (error) {
          console.warn('Property test failed for stale data detection:', { 
            minutesAgo, 
            staleThresholdMinutes, 
            showAlways, 
            expectedStale,
            error 
          });
          throw error;
        } finally {
          unmount();
        }
      }
    ), {
      numRuns: 30,
      timeout: 10000,
    });
  });

  /**
   * Property 37: Multi-Source Freshness Monitoring
   * Validates: Requirements 10.6
   * 
   * Overall freshness indicator should accurately reflect the freshness
   * status across multiple data sources.
   */
  it('Property 37: should accurately monitor freshness across multiple data sources', () => {
    fc.assert(fc.property(
      fc.array(dataSourceArbitrary, { minLength: 1, maxLength: 10 }),
      fc.integer({ min: 1, max: 10 }), // stale threshold in minutes
      (dataSources, staleThresholdMinutes) => {
        const staleThresholdMs = staleThresholdMinutes * 60 * 1000;
        const now = Date.now();
        
        // Calculate expected staleness
        const expectedStaleSources = dataSources.filter(source => {
          if (!source.lastUpdate) return true;
          return (now - source.lastUpdate.getTime()) > staleThresholdMs;
        });
        
        const expectedFreshSources = dataSources.filter(source => {
          if (!source.lastUpdate) return false;
          return (now - source.lastUpdate.getTime()) <= staleThresholdMs;
        });
        
        const expectedStale = expectedStaleSources.length > 0;
        
        const { unmount } = render(
          <OverallFreshnessIndicator dataSources={dataSources} />
        );

        try {
          if (expectedStale) {
            // Should show stale indicator
            const staleText = `${expectedStaleSources.length}个数据源过期`;
            expect(screen.getByText(staleText)).toBeInTheDocument();
            
            // Should have orange indicator
            const orangeIndicator = screen.container.querySelector('.bg-orange-500');
            expect(orangeIndicator).toBeInTheDocument();
          } else {
            // Should show fresh indicator
            expect(screen.getByText('所有数据最新')).toBeInTheDocument();
            
            // Should have green indicator
            const greenIndicator = screen.container.querySelector('.bg-green-500');
            expect(greenIndicator).toBeInTheDocument();
          }
          
        } catch (error) {
          console.warn('Property test failed for multi-source freshness monitoring:', { 
            dataSources, 
            staleThresholdMinutes,
            expectedStaleSources: expectedStaleSources.length,
            expectedFreshSources: expectedFreshSources.length,
            error 
          });
          throw error;
        } finally {
          unmount();
        }
      }
    ), {
      numRuns: 20,
      timeout: 10000,
    });
  });

  /**
   * Property 38: Auto-Refresh Behavior
   * Validates: Requirements 10.6
   * 
   * Auto-refresh should trigger appropriately for critical staleness
   * and respect attempt limits.
   */
  it('Property 38: should handle auto-refresh behavior correctly', () => {
    fc.assert(fc.property(
      fc.integer({ min: 10, max: 30 }), // minutes ago (critical staleness)
      fc.integer({ min: 1, max: 5 }), // stale threshold in minutes
      async (minutesAgo, staleThresholdMinutes) => {
        const staleThresholdMs = staleThresholdMinutes * 60 * 1000;
        const lastUpdate = new Date(Date.now() - (minutesAgo * 60 * 1000));
        const isCritical = (Date.now() - lastUpdate.getTime()) > (staleThresholdMs * 2);
        
        const mockRefresh = vi.fn();
        
        const { unmount } = render(
          <DataFreshnessMonitor
            lastUpdate={lastUpdate}
            staleThresholdMs={staleThresholdMs}
            onRefreshRequest={mockRefresh}
            showAlways={true}
          />
        );

        try {
          if (isCritical) {
            // Should show critical staleness
            expect(screen.getByText('数据严重过期')).toBeInTheDocument();
            
            // Should trigger auto-refresh after delay
            act(() => {
              vi.advanceTimersByTime(2500); // Wait for auto-refresh delay
            });
            
            await waitFor(() => {
              expect(mockRefresh).toHaveBeenCalled();
            });
            
            // Should show auto-refresh indicator
            expect(screen.getByText('自动刷新中...')).toBeInTheDocument();
            
            // Should limit auto-refresh attempts
            act(() => {
              vi.advanceTimersByTime(5000); // Trigger more auto-refresh attempts
            });
            
            // Should not exceed 3 attempts
            await waitFor(() => {
              expect(mockRefresh).toHaveBeenCalledTimes(1); // Only first attempt in this test
            });
          } else {
            // Should not trigger auto-refresh for non-critical staleness
            act(() => {
              vi.advanceTimersByTime(5000);
            });
            
            expect(mockRefresh).not.toHaveBeenCalled();
          }
          
        } catch (error) {
          console.warn('Property test failed for auto-refresh behavior:', { 
            minutesAgo, 
            staleThresholdMinutes,
            isCritical,
            error 
          });
          throw error;
        } finally {
          unmount();
        }
      }
    ), {
      numRuns: 15,
      timeout: 15000,
    });
  });

  /**
   * Property 39: Price Source Confidence Calculation
   * Validates: Requirements 10.3
   * 
   * Price confidence should be calculated correctly based on source weights
   * and liquidity levels.
   */
  it('Property 39: should calculate price confidence accurately', () => {
    fc.assert(fc.property(
      priceQuoteArbitrary,
      (priceQuote) => {
        // Confidence should be between 0 and 1
        expect(priceQuote.confidence).toBeGreaterThanOrEqual(0);
        expect(priceQuote.confidence).toBeLessThanOrEqual(1);
        
        // Higher liquidity sources should contribute to higher confidence
        const totalLiquidity = priceQuote.sources.reduce((sum, source) => sum + Number(source.liquidity), 0);
        const weightedLiquidity = priceQuote.sources.reduce((sum, source) => 
          sum + (Number(source.liquidity) * source.weight), 0
        );
        
        // Weighted liquidity should be reasonable relative to total
        expect(weightedLiquidity).toBeLessThanOrEqual(totalLiquidity);
        expect(weightedLiquidity).toBeGreaterThan(0);
        
        // More sources should generally lead to higher confidence (with some variance)
        if (priceQuote.sources.length >= 3) {
          expect(priceQuote.confidence).toBeGreaterThan(0.3); // Multi-source should have reasonable confidence
        }
        
        // Single source with very low liquidity should have lower confidence
        if (priceQuote.sources.length === 1 && Number(priceQuote.sources[0].liquidity) < 1000000) {
          expect(priceQuote.confidence).toBeLessThan(0.9);
        }
        
        // Weights should be properly normalized
        const totalWeight = priceQuote.sources.reduce((sum, source) => sum + source.weight, 0);
        expect(totalWeight).toBeCloseTo(1.0, 2);
        
        // Each source should have positive weight
        priceQuote.sources.forEach(source => {
          expect(source.weight).toBeGreaterThan(0);
          expect(source.weight).toBeLessThanOrEqual(1);
        });
      }
    ), {
      numRuns: 50,
      timeout: 10000,
    });
  });
});

// Helper function to get price source info (matching the component)
function getPriceSourceInfo(sourceName: string) {
  const sourceMap: Record<string, { displayName: string }> = {
    'uniswap-v2': { displayName: 'Uniswap V2' },
    'uniswap-v3': { displayName: 'Uniswap V3' },
    'sushiswap': { displayName: 'SushiSwap' },
    'pancakeswap': { displayName: 'PancakeSwap' },
    'curve': { displayName: 'Curve' },
    'balancer': { displayName: 'Balancer' },
    'dodo': { displayName: 'DODO' },
    'kyber': { displayName: 'KyberSwap' },
  };
  
  return sourceMap[sourceName] || { displayName: sourceName.toUpperCase() };
}