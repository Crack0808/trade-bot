// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import "../src/TradingBotContract.sol";
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

// Mock ERC20 token for testing
contract MockERC20 is ERC20 {
    constructor(string memory name, string memory symbol) ERC20(name, symbol) {}

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

// Mock Uniswap Router for testing
contract MockUniswapRouter {
    function swapExactTokensForTokens(
        uint256 amountIn,
        uint256 amountOutMin,
        address[] calldata path,
        address to,
        uint256 /* deadline */
    ) external returns (uint256[] memory amounts) {
        // Transfer input token from sender
        IERC20(path[0]).transferFrom(msg.sender, address(this), amountIn);
        
        // Calculate output (1:1 ratio for simplicity)
        uint256 amountOut = amountIn;
        
        // Mint output token to recipient
        MockERC20(path[1]).mint(to, amountOut);
        
        amounts = new uint256[](2);
        amounts[0] = amountIn;
        amounts[1] = amountOut;
        
        return amounts;
    }

    function getAmountsOut(
        uint256 amountIn,
        address[] calldata /* path */
    ) external pure returns (uint256[] memory amounts) {
        amounts = new uint256[](2);
        amounts[0] = amountIn;
        amounts[1] = amountIn; // 1:1 ratio
        return amounts;
    }
}


contract TradingBotContractTest is Test {
    TradingBotContract public tradingBot;
    MockERC20 public tokenA;
    MockERC20 public tokenB;
    MockUniswapRouter public router;

    address public owner = address(1);
    address public operator = address(2);
    address public user = address(3);
    address public attacker = address(4);

    uint256 constant INITIAL_BALANCE = 1000 ether;
    uint256 constant DAILY_LIMIT = 100 ether;

    function setUp() public {
        vm.startPrank(owner);
        
        // Deploy contracts
        tradingBot = new TradingBotContract(owner);
        tokenA = new MockERC20("Token A", "TKA");
        tokenB = new MockERC20("Token B", "TKB");
        router = new MockUniswapRouter();

        // Setup operator
        tradingBot.setOperator(operator);
        
        // Add router to whitelist
        tradingBot.addRouter(address(router));
        
        vm.stopPrank();

        // Setup user with tokens
        tokenA.mint(user, INITIAL_BALANCE);
        
        // User approves trading bot
        vm.prank(user);
        tokenA.approve(address(tradingBot), INITIAL_BALANCE);
        
        // User sets daily limit
        vm.prank(user);
        tradingBot.setDailyLimit(address(tokenA), DAILY_LIMIT);
    }

    // ============ Basic Tests ============

    function test_SetDailyLimit() public {
        vm.prank(user);
        tradingBot.setDailyLimit(address(tokenA), 200 ether);
        
        assertEq(tradingBot.getDailyLimit(user, address(tokenA)), 200 ether);
    }

    function test_RevokeAuthorization() public {
        vm.prank(user);
        tradingBot.revokeAuthorization(address(tokenA));
        
        assertTrue(tradingBot.isRevoked(user, address(tokenA)));
    }


    function test_ExecuteTrade() public {
        uint256 tradeAmount = 10 ether;
        
        vm.prank(operator);
        uint256 amountOut = tradingBot.executeTrade(
            user,
            address(tokenA),
            address(tokenB),
            tradeAmount,
            tradeAmount, // minAmountOut
            address(router)
        );
        
        assertEq(amountOut, tradeAmount);
        assertEq(tokenB.balanceOf(user), tradeAmount);
        assertEq(tradingBot.getDailyUsage(user, address(tokenA)), tradeAmount);
    }

    // ============ Property 1: Daily Limit Enforcement ============

    function testFuzz_DailyLimitEnforcement(uint256 amount) public {
        // Bound amount to reasonable values
        amount = bound(amount, 1, INITIAL_BALANCE);
        
        // If amount exceeds daily limit, trade should fail
        if (amount > DAILY_LIMIT) {
            vm.prank(operator);
            vm.expectRevert(TradingBotContract.DailyLimitExceeded.selector);
            tradingBot.executeTrade(
                user,
                address(tokenA),
                address(tokenB),
                amount,
                0,
                address(router)
            );
        } else {
            vm.prank(operator);
            tradingBot.executeTrade(
                user,
                address(tokenA),
                address(tokenB),
                amount,
                0,
                address(router)
            );
            
            // Verify daily usage is updated
            assertEq(tradingBot.getDailyUsage(user, address(tokenA)), amount);
        }
    }

    function testFuzz_CumulativeDailyLimit(uint256 amount1, uint256 amount2) public {
        amount1 = bound(amount1, 1, DAILY_LIMIT / 2);
        amount2 = bound(amount2, 1, DAILY_LIMIT);
        
        // First trade should succeed
        vm.prank(operator);
        tradingBot.executeTrade(user, address(tokenA), address(tokenB), amount1, 0, address(router));
        
        // Second trade should fail if cumulative exceeds limit
        if (amount1 + amount2 > DAILY_LIMIT) {
            vm.prank(operator);
            vm.expectRevert(TradingBotContract.DailyLimitExceeded.selector);
            tradingBot.executeTrade(user, address(tokenA), address(tokenB), amount2, 0, address(router));
        }
    }


    // ============ Property 2: Authorization Revocation Immediacy ============

    function testFuzz_RevocationImmediacy(uint256 amount) public {
        amount = bound(amount, 1, DAILY_LIMIT);
        
        // Revoke authorization
        vm.prank(user);
        tradingBot.revokeAuthorization(address(tokenA));
        
        // Any trade should fail immediately
        vm.prank(operator);
        vm.expectRevert(TradingBotContract.AuthorizationRevokedError.selector);
        tradingBot.executeTrade(user, address(tokenA), address(tokenB), amount, 0, address(router));
    }

    function test_ReauthorizeAfterRevoke() public {
        // Revoke
        vm.prank(user);
        tradingBot.revokeAuthorization(address(tokenA));
        
        // Reauthorize
        vm.prank(user);
        tradingBot.reauthorize(address(tokenA));
        
        // Trade should succeed
        vm.prank(operator);
        tradingBot.executeTrade(user, address(tokenA), address(tokenB), 10 ether, 0, address(router));
    }

    // ============ Property 3: Operator-Only Execution ============

    function testFuzz_OperatorOnlyExecution(address caller) public {
        vm.assume(caller != operator);
        vm.assume(caller != address(0));
        
        vm.prank(caller);
        vm.expectRevert(TradingBotContract.Unauthorized.selector);
        tradingBot.executeTrade(user, address(tokenA), address(tokenB), 10 ether, 0, address(router));
    }

    function test_OperatorCanExecute() public {
        vm.prank(operator);
        tradingBot.executeTrade(user, address(tokenA), address(tokenB), 10 ether, 0, address(router));
    }

    // ============ Property 4: Allowance Respect ============

    function testFuzz_AllowanceRespect(uint256 allowance, uint256 tradeAmount) public {
        allowance = bound(allowance, 0, INITIAL_BALANCE);
        tradeAmount = bound(tradeAmount, 1, INITIAL_BALANCE);
        
        // Reset approval
        vm.prank(user);
        tokenA.approve(address(tradingBot), allowance);
        
        // Set high daily limit to not interfere
        vm.prank(user);
        tradingBot.setDailyLimit(address(tokenA), INITIAL_BALANCE);
        
        if (tradeAmount > allowance) {
            vm.prank(operator);
            vm.expectRevert(TradingBotContract.InsufficientAllowance.selector);
            tradingBot.executeTrade(user, address(tokenA), address(tokenB), tradeAmount, 0, address(router));
        }
    }


    // ============ Property 5: Pause Effectiveness ============

    function testFuzz_PauseEffectiveness(uint256 amount) public {
        amount = bound(amount, 1, DAILY_LIMIT);
        
        // Pause contract
        vm.prank(owner);
        tradingBot.pause();
        
        // Any trade should fail
        vm.prank(operator);
        vm.expectRevert(abi.encodeWithSignature("EnforcedPause()"));
        tradingBot.executeTrade(user, address(tokenA), address(tokenB), amount, 0, address(router));
    }

    function test_UnpauseAllowsTrades() public {
        // Pause
        vm.prank(owner);
        tradingBot.pause();
        
        // Unpause
        vm.prank(owner);
        tradingBot.unpause();
        
        // Trade should succeed
        vm.prank(operator);
        tradingBot.executeTrade(user, address(tokenA), address(tokenB), 10 ether, 0, address(router));
    }

    // ============ Access Control Tests ============

    function test_OnlyOwnerCanSetOperator() public {
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", attacker));
        tradingBot.setOperator(attacker);
    }

    function test_OnlyOwnerCanAddRouter() public {
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", attacker));
        tradingBot.addRouter(address(0x123));
    }

    function test_OnlyOwnerCanPause() public {
        vm.prank(attacker);
        vm.expectRevert(abi.encodeWithSignature("OwnableUnauthorizedAccount(address)", attacker));
        tradingBot.pause();
    }

    // ============ Router Whitelist Tests ============

    function test_InvalidRouterRejected() public {
        address invalidRouter = address(0x999);
        
        vm.prank(operator);
        vm.expectRevert(TradingBotContract.InvalidRouter.selector);
        tradingBot.executeTrade(user, address(tokenA), address(tokenB), 10 ether, 0, invalidRouter);
    }

    function test_RemoveRouter() public {
        vm.prank(owner);
        tradingBot.removeRouter(address(router));
        
        vm.prank(operator);
        vm.expectRevert(TradingBotContract.InvalidRouter.selector);
        tradingBot.executeTrade(user, address(tokenA), address(tokenB), 10 ether, 0, address(router));
    }

    // ============ View Functions Tests ============

    function test_GetRemainingDailyLimit() public {
        uint256 tradeAmount = 30 ether;
        
        vm.prank(operator);
        tradingBot.executeTrade(user, address(tokenA), address(tokenB), tradeAmount, 0, address(router));
        
        uint256 remaining = tradingBot.getRemainingDailyLimit(user, address(tokenA));
        assertEq(remaining, DAILY_LIMIT - tradeAmount);
    }

    function test_NoLimitReturnsMaxUint() public {
        // User without daily limit set
        address newUser = address(5);
        tokenA.mint(newUser, INITIAL_BALANCE);
        
        uint256 remaining = tradingBot.getRemainingDailyLimit(newUser, address(tokenA));
        assertEq(remaining, type(uint256).max);
    }
}
