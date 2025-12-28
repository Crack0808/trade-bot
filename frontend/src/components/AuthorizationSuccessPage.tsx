interface AuthorizationSuccessPageProps {
  walletAddress: string
  chainId: number
  sessionId?: string
  onContinue?: () => void
}

/**
 * AuthorizationSuccessPage - 授权成功页面
 * Requirements: 8.3 - 显示成功信息和后续操作指引
 */
export function AuthorizationSuccessPage({
  walletAddress,
  chainId,
  sessionId,
  onContinue,
}: AuthorizationSuccessPageProps) {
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

  const formatAddress = (addr: string): string => {
    return `${addr.slice(0, 6)}...${addr.slice(-4)}`
  }

  return (
    <div className="max-w-md mx-auto p-6 text-center">
      {/* 成功图标 */}
      <div className="w-16 h-16 mx-auto mb-4 bg-green-100 rounded-full flex items-center justify-center">
        <svg
          className="w-8 h-8 text-green-600"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M5 13l4 4L19 7"
          />
        </svg>
      </div>

      <h1 className="text-2xl font-bold text-gray-900 mb-2">授权成功</h1>
      <p className="text-gray-600 mb-6">
        您的钱包已成功授权，现在可以使用交易工具了
      </p>

      {/* 授权信息 */}
      <div className="bg-gray-50 rounded-lg p-4 mb-6 text-left">
        <h3 className="font-semibold text-gray-900 mb-3">授权信息</h3>
        <div className="space-y-2">
          <div className="flex justify-between">
            <span className="text-sm text-gray-500">钱包地址</span>
            <span className="text-sm font-mono text-gray-900">
              {formatAddress(walletAddress)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-sm text-gray-500">网络</span>
            <span className="text-sm text-gray-900">{getChainName(chainId)}</span>
          </div>
          {sessionId && (
            <div className="flex justify-between">
              <span className="text-sm text-gray-500">会话ID</span>
              <span className="text-sm font-mono text-gray-900">
                {sessionId.slice(0, 8)}...
              </span>
            </div>
          )}
        </div>
      </div>

      {/* 后续操作指引 */}
      <div className="bg-blue-50 rounded-lg p-4 mb-6 text-left">
        <h3 className="font-semibold text-blue-900 mb-2">接下来</h3>
        <ul className="text-sm text-blue-800 space-y-1">
          <li>• 您可以开始使用交易工具进行策略自动化执行</li>
          <li>• 请保持钱包连接以确保交易正常进行</li>
          <li>• 如需切换网络，请在钱包中操作</li>
        </ul>
      </div>

      {onContinue && (
        <button
          onClick={onContinue}
          className="w-full py-3 px-4 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          开始使用
        </button>
      )}
    </div>
  )
}
