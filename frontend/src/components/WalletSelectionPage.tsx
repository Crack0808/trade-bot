import { useState, useEffect } from 'react'
import { useConnectModal } from '@rainbow-me/rainbowkit'
import { detectWallets } from '../services/walletDetector'
import type { WalletInfo } from '../services/walletDetector'
import { solanaConnector } from '../services/solanaConnector'

// 检测浏览器类型
function getBrowserInfo() {
  const userAgent = navigator.userAgent
  const isChrome = /Chrome/.test(userAgent) && /Google Inc/.test(navigator.vendor)
  const isFirefox = /Firefox/.test(userAgent)
  const isSafari = /Safari/.test(userAgent) && !/Chrome/.test(userAgent)
  const isEdge = /Edg/.test(userAgent)
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(userAgent)
  
  return {
    isChrome,
    isFirefox, 
    isSafari,
    isEdge,
    isMobile,
    isDesktop: !isMobile,
    name: isChrome ? 'Chrome' : isFirefox ? 'Firefox' : isSafari ? 'Safari' : isEdge ? 'Edge' : 'Unknown'
  }
}

interface WalletSelectionPageProps {
  onWalletConnected: (address: string, chainId: number, walletType: string) => void
  onError: (error: string) => void
}

export function WalletSelectionPage({ onWalletConnected, onError }: WalletSelectionPageProps) {
  const { openConnectModal } = useConnectModal()
  const [isConnecting, setIsConnecting] = useState(false)
  const [selectedType, setSelectedType] = useState<'evm' | 'solana' | null>(null)
  const [showBrowserTip, setShowBrowserTip] = useState(false)

  const wallets = detectWallets()
  const browserInfo = getBrowserInfo()

  // 检查是否需要显示浏览器提示
  useEffect(() => {
    const hasInstalledWallets = wallets.some(w => w.installed && w.type !== 'walletconnect')
    if (!hasInstalledWallets && browserInfo.isDesktop && !browserInfo.isChrome && !browserInfo.isEdge) {
      setShowBrowserTip(true)
    }
  }, [wallets, browserInfo])

  const handleEvmConnect = () => {
    setSelectedType('evm')
    // 直接调用 RainbowKit 的连接模态框
    openConnectModal?.()
  }

  const handleWalletConnectClick = () => {
    // 专门处理 WalletConnect 点击
    setSelectedType('evm')
    openConnectModal?.()
  }

  const handleSolanaConnect = async () => {
    setSelectedType('solana')
    setIsConnecting(true)
    try {
      // 暂时禁用 Solana 连接以避免冲突
      onError('Solana 连接暂时不可用，请使用 EVM 钱包')
    } catch (error) {
      onError(error instanceof Error ? error.message : '连接失败')
    } finally {
      setIsConnecting(false)
    }
  }

  const handleWalletClick = (wallet: WalletInfo) => {
    if (wallet.type === 'phantom') {
      handleSolanaConnect()
    } else if (wallet.type === 'walletconnect') {
      // WalletConnect 直接调用连接模态框
      handleWalletConnectClick()
    } else if (wallet.installed) {
      handleEvmConnect()
    } else if (wallet.downloadUrl) {
      window.open(wallet.downloadUrl, '_blank')
    }
  }


  const renderWalletItem = (wallet: WalletInfo) => {
    const isWalletConnect = wallet.type === 'walletconnect'
    const canConnect = wallet.installed || isWalletConnect
    
    return (
      <div
        key={wallet.type}
        onClick={() => handleWalletClick(wallet)}
        className={`flex items-center justify-between p-4 border rounded-lg transition-colors cursor-pointer ${
          canConnect ? 'hover:bg-blue-50 hover:border-blue-300 border-blue-200' : 'hover:bg-gray-50'
        }`}
      >
        <div className="flex items-center gap-3">
          <img src={wallet.icon} alt={wallet.name} className="w-10 h-10 rounded-lg" />
          <div>
            <h3 className="font-medium text-gray-900">{wallet.name}</h3>
            <p className={`text-sm ${
              wallet.installed ? 'text-green-600' : 
              isWalletConnect ? 'text-blue-600' : 'text-gray-500'
            }`}>
              {wallet.installed ? '已安装' : 
               isWalletConnect ? '扫码连接' : '未安装'}
            </p>
          </div>
        </div>
        {!wallet.installed && !isWalletConnect && wallet.downloadUrl && (
          <span className="text-blue-600 text-sm">下载</span>
        )}
        {canConnect && (
          <span className="text-blue-600 text-sm">
            {isWalletConnect ? '扫码连接' : '点击连接'}
          </span>
        )}
      </div>
    )
  }

  return (
    <div className="max-w-md mx-auto p-6">
      <h1 className="text-2xl font-bold text-center mb-2">连接钱包</h1>
      <p className="text-gray-600 text-center mb-6">选择您的钱包以授权使用交易工具</p>

      {/* 移动端提示 */}
      {browserInfo.isMobile && (
        <div className="mb-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <div className="flex items-start gap-3">
            <div className="w-5 h-5 text-blue-600 mt-0.5">
              <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
            </div>
            <div className="flex-1">
              <h4 className="font-medium text-blue-800 mb-1">移动端连接</h4>
              <p className="text-sm text-blue-700 mb-2">
                移动端推荐使用 WalletConnect 或直接在钱包 App 内置浏览器中打开本页面
              </p>
              <div className="text-xs text-blue-600">
                如果你已安装钱包 App，可以复制链接在钱包内打开
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 浏览器兼容性提示 */}
      {showBrowserTip && (
        <div className="mb-4 p-4 bg-amber-50 border border-amber-200 rounded-lg">
          <div className="flex items-start gap-3">
            <div className="w-5 h-5 text-amber-600 mt-0.5">
              <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
            </div>
            <div className="flex-1">
              <h4 className="font-medium text-amber-800 mb-1">浏览器兼容性提示</h4>
              <p className="text-sm text-amber-700 mb-3">
                当前浏览器 ({browserInfo.name}) 对钱包扩展的支持有限。推荐使用以下方式连接：
              </p>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-amber-700">
                  <span className="w-1.5 h-1.5 bg-amber-600 rounded-full"></span>
                  <span>使用 <strong>WalletConnect</strong> 扫码连接（推荐）</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-amber-700">
                  <span className="w-1.5 h-1.5 bg-amber-600 rounded-full"></span>
                  <span>切换到 Chrome 或 Edge 浏览器使用扩展钱包</span>
                </div>
              </div>
              <button
                onClick={() => setShowBrowserTip(false)}
                className="mt-2 text-xs text-amber-600 hover:text-amber-800"
              >
                我知道了
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-6">
        <h2 className="text-lg font-semibold mb-3">选择连接方式</h2>
        
        {/* 优先显示 WalletConnect */}
        <div className="mb-4 p-3 bg-blue-50 border-2 border-blue-300 rounded-lg">
          {wallets.filter(w => w.type === 'walletconnect').map(wallet => (
            <div
              key={wallet.type}
              onClick={() => handleWalletClick(wallet)}
              className="flex items-center justify-between p-2 rounded-lg transition-colors cursor-pointer hover:bg-blue-100"
            >
              <div className="flex items-center gap-3">
                <img src={wallet.icon} alt={wallet.name} className="w-10 h-10 rounded-lg" />
                <div>
                  <h3 className="font-medium text-blue-900">{wallet.name}</h3>
                  <p className="text-sm text-blue-700">扫码连接所有钱包</p>
                </div>
              </div>
              <span className="text-blue-600 text-sm font-medium">扫码连接</span>
            </div>
          ))}
        </div>
        
        <h3 className="text-md font-medium mb-2 text-gray-700">浏览器扩展钱包</h3>
        <p className="text-sm text-gray-500 mb-3">
          如果已安装浏览器扩展，可以直接连接（可能有兼容性问题）：
        </p>
        
        {/* 其他 EVM 钱包 */}
        <div className="space-y-2">
          {wallets.filter(w => w.type !== 'phantom' && w.type !== 'walletconnect').map(renderWalletItem)}
        </div>
      </div>

      {/* Solana 钱包 - 暂时隐藏 */}
      {false && (
        <div>
          <h2 className="text-lg font-semibold mb-3">Solana 钱包</h2>
          <div className="space-y-2 mb-4">
            {wallets.filter(w => w.type === 'phantom').map(renderWalletItem)}
          </div>
          <button
            onClick={handleSolanaConnect}
            disabled={isConnecting}
            className="w-full py-3 px-4 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 transition-colors"
          >
            {isConnecting && selectedType === 'solana' ? '连接中...' : '连接 Solana 钱包'}
          </button>
        </div>
      )}
    </div>
  )
}