import { getDefaultConfig } from '@rainbow-me/rainbowkit'
import { 
  mainnet, 
  bsc, 
  polygon, 
  arbitrum, 
  optimism, 
  avalanche,
  base,
  fantom,
  cronos,
  gnosis,
  celo,
  moonbeam,
  moonriver,
  klaytn,
  aurora,
  metis,
  boba,
  fuse,
  evmos,
  kava,
  mantle,
  linea,
  scroll,
  polygonZkEvm,
  zkSync,
  manta,
  blast
} from 'wagmi/chains'

// WalletConnect Project ID - 需要在 https://cloud.walletconnect.com 注册获取
const WALLETCONNECT_PROJECT_ID = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || 'demo-project-id'

// 支持的链配置 - 包含主流 EVM 兼容链
export const supportedChains = [
  // 主要网络
  mainnet,           // Ethereum 主网
  bsc,              // BNB Chain (币安智能链)
  polygon,          // Polygon (马蹄链)
  base,             // Base (Coinbase L2)
  
  // Layer 2 网络
  arbitrum,         // Arbitrum One
  optimism,         // Optimism
  linea,            // Linea (ConsenSys)
  scroll,           // Scroll
  polygonZkEvm,     // Polygon zkEVM
  zkSync,           // zkSync Era
  blast,            // Blast
  manta,            // Manta Pacific
  
  // 其他主流链
  avalanche,        // Avalanche C-Chain
  fantom,           // Fantom Opera
  cronos,           // Cronos Chain
  gnosis,           // Gnosis Chain (xDAI)
  celo,             // Celo
  moonbeam,         // Moonbeam (Polkadot)
  moonriver,        // Moonriver (Kusama)
  klaytn,           // Klaytn
  aurora,           // Aurora (NEAR)
  metis,            // Metis Andromeda
  boba,             // Boba Network
  fuse,             // Fuse Network
  evmos,            // Evmos
  kava,             // Kava EVM
  mantle,           // Mantle Network
] as const

// 链ID到链类型的映射
export const chainIdToType: Record<number, string> = {
  // 主要网络
  1: 'ethereum',
  56: 'bsc',
  137: 'polygon',
  8453: 'base',
  
  // Layer 2
  42161: 'arbitrum',
  10: 'optimism',
  59144: 'linea',
  534352: 'scroll',
  1101: 'polygon-zkevm',
  324: 'zksync',
  81457: 'blast',
  169: 'manta',
  
  // 其他主流链
  43114: 'avalanche',
  250: 'fantom',
  25: 'cronos',
  100: 'gnosis',
  42220: 'celo',
  1284: 'moonbeam',
  1285: 'moonriver',
  8217: 'klaytn',
  1313161554: 'aurora',
  1088: 'metis',
  288: 'boba',
  122: 'fuse',
  9001: 'evmos',
  2222: 'kava',
  5000: 'mantle',
}

// wagmi 配置 - 使用最简单的配置
export const wagmiConfig = getDefaultConfig({
  appName: 'Wallet Authorization',
  projectId: WALLETCONNECT_PROJECT_ID,
  chains: supportedChains,
  ssr: false,
  // 添加这些选项来避免钱包连接问题
  enableWalletConnect: true,
  enableInjected: true,
  enableCoinbase: true,
})


