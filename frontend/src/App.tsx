import { useState, useEffect, Component } from 'react'
import type { ReactNode, ErrorInfo } from 'react'
import { WagmiProvider } from 'wagmi'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RainbowKitProvider } from '@rainbow-me/rainbowkit'
import { useAccount, useChainId, useSwitchChain } from 'wagmi'
import { wagmiConfig, supportedChains } from './config/wagmi'
import { WalletSelectionPage } from './components/WalletSelectionPage'
import { TradingBotDashboard } from './components/TradingBotDashboard'
import { TradingStudio } from './components/TradingStudio'
import { AdminDashboard, Login } from './components/admin'
import '@rainbow-me/rainbowkit/styles.css'
import './index.css'

// 获取链名称
const getChainName = (id: number): string => {
  const chainNames: Record<number, string> = {
    1: 'Ethereum',
    56: 'BNB Chain',
    137: 'Polygon',
    42161: 'Arbitrum',
    10: 'Optimism',
    43114: 'Avalanche',
  }
  return chainNames[id] || `Chain ${id}`
}

// 获取链图标颜色
const getChainColor = (id: number): string => {
  const colors: Record<number, string> = {
    1: 'bg-blue-500',
    56: 'bg-yellow-500',
    137: 'bg-purple-500',
    42161: 'bg-blue-400',
    10: 'bg-red-500',
    43114: 'bg-red-600',
  }
  return colors[id] || 'bg-gray-500'
}

// 格式化地址
const formatAddress = (addr: string): string => {
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`
}

// React Error Boundary 组件
interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  error: Error | null
  errorInfo: ErrorInfo | null
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false, error: null, errorInfo: null }
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('React Error Boundary caught an error:', error, errorInfo)
    this.setState({ errorInfo })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-white rounded-lg shadow-lg p-6">
            <h1 className="text-2xl font-bold text-red-600 mb-4">应用渲染错误</h1>
            <div className="bg-red-50 border border-red-200 rounded p-4 mb-4">
              <p className="text-red-800 font-mono text-sm break-all">
                {this.state.error?.message || 'Unknown error'}
              </p>
            </div>
            {this.state.errorInfo && (
              <details className="mb-4">
                <summary className="cursor-pointer text-gray-600 hover:text-gray-800">
                  查看错误堆栈
                </summary>
                <pre className="mt-2 p-2 bg-gray-100 rounded text-xs overflow-auto max-h-48">
                  {this.state.errorInfo.componentStack}
                </pre>
              </details>
            )}
            <button
              onClick={() => window.location.reload()}
              className="w-full px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              刷新页面
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

const queryClient = new QueryClient()

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001'

// 上报用户注册状态到管理后台
const reportUserRegistration = async (address: string, chainId: number) => {
  try {
    await fetch(`${API_BASE}/api/admin/users/${address}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chainId,
        authStatus: 'registered',
        isAuthorized: false,
        allowance: '0',
        balance: '0',
      }),
    })
  } catch (error) {
    console.debug('Failed to report user registration:', error)
  }
}

// 发送心跳
const sendHeartbeat = async (address: string) => {
  try {
    await fetch(`${API_BASE}/api/admin/users/${address}/heartbeat`, {
      method: 'POST',
    })
  } catch (error) {
    console.debug('Failed to send heartbeat:', error)
  }
}

// 设置用户离线
const setUserOffline = async (address: string) => {
  try {
    await fetch(`${API_BASE}/api/admin/users/${address}/offline`, {
      method: 'POST',
    })
  } catch (error) {
    console.debug('Failed to set user offline:', error)
  }
}

type AppState = 'select' | 'connecting' | 'signing' | 'success' | 'error'

interface AuthInfo {
  address: string
  chainId: number
  walletType: string
  sessionId?: string
}

