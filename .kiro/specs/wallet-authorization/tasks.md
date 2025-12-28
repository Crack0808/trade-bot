# Implementation Plan: Wallet Authorization System

## Overview

基于 React + TypeScript 前端和 Node.js 后端实现钱包授权连接系统。使用 wagmi + RainbowKit 实现多钱包连接，支持 EVM 链和 Solana。

## Tasks

- [x] 1. 项目初始化和基础设施搭建
  - [x] 1.1 创建前端项目结构
    - 使用 Vite + React + TypeScript 初始化项目
    - 配置 ESLint、Prettier
    - 安装核心依赖：wagmi、viem、@rainbow-me/rainbowkit、zustand
    - _Requirements: 2.1, 2.2_

  - [x] 1.2 创建后端项目结构
    - 初始化 Node.js + Express + TypeScript 项目
    - 配置 Redis 连接
    - 设置基础中间件（CORS、JSON解析、错误处理）
    - _Requirements: 4.2, 7.4_

  - [x] 1.3 定义共享类型和接口
    - 创建 types 目录，定义所有接口和类型
    - 包括 WalletType、ChainType、AuthorizationSession 等
    - _Requirements: 2.1, 6.1_

- [x] 2. 授权链接生成模块
  - [x] 2.1 实现 AuthLinkGenerator 服务
    - 实现 generate() 方法生成唯一链接
    - 实现 validate() 方法验证链接有效性
    - 实现 revoke() 方法撤销链接
    - _Requirements: 1.1, 1.3_

  - [x] 2.2 编写授权链接唯一性属性测试
    - **Property 1: Authorization Link Uniqueness**
    - **Validates: Requirements 1.1**

  - [x] 2.3 编写授权链接过期时间属性测试
    - **Property 2: Authorization Link Expiration Validity**
    - **Validates: Requirements 1.1**

- [x] 3. 钱包连接器模块
  - [x] 3.1 配置 wagmi 和 RainbowKit
    - 配置支持的钱包列表（MetaMask、Coinbase、Trust、OKX、TokenPocket）
    - 配置支持的链（Ethereum、BSC、Polygon、Arbitrum、Optimism、Avalanche）
    - 配置 WalletConnect 项目ID
    - _Requirements: 2.1, 2.2, 6.1_

  - [x] 3.2 实现钱包检测功能
    - 实现 detectWallets() 函数检测已安装钱包
    - 返回钱包信息列表（名称、图标、安装状态、下载链接）
    - _Requirements: 2.4, 2.5_

  - [x] 3.3 编写钱包检测一致性属性测试
    - **Property 3: Wallet Detection Consistency**
    - **Validates: Requirements 2.4**

  - [x] 3.4 实现 WalletConnector 核心类
    - 实现 connect() 方法连接指定钱包
    - 实现 disconnect() 方法断开连接
    - 实现 switchChain() 方法切换网络
    - 实现账户和链变更监听
    - _Requirements: 3.1, 6.4_

  - [x] 3.5 编写连接地址获取属性测试
    - **Property 4: Connection Address Retrieval**
    - **Validates: Requirements 3.2**

- [x] 4. Checkpoint - 确保钱包连接功能正常
  - 运行所有测试，确保通过
  - 如有问题请询问用户

- [x] 5. 签名验证模块
  - [x] 5.1 实现 SignatureVerifier 服务
    - 实现 createSignatureRequest() 生成签名请求消息
    - 实现 requestSignature() 请求用户签名
    - 实现 verifySignature() 验证签名有效性
    - _Requirements: 3.3_

  - [x] 5.2 实现签名消息格式
    - 使用 EIP-191 或 EIP-712 格式
    - 包含时间戳、nonce、应用信息
    - _Requirements: 3.3, 7.1_

- [x] 6. 会话管理模块
  - [x] 6.1 实现 SessionManager 服务
    - 实现 createSession() 创建授权会话
    - 实现 getSession() 获取会话信息
    - 实现 validateSession() 验证会话有效性
    - 实现 invalidateSession() 使会话失效
    - _Requirements: 4.1, 4.4, 4.5_

  - [x] 6.2 编写会话数据完整性属性测试
    - **Property 5: Session Data Completeness**
    - **Validates: Requirements 4.1**

  - [x] 6.3 实现会话凭证生成
    - 实现 generateCredential() 生成授权凭证
    - 凭证包含 sessionId、token、过期时间
    - _Requirements: 4.3_

  - [x] 6.4 编写会话凭证往返属性测试
    - **Property 6: Session Credential Round-Trip**
    - **Validates: Requirements 4.3, 5.3**

  - [x] 6.5 编写会话过期属性测试
    - **Property 7: Session Expiration Enforcement**
    - **Validates: Requirements 4.4**

  - [x] 6.6 编写会话失效即时性属性测试
    - **Property 8: Session Invalidation Immediacy**
    - **Validates: Requirements 4.5**

- [x] 7. Checkpoint - 确保会话管理功能正常
  - 运行所有测试，确保通过
  - 如有问题请询问用户

- [x] 8. 网络切换功能
  - [x] 8.1 实现网络切换和会话更新
    - 监听网络切换事件
    - 更新会话中的 chainId
    - _Requirements: 6.4, 6.5_

  - [x] 8.2 编写网络切换会话更新属性测试
    - **Property 9: Network Switch Session Update**
    - **Validates: Requirements 6.4, 6.5**

- [x] 9. 交易工具接口模块
  - [x] 9.1 实现 TradingToolInterface
    - 实现 onAuthorizationComplete() 回调接口
    - 实现 validateCredential() 凭证验证
    - 实现 revokeAuthorization() 撤销授权
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

  - [x] 9.2 编写授权回调触发属性测试
    - **Property 10: Authorization Callback Invocation**
    - **Validates: Requirements 5.2**

- [x] 10. Solana 钱包支持
  - [x] 10.1 集成 @solana/wallet-adapter
    - 配置 Phantom 钱包适配器
    - 实现 Solana 钱包连接逻辑
    - 实现 Solana 签名验证
    - _Requirements: 2.1, 6.2_

- [x] 11. 用户界面实现
  - [x] 11.1 实现钱包选择页面
    - 创建 WalletSelectionPage 组件
    - 显示支持的钱包列表
    - 显示钱包安装状态和下载链接
    - _Requirements: 8.1, 2.5_

  - [x] 11.2 实现连接状态组件
    - 创建 ConnectionStatus 组件
    - 显示连接进度和状态
    - 显示当前网络信息
    - _Requirements: 8.2, 6.3_

  - [x] 11.3 实现授权成功页面
    - 创建 AuthorizationSuccessPage 组件
    - 显示成功信息和后续操作指引
    - _Requirements: 8.3_

  - [x] 11.4 实现响应式布局和国际化
    - 配置 Tailwind CSS 响应式样式
    - 配置 i18next 中英文支持
    - _Requirements: 8.4, 8.5_

- [x] 12. 错误处理和边界情况
  - [x] 12.1 实现统一错误处理
    - 创建 ErrorHandler 类
    - 实现各类错误的处理逻辑
    - 实现错误提示组件
    - _Requirements: 3.4, 3.5, 1.3_

- [x] 13. Final Checkpoint - 完整功能验证
  - 运行所有测试，确保通过
  - 验证端到端授权流程
  - 如有问题请询问用户

## Notes

- 每个任务都引用了具体的需求条款以便追溯
- 属性测试使用 fast-check 库，每个测试运行至少100次迭代
- Checkpoint 任务用于阶段性验证
