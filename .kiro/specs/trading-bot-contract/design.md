# Design Document: Trading Bot Contract

## Overview

交易机器人智能合约系统，使用 Solidity 开发，部署在 EVM 兼容链上。合约允许用户授权交易机器人在设定限额内自动执行代币交易。

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Frontend (React)                        │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ Approve UI  │  │ Settings UI │  │ Dashboard UI        │  │
│  └──────┬──────┘  └──────┬──────┘  └──────────┬──────────┘  │
└─────────┼────────────────┼────────────────────┼─────────────┘
          │                │                    │
          ▼                ▼                    ▼
┌─────────────────────────────────────────────────────────────┐
│                   TradingBotContract                         │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ Authorization│  │ Trade       │  │ Query               │  │
│  │ Module      │  │ Executor    │  │ Module              │  │
│  └──────┬──────┘  └──────┬──────┘  └───────────────────┬─┘  │
│         │                │                             │     │
│         ▼                ▼                             │     │
│  ┌─────────────────────────────────────────────────┐  │     │
│  │              Storage (Mappings)                  │  │     │
│  │  userAllowances, dailyLimits, dailyUsage        │◄─┘     │
│  └─────────────────────────────────────────────────┘        │
└─────────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────┐
│                    External Contracts                        │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │ ERC-20      │  │ Uniswap     │  │ Other DEX           │  │
│  │ Tokens      │  │ Router      │  │ Routers             │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```


## Components and Interfaces

### TradingBotContract

主合约，继承 OpenZeppelin 的安全模块。

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

interface ITradingBotContract {
    // 用户设置每日限额
    function setDailyLimit(address token, uint256 limit) external;
    
    // 用户撤销授权
    function revokeAuthorization(address token) external;
    
    // Operator 执行交易
    function executeTrade(
        address user,
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 minAmountOut,
        address dexRouter
    ) external returns (uint256 amountOut);
    
    // 查询接口
    function getUserAllowance(address user, address token) external view returns (uint256);
    function getDailyLimit(address user, address token) external view returns (uint256);
    function getDailyUsage(address user, address token) external view returns (uint256);
    function getRemainingDailyLimit(address user, address token) external view returns (uint256);
    
    // 事件
    event DailyLimitSet(address indexed user, address indexed token, uint256 limit);
    event AuthorizationRevoked(address indexed user, address indexed token);
    event TradeExecuted(
        address indexed user,
        address indexed tokenIn,
        address indexed tokenOut,
        uint256 amountIn,
        uint256 amountOut,
        uint256 timestamp
    );
}
```

### IUniswapV2Router

Uniswap V2 Router 接口。

```solidity
interface IUniswapV2Router {
    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 deadline
    ) external returns (uint256[] memory amounts);
    
    function getAmountsOut(
        uint256 amountIn,
        address[] calldata path
    ) external view returns (uint256[] memory amounts);
}
```


## Data Models

### Storage Variables

```solidity
// 合约所有者
address public owner;

// 交易执行者（机器人后端地址）
address public operator;

// 用户每日限额: user => token => limit
mapping(address => mapping(address => uint256)) public dailyLimits;

// 用户每日已使用额度: user => token => day => usage
mapping(address => mapping(address => mapping(uint256 => uint256))) public dailyUsage;

// 用户是否已撤销授权: user => token => revoked
mapping(address => mapping(address => bool)) public revoked;

// 支持的 DEX Router 白名单
mapping(address => bool) public allowedRouters;

// 合约暂停状态
bool public paused;
```

### Helper Functions

```solidity
// 获取当前日期（UTC 0点为界）
function getCurrentDay() internal view returns (uint256) {
    return block.timestamp / 1 days;
}

// 检查用户授权是否有效
function isAuthorized(address user, address token, uint256 amount) internal view returns (bool) {
    if (revoked[user][token]) return false;
    
    uint256 allowance = IERC20(token).allowance(user, address(this));
    if (allowance < amount) return false;
    
    uint256 currentDay = getCurrentDay();
    uint256 used = dailyUsage[user][token][currentDay];
    uint256 limit = dailyLimits[user][token];
    
    if (limit > 0 && used + amount > limit) return false;
    
    return true;
}
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system.*

### Property 1: Daily Limit Enforcement
*For any* user and token, the total daily usage SHALL never exceed the set daily limit.
**Validates: Requirements 1.2, 2.2**

### Property 2: Authorization Revocation Immediacy
*For any* user who revokes authorization, all subsequent trade attempts SHALL fail immediately.
**Validates: Requirements 1.3**

### Property 3: Operator-Only Execution
*For any* trade execution call, only the designated operator address SHALL be able to execute.
**Validates: Requirements 3.1**

### Property 4: Allowance Respect
*For any* trade, the amount SHALL not exceed the user's ERC-20 allowance to the contract.
**Validates: Requirements 2.3**

### Property 5: Pause Effectiveness
*For any* trade execution when contract is paused, the transaction SHALL revert.
**Validates: Requirements 3.4**


## Error Handling

| Error | Condition | Response |
|-------|-----------|----------|
| `Unauthorized` | Caller is not operator | Revert transaction |
| `ContractPaused` | Contract is paused | Revert transaction |
| `InsufficientAllowance` | User allowance < amount | Revert transaction |
| `DailyLimitExceeded` | Daily usage + amount > limit | Revert transaction |
| `AuthorizationRevoked` | User has revoked authorization | Revert transaction |
| `InvalidRouter` | DEX router not in whitelist | Revert transaction |
| `SlippageExceeded` | Output amount < minAmountOut | Revert transaction |

## Testing Strategy

### Unit Tests
- Test setDailyLimit with various values
- Test revokeAuthorization functionality
- Test access control (only operator can execute)
- Test pause/unpause functionality

### Property-Based Tests (Foundry Fuzz)
- Property 1: Fuzz test daily limit enforcement
- Property 2: Fuzz test revocation immediacy
- Property 3: Fuzz test operator-only access
- Property 4: Fuzz test allowance respect
- Property 5: Fuzz test pause effectiveness

### Integration Tests
- Test actual Uniswap swap execution
- Test multi-token scenarios
- Test day boundary transitions

## Security Considerations

1. **Reentrancy Protection**: Use OpenZeppelin's ReentrancyGuard
2. **Access Control**: Strict operator-only execution
3. **Allowance Check**: Always verify ERC-20 allowance before transfer
4. **Router Whitelist**: Only allow trusted DEX routers
5. **Emergency Pause**: Owner can pause all operations
6. **No ETH Handling**: Contract does not accept ETH to reduce attack surface