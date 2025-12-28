import { walletConfigs } from '../config/wagmi'
import type { WalletConfigKey } from '../config/wagmi'

export type WalletType =
  | 'metamask'
  | 'coinbase'
  | 'trust'
  | 'phantom'
  | 'okx'
  | 'tokenpocket'
  | 'walletconnect'
  | 'ledger'
  | 'trezor'
  | 'tronlink'

export type ChainType =
  | 'ethereum'
  | 'bsc'
  | 'polygon'
  | 'arbitrum'
  | 'optimism'
  | 'avalanche'
  | 'base'
  | 'fantom'
  | 'cronos'
  | 'gnosis'
  | 'celo'
  | 'moonbeam'
  | 'moonriver'
  | 'klaytn'
  | 'aurora'
  | 'metis'
  | 'boba'
  | 'fuse'
  | 'evmos'
  | 'kava'
  | 'mantle'
  | 'linea'
  | 'scroll'
  | 'polygon-zkevm'
  | 'zksync'
  | 'manta'
  | 'blast'
  | 'solana'
  | 'tron'

export interface WalletInfo {
  type: WalletType
  name: string
  icon: string
  installed: boolean
  downloadUrl: string
  supportedChains: ChainType[]
}

export interface WalletDetectionResult {
  available: WalletInfo[]
  recommended: WalletType[]
  isMobile: boolean
  hasInjectedProvider: boolean
}

/**
 * 调试函数：检测浏览器中所有可能的钱包注入对象
 */
export function debugWalletInjection(): void {
  if (typeof window === 'undefined') return

  console.log('=== 钱包注入对象调试信息 ===')
  
  const ethereum = (window as any).ethereum
  if (ethereum) {
    console.log('ethereum 对象存在:', ethereum)
    console.log('ethereum.isMetaMask:', ethereum.isMetaMask)
    console.log('ethereum.isTokenPocket:', ethereum.isTokenPocket)
    console.log('ethereum.isTP:', ethereum.isTP)
    console.log('ethereum.isCoinbaseWallet:', ethereum.isCoinbaseWallet)
    console.log('ethereum.isTrust:', ethereum.isTrust)
    console.log('ethereum.isOkxWallet:', ethereum.isOkxWallet)
    console.log('ethereum.providers:', ethereum.providers)
    
    if (ethereum.providers && Array.isArray(ethereum.providers)) {
      ethereum.providers.forEach((provider: any, index: number) => {
        console.log(`Provider ${index}:`, {
          isTokenPocket: provider.isTokenPocket,
          isTP: provider.isTP,
          isMetaMask: provider.isMetaMask,
          isCoinbaseWallet: provider.isCoinbaseWallet,
          constructor: provider.constructor?.name
        })
      })
    }
  }
  
  // 检查其他可能的钱包对象
  const walletObjects = [
    'tokenpocket',
    'tpwallet', 
    'tp',
    'TokenPocket',
    'phantom',
    'solana',
    'okxwallet',
    'coinbaseWalletExtension'
  ]
  
  walletObjects.forEach(obj => {
    if ((window as any)[obj]) {
      console.log(`${obj} 对象存在:`, (window as any)[obj])
    }
  })
  
  console.log('=== 调试信息结束 ===')
}

/**
 * 检测浏览器环境中是否安装了特定钱包
 */
function detectWalletInstalled(walletType: WalletType): boolean {
  if (typeof window === 'undefined') return false

  const ethereum = (window as any).ethereum

  switch (walletType) {
    case 'metamask':
      return !!(ethereum?.isMetaMask && !ethereum?.isBraveWallet)
    case 'coinbase':
      return !!(ethereum?.isCoinbaseWallet || (window as any).coinbaseWalletExtension)
    case 'trust':
      return !!(ethereum?.isTrust || ethereum?.isTrustWallet)
    case 'okx':
      return !!((window as any).okxwallet || ethereum?.isOkxWallet)
    case 'tokenpocket':
      // TokenPocket 可能注入多种对象
      return !!(
        ethereum?.isTokenPocket || 
        (window as any).tokenpocket || 
        ethereum?.isTP ||
        (window as any).tpwallet ||
        // 检查 providers 数组中是否有 TokenPocket
        ethereum?.providers?.some((provider: any) => 
          provider.isTokenPocket || provider.isTP
        )
      )
    case 'phantom':
      return !!((window as any).phantom?.ethereum || (window as any).solana?.isPhantom)
    case 'walletconnect':
      return true // WalletConnect 总是可用（通过扫码）
    case 'ledger':
      return true // Ledger 通过 USB/蓝牙连接
    case 'trezor':
      return true // Trezor 通过 USB 连接
    case 'tronlink':
      return !!((window as any).tronWeb || (window as any).tronLink)
    default:
      return false
  }
}

/**
 * 检测是否为移动设备
 */
function isMobileDevice(): boolean {
  if (typeof window === 'undefined') return false
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  )
}

/**
 * 检测是否有注入的以太坊提供者
 */
function hasInjectedProvider(): boolean {
  if (typeof window === 'undefined') return false
  return !!(window as any).ethereum
}

/**
 * 获取单个钱包的完整信息
 */
export function getWalletInfo(walletType: WalletType): WalletInfo {
  const config = walletConfigs[walletType as WalletConfigKey]
  
  if (!config) {
    return {
      type: walletType,
      name: walletType,
      icon: '',
      installed: false,
      downloadUrl: '',
      supportedChains: [],
    }
  }

  return {
    type: walletType,
    name: config.name,
    icon: config.icon,
    installed: detectWalletInstalled(walletType),
    downloadUrl: config.downloadUrl,
    supportedChains: config.supportedChains as unknown as ChainType[],
  }
}

/**
 * 检测所有支持的钱包
 * Requirements: 2.4 - 自动检测钱包是否已安装
 */
export function detectWallets(): WalletInfo[] {
  const walletTypes: WalletType[] = [
    'metamask',
    'coinbase',
    'trust',
    'okx',
    'tokenpocket',
    'phantom',
    'tronlink',
    'walletconnect',
    'ledger',
  ]

  return walletTypes.map(getWalletInfo)
}

/**
 * 获取完整的钱包检测结果
 * Requirements: 2.4, 2.5 - 检测钱包安装状态并提供下载链接
 */
export function getWalletDetectionResult(): WalletDetectionResult {
  const wallets = detectWallets()
  const isMobile = isMobileDevice()
  const hasProvider = hasInjectedProvider()

  // 推荐钱包：已安装的优先，移动端推荐 WalletConnect
  const recommended: WalletType[] = []
  
  if (isMobile) {
    recommended.push('walletconnect')
  }
  
  // 添加已安装的钱包
  wallets
    .filter(w => w.installed && w.type !== 'walletconnect')
    .forEach(w => recommended.push(w.type))

  // 如果没有安装任何钱包，推荐 MetaMask
  if (recommended.length === 0 || (recommended.length === 1 && recommended[0] === 'walletconnect')) {
    recommended.push('metamask')
  }

  return {
    available: wallets,
    recommended,
    isMobile,
    hasInjectedProvider: hasProvider,
  }
}

/**
 * 检测特定钱包是否已安装
 */
export function isWalletInstalled(walletType: WalletType): boolean {
  return detectWalletInstalled(walletType)
}
