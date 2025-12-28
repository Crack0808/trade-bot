/**
 * Token Search Component
 * 
 * Allows users to search for tokens and select them for trading
 */

import { useState, useEffect, useRef } from 'react';
import { useChainId } from 'wagmi';

export interface Token {
  address: string;
  symbol: string;
  name: string;
  decimals: number;
  chainId: number;
  priceUsd?: string;
  logoUrl?: string;
  dexId?: string;
  pairAddress?: string;
  quoteToken?: { address: string; symbol: string; name: string };
  liquidity?: { usd?: number };
  volume24h?: number;
  priceChange24h?: number;
}

interface TokenSearchProps {
  onTokenSelect: (token: Token) => void;
  placeholder?: string;
  className?: string;
}

// Chain ID to display name mapping
const getChainName = (chainId: number): string => {
  const chainNames: Record<number, string> = {
    1: 'ETH',
    56: 'BSC',
    137: 'MATIC',
    8453: 'BASE',
    42161: 'ARB',
    10: 'OP',
    59144: 'LINEA',
    534352: 'SCROLL',
    1101: 'ZKEVM',
    324: 'ZKSYNC',
    81457: 'BLAST',
    169: 'MANTA',
    43114: 'AVAX',
    250: 'FTM',
    25: 'CRO',
    100: 'GNOSIS',
    42220: 'CELO',
    1284: 'GLMR',
    1285: 'MOVR',
    8217: 'KLAY',
    1313161554: 'AURORA',
    1088: 'METIS',
    288: 'BOBA',
    122: 'FUSE',
    9001: 'EVMOS',
    2222: 'KAVA',
    5000: 'MANTLE',
  };
  return chainNames[chainId] || `Chain ${chainId}`;
};

// DEX ID to display name mapping
const getDexName = (dexId?: string): string => {
  if (!dexId) return '';
  const dexNames: Record<string, string> = {
    'uniswap': 'Uniswap',
    'uniswapv2': 'Uniswap V2',
    'uniswapv3': 'Uniswap V3',
    'pancakeswap': 'PancakeSwap',
    'sushiswap': 'SushiSwap',
    'quickswap': 'QuickSwap',
    'aerodrome': 'Aerodrome',
    'baseswap': 'BaseSwap',
    'camelot': 'Camelot',
    'trader-joe': 'Trader Joe',
    'velodrome': 'Velodrome',
  };
  return dexNames[dexId.toLowerCase()] || dexId;
};

// Format number with K/M/B suffix
const formatNumber = (num?: number): string => {
  if (!num) return '';
  if (num >= 1e9) return `$${(num / 1e9).toFixed(2)}B`;
  if (num >= 1e6) return `$${(num / 1e6).toFixed(2)}M`;
  if (num >= 1e3) return `$${(num / 1e3).toFixed(2)}K`;
  return `$${num.toFixed(2)}`;
};

