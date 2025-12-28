import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    global: 'globalThis',
  },
  resolve: {
    alias: {
      buffer: 'buffer/',
    },
  },
  optimizeDeps: {
    include: ['buffer', 'lightweight-charts'],
  },
  build: {
    target: 'esnext',
    rollupOptions: {
      output: {
        manualChunks: {
          // 将TradingView相关代码分离到单独的chunk
          tradingview: ['lightweight-charts'],
        },
      },
    },
  },
  server: {
    // 开发服务器配置
    fs: {
      // 允许访问工作区根目录之外的文件（如果需要）
      strict: false,
    },
    // 注意：CSP 头部已移除以避免开发环境中的问题
    // 如果需要测试 CSP，可以在生产环境中配置
  },
})