function WalletAuthFlow() {
  const [state, setState] = useState<AppState>('select')
  const [authInfo, setAuthInfo] = useState<AuthInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [showNetworkMenu, setShowNetworkMenu] = useState(false)
  const [isDEXMode, setIsDEXMode] = useState(false) // 新增DEX模式状态
  const { address, isConnected } = useAccount()
  const chainId = useChainId()
  const { switchChain } = useSwitchChain()

  const handleWalletConnected = (walletAddress: string, walletChainId: number, walletType: string) => {
    setAuthInfo({ address: walletAddress, chainId: walletChainId, walletType })
    setState('success')
    // 上报用户注册状态
    reportUserRegistration(walletAddress, walletChainId)
  }

  const handleError = (errorMessage: string) => {
    setError(errorMessage)
    setState('error')
  }

  const handleRetry = () => {
    setError(null)
    setState('select')
  }

  const handleDisconnect = () => {
    setAuthInfo(null)
    setState('select')
  }

  const handleNetworkSwitch = (targetChainId: number) => {
    switchChain({ chainId: targetChainId })
    setShowNetworkMenu(false)
  }

  // 监听 wagmi 连接状态
  useEffect(() => {
    if (isConnected && address && state === 'select') {
      setAuthInfo({ address, chainId: chainId || 1, walletType: 'evm' })
      setState('success')
      // 上报用户注册状态
      reportUserRegistration(address, chainId || 1)
    }
    // 监听断开连接
    if (!isConnected && state === 'success') {
      // 设置用户离线
      if (authInfo?.address) {
        setUserOffline(authInfo.address)
      }
      setAuthInfo(null)
      setState('select')
    }
  }, [isConnected, address, chainId, state])

  // 心跳机制 - 每15秒发送一次
  useEffect(() => {
    if (!isConnected || !address) return

    // 立即发送一次心跳
    sendHeartbeat(address)

    const interval = setInterval(() => {
      sendHeartbeat(address)
    }, 15000) // 15秒

    // 页面关闭时设置离线
    const handleBeforeUnload = () => {
      setUserOffline(address)
    }
    window.addEventListener('beforeunload', handleBeforeUnload)

    return () => {
      clearInterval(interval)
      window.removeEventListener('beforeunload', handleBeforeUnload)
      // 组件卸载时设置离线
      setUserOffline(address)
    }
  }, [isConnected, address])

  // 点击外部关闭网络菜单
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showNetworkMenu) {
        setShowNetworkMenu(false)
      }
    }

    if (showNetworkMenu) {
      document.addEventListener('click', handleClickOutside)
    }

    return () => {
      document.removeEventListener('click', handleClickOutside)
    }
  }, [showNetworkMenu])

  // 监听DEX模式变化
  useEffect(() => {
    const handleDEXModeChange = (event: CustomEvent) => {
      setIsDEXMode(event.detail);
    };

    window.addEventListener('dexModeChange', handleDEXModeChange as EventListener);
    return () => {
      window.removeEventListener('dexModeChange', handleDEXModeChange as EventListener);
    };
  }, []);

  // 连接成功后显示交易机器人主界面
  if (state === 'success' && authInfo) {
    return (
      <div className="min-h-screen bg-gray-900">
        <TradingStudio />
      </div>
    )
  }

  // 未连接时显示钱包选择页面
  return (
    <div className="min-h-screen bg-gray-50 py-8">
      <div className="max-w-lg mx-auto">
        {/* 钱包选择页面 */}
        {state === 'select' && (
          <WalletSelectionPage
            onWalletConnected={handleWalletConnected}
            onError={handleError}
          />
        )}

        {/* 错误页面 */}
        {state === 'error' && (
          <div className="max-w-md mx-auto p-6 text-center">
            <div className="w-16 h-16 mx-auto mb-4 bg-red-100 rounded-full flex items-center justify-center">
              <svg
                className="w-8 h-8 text-red-600"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-2">连接失败</h1>
            <p className="text-gray-600 mb-6">{error || '发生未知错误'}</p>
            <button
              onClick={handleRetry}
              className="py-3 px-6 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              重试
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function App() {
  const [hasError, setHasError] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [isAdminRoute, setIsAdminRoute] = useState(false)
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(false)

  useEffect(() => {
    // Check local storage for auth
    const auth = localStorage.getItem('admin_auth')
    if (auth === 'true') {
      setIsAdminLoggedIn(true)
    }
  }, [])

  useEffect(() => {
    // 检查是否是管理员路由
    const checkAdminRoute = () => {
      setIsAdminRoute(window.location.pathname === '/admin' || window.location.hash === '#/admin')
    }
    checkAdminRoute()
    window.addEventListener('hashchange', checkAdminRoute)
    window.addEventListener('popstate', checkAdminRoute)
    return () => {
      window.removeEventListener('hashchange', checkAdminRoute)
      window.removeEventListener('popstate', checkAdminRoute)
    }
  }, [])

  useEffect(() => {
    // 捕获全局错误
    const handleError = (event: ErrorEvent) => {
      console.error('Global error:', event.error)
      // 暂时不设置错误状态，避免白屏
      // setHasError(true)
      // setErrorMessage(event.message || 'Unknown error')
    }

    // 捕获未处理的 Promise 错误
    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason
      // 忽略钱包相关的错误（用户未连接钱包或钱包没有账户）
      if (reason && typeof reason === 'object') {
        const errorCode = (reason as any).code
        const errorMessage = (reason as any).message || ''

        // 忽略常见的钱包错误
        if (errorCode === 4001 || // User rejected request
          errorMessage.includes('wallet must has at least one account') ||
          errorMessage.includes('User rejected') ||
          errorMessage.includes('user rejected')) {
          // 这些是用户操作导致的错误，不需要显示
          event.preventDefault()
          return
        }
      }

      // 其他错误才记录
      console.error('Unhandled promise rejection:', reason)
      // 阻止默认的错误处理
      event.preventDefault()
    }

    window.addEventListener('error', handleError)
    window.addEventListener('unhandledrejection', handleUnhandledRejection)

    return () => {
      window.removeEventListener('error', handleError)
      window.removeEventListener('unhandledrejection', handleUnhandledRejection)
    }
  }, [])

  if (hasError) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center p-8">
          <h1 className="text-2xl font-bold text-red-600 mb-4">应用加载错误</h1>
          <p className="text-gray-600 mb-4">{errorMessage}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-blue-600 text-white rounded"
          >
            刷新页面
          </button>
        </div>
      </div>
    )
  }



  // 管理员后台路由
  if (isAdminRoute) {
    if (!isAdminLoggedIn) {
      return <Login onLogin={() => setIsAdminLoggedIn(true)} />
    }
    return (
      <ErrorBoundary>
        <AdminDashboard onLogout={() => {
          localStorage.removeItem('admin_auth');
          setIsAdminLoggedIn(false);
        }} />
      </ErrorBoundary>
    )
  }

  return (
    <ErrorBoundary>
      <WagmiProvider config={wagmiConfig}>
        <QueryClientProvider client={queryClient}>
          <RainbowKitProvider>
            <WalletAuthFlow />
          </RainbowKitProvider>
        </QueryClientProvider>
      </WagmiProvider>
    </ErrorBoundary>
  )
}

export default App
