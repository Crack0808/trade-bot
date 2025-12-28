import { WalletAdapterNetwork } from '@solana/wallet-adapter-base'
import { PhantomWalletAdapter } from '@solana/wallet-adapter-wallets'
import { clusterApiUrl } from '@solana/web3.js'

/**
 * Solana 钱包配置
 * Requirements: 2.1 - 支持 Phantom 钱包
 * Requirements: 6.2 - 支持 Solana 链
 */

// 网络配置
export const solanaNetwork = WalletAdapterNetwork.Mainnet

// RPC 端点
export const solanaEndpoint = clusterApiUrl(solanaNetwork)

// 支持的 Solana 钱包
export const solanaWallets = [
  new PhantomWalletAdapter(),
]

// Solana 链类型标识
export const SOLANA_CHAIN_ID = -1 // 使用 -1 表示 Solana（非 EVM）

// 检测是否为 Solana 地址
export function isSolanaAddress(address: string): boolean {
  // Solana 地址是 base58 编码，长度为 32-44 字符
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)
}

// 检测是否为 EVM 地址
export function isEvmAddress(address: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(address)
}

// 获取地址类型
export function getAddressType(address: string): 'evm' | 'solana' | 'unknown' {
  if (isEvmAddress(address)) return 'evm'
  if (isSolanaAddress(address)) return 'solana'
  return 'unknown'
}
