// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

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

contract TradingBotContract is Ownable, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // Operator address (trading bot backend)
    address public operator;

    // User daily limits: user => token => limit
    mapping(address => mapping(address => uint256)) public dailyLimits;

    // User daily usage: user => token => day => usage
    mapping(address => mapping(address => mapping(uint256 => uint256))) public dailyUsage;

    // User revocation status: user => token => revoked
    mapping(address => mapping(address => bool)) public revoked;

    // Allowed DEX routers whitelist
    mapping(address => bool) public allowedRouters;


    // Events
    event DailyLimitSet(address indexed user, address indexed token, uint256 limit);
    event AuthorizationRevoked(address indexed user, address indexed token);
    event OperatorUpdated(address indexed oldOperator, address indexed newOperator);
    event RouterAdded(address indexed router);
    event RouterRemoved(address indexed router);
    event TradeExecuted(
        address indexed user,
        address indexed tokenIn,
        address indexed tokenOut,
        uint256 amountIn,
        uint256 amountOut,
        uint256 timestamp
    );

    // Custom errors
    error Unauthorized();
    error ContractPaused();
    error InsufficientAllowance();
    error DailyLimitExceeded();
    error AuthorizationRevokedError();
    error InvalidRouter();
    error InvalidAddress();
    error SlippageExceeded();

    constructor(address initialOwner) Ownable(initialOwner) {
        operator = initialOwner;
    }

    // Modifiers
    modifier onlyOperator() {
        if (msg.sender != operator) revert Unauthorized();
        _;
    }

    // ============ User Functions ============

    /// @notice Set daily trading limit for a token
    /// @param token The token address
    /// @param limit The daily limit amount
    function setDailyLimit(address token, uint256 limit) external {
        dailyLimits[msg.sender][token] = limit;
        emit DailyLimitSet(msg.sender, token, limit);
    }


    /// @notice Revoke authorization for a token
    /// @param token The token address
    function revokeAuthorization(address token) external {
        revoked[msg.sender][token] = true;
        emit AuthorizationRevoked(msg.sender, token);
    }

    /// @notice Re-authorize a previously revoked token
    /// @param token The token address
    function reauthorize(address token) external {
        revoked[msg.sender][token] = false;
    }

    // ============ Operator Functions ============

    /// @notice Execute a trade on behalf of a user
    /// @param user The user address
    /// @param tokenIn The input token address
    /// @param tokenOut The output token address
    /// @param amountIn The input amount
    /// @param minAmountOut The minimum output amount (slippage protection)
    /// @param dexRouter The DEX router address
    /// @return amountOut The actual output amount
    function executeTrade(
        address user,
        address tokenIn,
        address tokenOut,
        uint256 amountIn,
        uint256 minAmountOut,
        address dexRouter
    ) external onlyOperator whenNotPaused nonReentrant returns (uint256 amountOut) {
        // Check authorization
        if (revoked[user][tokenIn]) revert AuthorizationRevokedError();
        
        // Check allowance
        uint256 allowance = IERC20(tokenIn).allowance(user, address(this));
        if (allowance < amountIn) revert InsufficientAllowance();
        
        // Check daily limit
        uint256 currentDay = getCurrentDay();
        uint256 limit = dailyLimits[user][tokenIn];
        uint256 used = dailyUsage[user][tokenIn][currentDay];
        
        if (limit > 0 && used + amountIn > limit) revert DailyLimitExceeded();
        
        // Check router whitelist
        if (!allowedRouters[dexRouter]) revert InvalidRouter();

        
        // Transfer tokens from user to this contract
        IERC20(tokenIn).safeTransferFrom(user, address(this), amountIn);
        
        // Approve router to spend tokens
        IERC20(tokenIn).approve(dexRouter, amountIn);
        
        // Execute swap
        address[] memory path = new address[](2);
        path[0] = tokenIn;
        path[1] = tokenOut;
        
        uint256[] memory amounts = IUniswapV2Router(dexRouter).swapExactTokensForTokens(
            amountIn,
            minAmountOut,
            path,
            user,
            block.timestamp + 300 // 5 minutes deadline
        );
        
        amountOut = amounts[amounts.length - 1];
        
        // Check slippage
        if (amountOut < minAmountOut) revert SlippageExceeded();
        
        // Update daily usage
        dailyUsage[user][tokenIn][currentDay] = used + amountIn;
        
        emit TradeExecuted(user, tokenIn, tokenOut, amountIn, amountOut, block.timestamp);
        
        return amountOut;
    }

    // ============ Owner Functions ============

    /// @notice Set the operator address
    /// @param newOperator The new operator address
    function setOperator(address newOperator) external onlyOwner {
        if (newOperator == address(0)) revert InvalidAddress();
        address oldOperator = operator;
        operator = newOperator;
        emit OperatorUpdated(oldOperator, newOperator);
    }


    /// @notice Add a router to the whitelist
    /// @param router The router address
    function addRouter(address router) external onlyOwner {
        if (router == address(0)) revert InvalidAddress();
        allowedRouters[router] = true;
        emit RouterAdded(router);
    }

    /// @notice Remove a router from the whitelist
    /// @param router The router address
    function removeRouter(address router) external onlyOwner {
        allowedRouters[router] = false;
        emit RouterRemoved(router);
    }

    /// @notice Pause the contract
    function pause() external onlyOwner {
        _pause();
    }

    /// @notice Unpause the contract
    function unpause() external onlyOwner {
        _unpause();
    }

    // ============ View Functions ============

    /// @notice Get user's allowance for a token
    function getUserAllowance(address user, address token) external view returns (uint256) {
        return IERC20(token).allowance(user, address(this));
    }

    /// @notice Get user's daily limit for a token
    function getDailyLimit(address user, address token) external view returns (uint256) {
        return dailyLimits[user][token];
    }

    /// @notice Get user's daily usage for a token
    function getDailyUsage(address user, address token) external view returns (uint256) {
        return dailyUsage[user][token][getCurrentDay()];
    }

    /// @notice Get user's remaining daily limit for a token
    function getRemainingDailyLimit(address user, address token) external view returns (uint256) {
        uint256 limit = dailyLimits[user][token];
        if (limit == 0) return type(uint256).max; // No limit set
        
        uint256 used = dailyUsage[user][token][getCurrentDay()];
        if (used >= limit) return 0;
        return limit - used;
    }

    /// @notice Check if user has revoked authorization for a token
    function isRevoked(address user, address token) external view returns (bool) {
        return revoked[user][token];
    }

    // ============ Internal Functions ============

    /// @notice Get current day (UTC 0:00 as boundary)
    function getCurrentDay() internal view returns (uint256) {
        return block.timestamp / 1 days;
    }
}