// 钱包配置信息 - 使用 data URI 内嵌 SVG 图标确保显示
export const walletConfigs = {
  metamask: {
    name: 'MetaMask',
    icon: 'https://upload.wikimedia.org/wikipedia/commons/3/36/MetaMask_Fox.svg',
    downloadUrl: 'https://metamask.io/download/',
    supportedChains: ['ethereum', 'bsc', 'polygon', 'arbitrum', 'optimism', 'avalanche', 'base', 'fantom', 'cronos'],
  },
  coinbase: {
    name: 'Coinbase Wallet',
    icon: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAyNCIgaGVpZ2h0PSIxMDI0IiB2aWV3Qm94PSIwIDAgMTAyNCAxMDI0IiBmaWxsPSJub25lIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPgo8Y2lyY2xlIGN4PSI1MTIiIGN5PSI1MTIiIHI9IjUxMiIgZmlsbD0iIzAwNTJGRiIvPgo8cGF0aCBmaWxsLXJ1bGU9ImV2ZW5vZGQiIGNsaXAtcnVsZT0iZXZlbm9kZCIgZD0iTTE1MiA1MTJDMTUyIDcxMC44MjMgMzEzLjE3NyA4NzIgNTEyIDg3MkM3MTAuODIzIDg3MiA4NzIgNzEwLjgyMyA4NzIgNTEyQzg3MiAzMTMuMTc3IDcxMC44MjMgMTUyIDUxMiAxNTJDMzEzLjE3NyAxNTIgMTUyIDMxMy4xNzcgMTUyIDUxMlpNNDIwIDM5NkM0MDYuNzQ1IDM5NiAzOTYgNDA2Ljc0NSAzOTYgNDIwVjYwNEMzOTYgNjE3LjI1NSA0MDYuNzQ1IDYyOCA0MjAgNjI4SDYwNEM2MTcuMjU1IDYyOCA2MjggNjE3LjI1NSA2MjggNjA0VjQyMEM2MjggNDA2Ljc0NSA2MTcuMjU1IDM5NiA2MDQgMzk2SDQyMFoiIGZpbGw9IndoaXRlIi8+Cjwvc3ZnPgo=',
    downloadUrl: 'https://www.coinbase.com/wallet/downloads',
    supportedChains: ['ethereum', 'bsc', 'polygon', 'arbitrum', 'optimism', 'avalanche', 'base'],
  },
  trust: {
    name: 'Trust Wallet',
    icon: 'https://avatars.githubusercontent.com/u/32179889',
    downloadUrl: 'https://trustwallet.com/download',
    supportedChains: ['ethereum', 'bsc', 'polygon', 'arbitrum', 'optimism', 'avalanche', 'base', 'fantom', 'cronos', 'tron', 'solana'],
  },
  okx: {
    name: 'OKX Wallet',
    icon: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjQiIGhlaWdodD0iNjQiIHZpZXdCb3g9IjAgMCA2NCA2NCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiByeD0iMTIiIGZpbGw9ImJsYWNrIi8+CjxyZWN0IHg9IjEyIiB5PSIxMiIgd2lkdGg9IjE2IiBoZWlnaHQ9IjE2IiByeD0iMiIgZmlsbD0id2hpdGUiLz4KPHJlY3QgeD0iMzYiIHk9IjEyIiB3aWR0aD0iMTYiIGhlaWdodD0iMTYiIHJ4PSIyIiBmaWxsPSJ3aGl0ZSIvPgo8cmVjdCB4PSIxMiIgeT0iMzYiIHdpZHRoPSIxNiIgaGVpZ2h0PSIxNiIgcng9IjIiIGZpbGw9IndoaXRlIi8+CjxyZWN0IHg9IjM2IiB5PSIzNiIgd2lkdGg9IjE2IiBoZWlnaHQ9IjE2IiByeD0iMiIgZmlsbD0id2hpdGUiLz4KPHJlY3QgeD0iMjQiIHk9IjI0IiB3aWR0aD0iMTYiIGhlaWdodD0iMTYiIHJ4PSIyIiBmaWxsPSJ3aGl0ZSIvPgo8L3N2Zz4=',
    downloadUrl: 'https://www.okx.com/web3',
    supportedChains: ['ethereum', 'bsc', 'polygon', 'arbitrum', 'optimism', 'avalanche', 'base', 'fantom', 'cronos', 'tron', 'solana'],
  },
  tokenpocket: {
    name: 'TokenPocket',
    icon: 'https://tokenpocket.pro/favicon.ico',
    downloadUrl: 'https://tokenpocket.pro/en/download/app',
    supportedChains: ['ethereum', 'bsc', 'polygon', 'arbitrum', 'optimism', 'avalanche', 'base', 'fantom', 'cronos', 'tron', 'solana'],
  },
  walletconnect: {
    name: 'WalletConnect',
    icon: 'https://avatars.githubusercontent.com/u/37784886',
    downloadUrl: 'https://walletconnect.com/',
    supportedChains: ['ethereum', 'bsc', 'polygon', 'arbitrum', 'optimism', 'avalanche', 'base', 'fantom', 'cronos'],
  },
  ledger: {
    name: 'Ledger',
    icon: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjQiIGhlaWdodD0iNjQiIHZpZXdCb3g9IjAgMCA2NCA2NCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiByeD0iOCIgZmlsbD0iYmxhY2siLz4KPHBhdGggZD0iTTEyIDEySDI4VjQwSDEyVjEyWiIgZmlsbD0id2hpdGUiLz4KPHBhdGggZD0iTTM2IDM2SDUyVjUySDEyVjQ0SDM2VjM2WiIgZmlsbD0id2hpdGUiLz4KPHBhdGggZD0iTTM2IDEySDUyVjIwSDM2VjEyWiIgZmlsbD0id2hpdGUiLz4KPC9zdmc+',
    downloadUrl: 'https://www.ledger.com/ledger-live',
    supportedChains: ['ethereum', 'bsc', 'polygon', 'arbitrum', 'optimism', 'avalanche', 'base'],
  },
  phantom: {
    name: 'Phantom',
    icon: 'https://avatars.githubusercontent.com/u/78782331',
    downloadUrl: 'https://phantom.app/download',
    supportedChains: ['solana', 'ethereum'],
  },
  tronlink: {
    name: 'TronLink',
    icon: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjQiIGhlaWdodD0iNjQiIHZpZXdCb3g9IjAgMCA2NCA2NCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjY0IiBoZWlnaHQ9IjY0IiByeD0iMTIiIGZpbGw9IiNGRjA2MEEiLz4KPHBhdGggZD0iTTMyIDEyTDUyIDMyTDMyIDUyTDEyIDMyTDMyIDEyWiIgZmlsbD0id2hpdGUiLz4KPC9zdmc+',
    downloadUrl: 'https://www.tronlink.org/',
    supportedChains: ['tron'],
  },
} as const

// 非 EVM 链的特殊配置
export const nonEvmChains = {
  solana: {
    name: 'Solana',
    chainId: 'solana-mainnet',
    nativeCurrency: { name: 'SOL', symbol: 'SOL', decimals: 9 },
    rpcUrls: ['https://api.mainnet-beta.solana.com'],
    blockExplorers: { default: { name: 'Solscan', url: 'https://solscan.io' } },
  },
  tron: {
    name: 'TRON',
    chainId: 'tron-mainnet', 
    nativeCurrency: { name: 'TRX', symbol: 'TRX', decimals: 6 },
    rpcUrls: ['https://api.trongrid.io'],
    blockExplorers: { default: { name: 'Tronscan', url: 'https://tronscan.org' } },
  },
} as const

export type WalletConfigKey = keyof typeof walletConfigs