export function TokenSearch({ onTokenSelect, placeholder = "搜索代币...", className = "" }: TokenSearchProps) {
  const [query, setQuery] = useState('');
  const [tokens, setTokens] = useState<Token[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const chainId = useChainId();
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Search for tokens
  const searchTokens = async (searchQuery: string) => {
    if (searchQuery.trim().length < 2) {
      setTokens([]);
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch(
        `http://localhost:3001/api/trading-bot/market/search-tokens?query=${encodeURIComponent(searchQuery)}&chainId=${chainId}&limit=10`
      );
      
      if (response.ok) {
        const data = await response.json();
        setTokens(data.tokens || []);
      } else {
        console.error('Failed to search tokens:', response.statusText);
        setTokens([]);
      }
    } catch (error) {
      console.error('Error searching tokens:', error);
      setTokens([]);
    } finally {
      setIsLoading(false);
    }
  };

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      searchTokens(query);
    }, 300);

    return () => clearTimeout(timer);
  }, [query, chainId]);

  // Handle input change
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQuery(value);
    setIsOpen(true);
    setSelectedIndex(-1);
  };

  // Handle token selection
  const handleTokenSelect = (token: Token) => {
    setQuery(`${token.symbol} - ${token.name}`);
    setIsOpen(false);
    setSelectedIndex(-1);
    onTokenSelect(token);
  };

  // Handle keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen || tokens.length === 0) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setSelectedIndex(prev => (prev < tokens.length - 1 ? prev + 1 : 0));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setSelectedIndex(prev => (prev > 0 ? prev - 1 : tokens.length - 1));
        break;
      case 'Enter':
        e.preventDefault();
        if (selectedIndex >= 0 && selectedIndex < tokens.length) {
          handleTokenSelect(tokens[selectedIndex]);
        }
        break;
      case 'Escape':
        setIsOpen(false);
        setSelectedIndex(-1);
        break;
    }
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setSelectedIndex(-1);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={searchRef} className={`relative ${className}`}>
      {/* Search Input */}
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          onFocus={() => setIsOpen(true)}
          placeholder={placeholder}
          className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
        />
        
        {/* Search Icon */}
        <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
          {isLoading ? (
            <div className="w-5 h-5 border-2 border-gray-400 border-t-blue-500 rounded-full animate-spin" />
          ) : (
            <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
          )}
        </div>
      </div>

      {/* Dropdown Results */}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1 bg-gray-800 border border-gray-700 rounded-lg shadow-xl z-50 max-h-80 overflow-y-auto">
          {tokens.length === 0 && query.trim().length >= 2 && !isLoading && (
            <div className="px-4 py-3 text-gray-400 text-center">
              未找到匹配的代币
            </div>
          )}
          
          {tokens.map((token, index) => (
            <button
              key={`${token.address}-${token.chainId}-${token.pairAddress || index}`}
              onClick={() => handleTokenSelect(token)}
              className={`w-full px-4 py-3 flex items-center gap-3 hover:bg-gray-700 transition-colors text-left ${
                index === selectedIndex ? 'bg-gray-700' : ''
              }`}
            >
              {/* Token Logo */}
              {token.logoUrl ? (
                <img 
                  src={token.logoUrl} 
                  alt={token.symbol}
                  className="w-8 h-8 rounded-full"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none';
                    (e.target as HTMLImageElement).nextElementSibling?.classList.remove('hidden');
                  }}
                />
              ) : null}
              <div className={`w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center ${token.logoUrl ? 'hidden' : ''}`}>
                <span className="text-xs font-bold text-white">
                  {token.symbol.slice(0, 2)}
                </span>
              </div>

              {/* Token Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {/* DEX Badge */}
                  {token.dexId && (
                    <span className="text-xs text-blue-400 bg-blue-900/50 px-1.5 py-0.5 rounded">
                      {getDexName(token.dexId)}
                    </span>
                  )}
                  <span className="font-semibold text-white">{token.symbol}</span>
                  {token.quoteToken && (
                    <span className="text-gray-400">/ {token.quoteToken.symbol}</span>
                  )}
                  <span className="text-xs text-gray-400 bg-gray-700 px-1.5 py-0.5 rounded">
                    {getChainName(token.chainId)}
                  </span>
                </div>
                <div className="text-sm text-gray-400 truncate">{token.name}</div>
                {/* Liquidity and Volume */}
                {(token.liquidity?.usd || token.volume24h) && (
                  <div className="flex items-center gap-3 text-xs text-gray-500 mt-0.5">
                    {token.liquidity?.usd && (
                      <span>流动性: {formatNumber(token.liquidity.usd)}</span>
                    )}
                    {token.volume24h && (
                      <span>24h量: {formatNumber(token.volume24h)}</span>
                    )}
                  </div>
                )}
              </div>

              {/* Price and Change */}
              <div className="text-right">
                {token.priceUsd && (
                  <div className="text-sm text-white">
                    ${parseFloat(token.priceUsd) < 0.0001 
                      ? parseFloat(token.priceUsd).toExponential(2)
                      : parseFloat(token.priceUsd).toFixed(4)}
                  </div>
                )}
                {token.priceChange24h !== undefined && (
                  <div className={`text-xs ${token.priceChange24h >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {token.priceChange24h >= 0 ? '+' : ''}{token.priceChange24h.toFixed(2)}%
                  </div>
                )}
              </div>

              {/* Select Arrow */}
              <svg className="w-4 h-4 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}