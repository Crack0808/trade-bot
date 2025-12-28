import { useAccount, useChainId } from 'wagmi'

interface ConnectionStatusProps {
  customAddress?: string
  customChainId?: number
  walletType?: string
}

/**
 * ConnectionStatus - 连接状态组件
 * Requirements: 8.2 - 显示连接进度和状态
 * Requirements: 6.3 - 显示当前网络信息
 */
export function ConnectionStatus({ customAddress, customChainId, walletType }: ConnectionStatusProps) {
  const { address: wagmiAddress, isConnecting, isConnected } = useAccount()
  const wagmiChainId = useChainId()

  const address = customAddress || wagmiAddress
  const chainId = customChainId || wagmiChainId

  const getChainName = (id: number): string => {
    const chainNames: Record<number, string> = {
      1: 'Ethereum',
      56: 'BNB Chain',
      137: 'Polygon',
      42161: 'Arbitrum',
      10: 'Optimism',
      43114: 'Avalanche',
      [-1]: 'Solana',
    }
    return chainNames[id] || `Chain ${id}`
  }

  const getStatusColor = (): string => {
    if (isConnecting) return 'bg-yellow-500'
    if (isConnected || address) return 'bg-green-500'
    return 'bg-gray-400'
  }

  const getStatusText = (): string => {
    if (isConnecting) return '连接中...'
    if (isConnected || address) return '已连接'
    return '未连接'
  }

  const formatAddress = (addr: string): string => {
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`
  }

  return (
    <div className="bg-white rounded-lg shadow p-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-gray-900">连接状态</h3>
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${getStatusColor()}`} />
          <span className="text-sm text-gray-600">{getStatusText()}</span>
        </div>
      </div>

      {(isConnected || address) && (
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-sm text-gray-500">地址</span>
            <span className="text-sm font-mono text-gray-900">
              {address ? formatAddress(address) : '-'}
            </span>
          </div>

          <div className="flex justify-between items-center">
            <span className="text-sm text-gray-500">网络</span>
            <span className="text-sm text-gray-900">
              {chainId ? getChainName(chainId) : '-'}
            </span>
          </div>

          {walletType && (
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-500">钱包</span>
              <span className="text-sm text-gray-900 capitalize">{walletType}</span>
            </div>
          )}
        </div>
      )}

      {isConnecting && (
        <div className="flex items-center justify-center py-4">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600" />
          <span className="ml-2 text-sm text-gray-600">正在连接钱包...</span>
        </div>
      )}
    </div>
  )
}
