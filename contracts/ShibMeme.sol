// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title ShibMeme
 * @dev SHIB风格的Meme代币合约，包含交易税、流动性池集成、交易限制等功能
 * @author hss
 */
contract ShibMeme is ERC20, Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ============ 状态变量 ============
    
    /// @dev 最大供应量：1万亿代币 (1,000,000,000,000 * 10^18)
    uint256 public constant MAX_SUPPLY = 1_000_000_000_000 * 10**18;
    
    /// @dev 交易税率（基点，10000 = 100%）
    uint256 public taxRate = 500; // 5%
    
    /// @dev 税费接收地址
    address public taxRecipient;
    
    /// @dev 流动性池地址
    address public liquidityPool;
    
    /// @dev 单笔交易最大限额（代币数量）
    uint256 public maxTransactionAmount = 10_000_000_000 * 10**18; // 100亿代币
    
    /// @dev 每日交易次数限制
    uint256 public dailyTransactionLimit = 10;
    
    /// @dev 是否启用交易限制
    bool public tradingLimitsEnabled = true;
    
    /// @dev 是否启用交易税
    bool public taxEnabled = true;
    
    /// @dev 防止递归调用的标志
    bool private _inTaxDistribution = false;
    
    /// @dev 用户每日交易次数记录
    mapping(address => uint256) public dailyTransactionCount;
    
    /// @dev 用户每日交易次数重置时间
    mapping(address => uint256) public lastTransactionDate;
    
    /// @dev 黑名单地址
    mapping(address => bool) public blacklisted;
    
    /// @dev 白名单地址（不受交易限制）
    mapping(address => bool) public whitelisted;
    
    /// @dev 流动性池代币地址（通常是WETH或USDC）
    address public liquidityToken;
    
    /// @dev 税费分配比例（基点）
    struct TaxDistribution {
        uint256 liquidityPoolRate;    // 流动性池分配比例
        uint256 burn;            // 销毁比例
        uint256 treasury;        // 国库分配比例
    }
    
    TaxDistribution public taxDistribution = TaxDistribution({
        liquidityPoolRate: 3000,  // 30%
        burn: 2000,          // 20%
        treasury: 5000       // 50%
    });
    
    // ============ 事件 ============
    
    event TaxRateUpdated(uint256 oldRate, uint256 newRate);
    event TaxRecipientUpdated(address oldRecipient, address newRecipient);
    event LiquidityPoolUpdated(address oldPool, address newPool);
    event TradingLimitsUpdated(bool enabled);
    event TaxEnabledUpdated(bool enabled);
    event MaxTransactionAmountUpdated(uint256 oldAmount, uint256 newAmount);
    event DailyTransactionLimitUpdated(uint256 oldLimit, uint256 newLimit);
    event AddressBlacklisted(address indexed account, bool blacklisted);
    event AddressWhitelisted(address indexed account, bool whitelisted);
    event LiquidityAdded(uint256 tokenAmount, uint256 liquidityTokenAmount);
    event LiquidityRemoved(uint256 tokenAmount, uint256 liquidityTokenAmount);
    event TaxDistributionUpdated(uint256 liquidityPool, uint256 burn, uint256 treasury);
    
    // ============ 修饰符 ============
    
    /// @dev 检查地址是否在黑名单中
    modifier notBlacklisted(address account) {
        require(!blacklisted[account], "ShibMeme: Address is blacklisted");
        _;
    }
    
    /// @dev 检查交易限制
    modifier tradingLimitsCheck(address from, address to, uint256 amount) {
        // 跳过铸造和销毁操作的交易限制检查
        if (from != address(0) && to != address(0) && tradingLimitsEnabled && !whitelisted[from] && !whitelisted[to]) {
            // 检查单笔交易限额
            require(amount <= maxTransactionAmount, "ShibMeme: Transaction amount exceeds limit");
            
            // 检查每日交易次数限制
            _updateDailyTransactionCount(from);
            _updateDailyTransactionCount(to);
            
            require(dailyTransactionCount[from] <= dailyTransactionLimit, 
                "ShibMeme: Daily transaction limit exceeded for sender");
            require(dailyTransactionCount[to] <= dailyTransactionLimit, 
                "ShibMeme: Daily transaction limit exceeded for recipient");
        }
        _;
    }
    
    // ============ 构造函数 ============
    
    /**
     * @dev 构造函数
     * @param _taxRecipient 税费接收地址
     * @param _liquidityToken 流动性池代币地址
     */
    constructor(
        address _taxRecipient,
        address _liquidityToken
    ) ERC20("ShibMeme Token", "SHIBMEME") Ownable(msg.sender) {
        require(_taxRecipient != address(0), "ShibMeme: Invalid tax recipient");
        require(_liquidityToken != address(0), "ShibMeme: Invalid liquidity token");
        
        taxRecipient = _taxRecipient;
        liquidityToken = _liquidityToken;
        
        // 铸造初始供应量给合约部署者
        _mint(msg.sender, MAX_SUPPLY);
        
        // 将部署者加入白名单
        whitelisted[msg.sender] = true;
    }
    
    // ============ 核心功能 ============
    
    /**
     * @dev 重写转账函数，添加交易税和限制检查
     * @param from 发送方地址
     * @param to 接收方地址
     * @param amount 转账数量
     */
    function _update(
        address from,
        address to,
        uint256 amount
    ) internal override notBlacklisted(from) notBlacklisted(to) tradingLimitsCheck(from, to, amount) {
        if (taxEnabled && !_inTaxDistribution && from != address(0) && to != address(0) && from != owner() && to != owner()) {
            // 计算税费
            uint256 taxAmount = (amount * taxRate) / 10000;
            uint256 transferAmount = amount - taxAmount;
            
            // 先处理税费分配（从发送方扣除税费）
            _inTaxDistribution = true;
            _distributeTax(from, taxAmount);
            _inTaxDistribution = false;
            
            // 然后执行转账（扣除税费后的金额）
            super._update(from, to, transferAmount);
        } else {
            // 无税费转账
            super._update(from, to, amount);
        }
    }
    
    /**
     * @dev 分配税费
     * @param from 发送方地址
     * @param taxAmount 税费金额
     */
    function _distributeTax(address from, uint256 taxAmount) internal {
        // 流动性池分配
        uint256 liquidityAmount = (taxAmount * taxDistribution.liquidityPoolRate) / 10000;
        if (liquidityAmount > 0 && liquidityPool != address(0)) {
            super._update(from, liquidityPool, liquidityAmount);
        }
        
        // 销毁分配
        uint256 burnAmount = (taxAmount * taxDistribution.burn) / 10000;
        if (burnAmount > 0) {
            _burn(from, burnAmount);
        }
        
        // 国库分配
        uint256 treasuryAmount = (taxAmount * taxDistribution.treasury) / 10000;
        if (treasuryAmount > 0) {
            super._update(from, taxRecipient, treasuryAmount);
        }
        
        // 处理剩余税费（由于整数除法可能产生的舍入误差）
        uint256 distributedAmount = liquidityAmount + burnAmount + treasuryAmount;
        if (distributedAmount < taxAmount) {
            uint256 remainingAmount = taxAmount - distributedAmount;
            super._update(from, taxRecipient, remainingAmount);
        }
    }
    
    /**
     * @dev 更新每日交易次数
     * @param account 账户地址
     */
    function _updateDailyTransactionCount(address account) internal {
        uint256 today = block.timestamp / (1 days);
        
        if (lastTransactionDate[account] != today) {
            dailyTransactionCount[account] = 1;
            lastTransactionDate[account] = today;
        } else {
            dailyTransactionCount[account]++;
        }
    }
    
    // ============ 流动性池功能 ============
    
    /**
     * @dev 添加流动性
     * @param tokenAmount 代币数量
     * @param liquidityTokenAmount 流动性代币数量
     */
    function addLiquidity(uint256 tokenAmount, uint256 liquidityTokenAmount) 
        external 
        nonReentrant 
        onlyOwner 
    {
        require(tokenAmount > 0, "ShibMeme: Invalid token amount");
        require(liquidityTokenAmount > 0, "ShibMeme: Invalid liquidity token amount");
        require(liquidityPool != address(0), "ShibMeme: Liquidity pool not set");
        
        // 转账代币到流动性池
        _transfer(msg.sender, liquidityPool, tokenAmount);
        
        // 转账流动性代币到流动性池
        IERC20(liquidityToken).safeTransferFrom(msg.sender, liquidityPool, liquidityTokenAmount);
        
        emit LiquidityAdded(tokenAmount, liquidityTokenAmount);
    }
    
    /**
     * @dev 移除流动性
     * @param tokenAmount 代币数量
     * @param liquidityTokenAmount 流动性代币数量
     */
    function removeLiquidity(uint256 tokenAmount, uint256 liquidityTokenAmount) 
        external 
        nonReentrant 
        onlyOwner 
    {
        require(tokenAmount > 0, "ShibMeme: Invalid token amount");
        require(liquidityTokenAmount > 0, "ShibMeme: Invalid liquidity token amount");
        require(liquidityPool != address(0), "ShibMeme: Liquidity pool not set");
        
        // 从流动性池转账代币
        _transfer(liquidityPool, msg.sender, tokenAmount);
        
        // 从流动性池转账流动性代币
        IERC20(liquidityToken).safeTransferFrom(liquidityPool, msg.sender, liquidityTokenAmount);
        
        emit LiquidityRemoved(tokenAmount, liquidityTokenAmount);
    }
    
    // ============ 管理功能 ============
    
    /**
     * @dev 设置交易税率
     * @param _taxRate 新的税率（基点）
     */
    function setTaxRate(uint256 _taxRate) external onlyOwner {
        require(_taxRate <= 2000, "ShibMeme: Tax rate cannot exceed 20%");
        
        uint256 oldRate = taxRate;
        taxRate = _taxRate;
        
        emit TaxRateUpdated(oldRate, _taxRate);
    }
    
    /**
     * @dev 设置税费接收地址
     * @param _taxRecipient 新的税费接收地址
     */
    function setTaxRecipient(address _taxRecipient) external onlyOwner {
        require(_taxRecipient != address(0), "ShibMeme: Invalid tax recipient");
        
        address oldRecipient = taxRecipient;
        taxRecipient = _taxRecipient;
        
        emit TaxRecipientUpdated(oldRecipient, _taxRecipient);
    }
    
    /**
     * @dev 设置流动性池地址
     * @param _liquidityPool 新的流动性池地址
     */
    function setLiquidityPool(address _liquidityPool) external onlyOwner {
        require(_liquidityPool != address(0), "ShibMeme: Invalid liquidity pool");
        
        address oldPool = liquidityPool;
        liquidityPool = _liquidityPool;
        
        emit LiquidityPoolUpdated(oldPool, _liquidityPool);
    }
    
    /**
     * @dev 设置交易限制开关
     * @param _enabled 是否启用交易限制
     */
    function setTradingLimitsEnabled(bool _enabled) external onlyOwner {
        tradingLimitsEnabled = _enabled;
        emit TradingLimitsUpdated(_enabled);
    }
    
    /**
     * @dev 设置交易税开关
     * @param _enabled 是否启用交易税
     */
    function setTaxEnabled(bool _enabled) external onlyOwner {
        taxEnabled = _enabled;
        emit TaxEnabledUpdated(_enabled);
    }
    
    /**
     * @dev 设置单笔交易最大限额
     * @param _maxAmount 新的最大限额
     */
    function setMaxTransactionAmount(uint256 _maxAmount) external onlyOwner {
        require(_maxAmount > 0, "ShibMeme: Invalid max amount");
        
        uint256 oldAmount = maxTransactionAmount;
        maxTransactionAmount = _maxAmount;
        
        emit MaxTransactionAmountUpdated(oldAmount, _maxAmount);
    }
    
    /**
     * @dev 设置每日交易次数限制
     * @param _limit 新的限制次数
     */
    function setDailyTransactionLimit(uint256 _limit) external onlyOwner {
        require(_limit > 0, "ShibMeme: Invalid limit");
        
        uint256 oldLimit = dailyTransactionLimit;
        dailyTransactionLimit = _limit;
        
        emit DailyTransactionLimitUpdated(oldLimit, _limit);
    }
    
    /**
     * @dev 设置黑名单状态
     * @param account 账户地址
     * @param _blacklisted 是否加入黑名单
     */
    function setBlacklisted(address account, bool _blacklisted) external onlyOwner {
        blacklisted[account] = _blacklisted;
        emit AddressBlacklisted(account, _blacklisted);
    }
    
    /**
     * @dev 设置白名单状态
     * @param account 账户地址
     * @param _whitelisted 是否加入白名单
     */
    function setWhitelisted(address account, bool _whitelisted) external onlyOwner {
        whitelisted[account] = _whitelisted;
        emit AddressWhitelisted(account, _whitelisted);
    }
    
    /**
     * @dev 设置税费分配比例
     * @param _liquidityPoolRate 流动性池分配比例
     * @param _burn 销毁分配比例
     * @param _treasury 国库分配比例
     */
    function setTaxDistribution(
        uint256 _liquidityPoolRate,
        uint256 _burn,
        uint256 _treasury
    ) external onlyOwner {
        require(_liquidityPoolRate + _burn + _treasury == 10000, "ShibMeme: Invalid distribution");
        
        taxDistribution = TaxDistribution({
            liquidityPoolRate: _liquidityPoolRate,
            burn: _burn,
            treasury: _treasury
        });
        
        emit TaxDistributionUpdated(_liquidityPoolRate, _burn, _treasury);
    }
    
    // ============ 查询功能 ============
    
    /**
     * @dev 获取用户今日剩余交易次数
     * @param account 账户地址
     * @return 剩余交易次数
     */
    function getRemainingTransactions(address account) external view returns (uint256) {
        if (whitelisted[account]) {
            return type(uint256).max;
        }
        
        uint256 today = block.timestamp / 1 days;
        if (lastTransactionDate[account] != today) {
            return dailyTransactionLimit;
        }
        
        return dailyTransactionLimit - dailyTransactionCount[account];
    }
    
    /**
     * @dev 获取合约信息
     * @return _maxSupply 最大供应量
     * @return _totalSupply 当前供应量
     * @return _taxRate 交易税率
     * @return _taxRecipient 税费接收地址
     * @return _liquidityPool 流动性池地址
     * @return _maxTransactionAmount 单笔交易限额
     * @return _dailyTransactionLimit 每日交易次数限制
     * @return _tradingLimitsEnabled 交易限制是否启用
     * @return _taxEnabled 交易税是否启用
     */
    function getContractInfo() external view returns (
        uint256 _maxSupply,
        uint256 _totalSupply,
        uint256 _taxRate,
        address _taxRecipient,
        address _liquidityPool,
        uint256 _maxTransactionAmount,
        uint256 _dailyTransactionLimit,
        bool _tradingLimitsEnabled,
        bool _taxEnabled
    ) {
        return (
            MAX_SUPPLY,
            totalSupply(),
            taxRate,
            taxRecipient,
            liquidityPool,
            maxTransactionAmount,
            dailyTransactionLimit,
            tradingLimitsEnabled,
            taxEnabled
        );
    }
    
    /**
     * @dev 获取税费分配信息
     * @return _liquidityPool 流动性池分配比例
     * @return _burn 销毁分配比例
     * @return _treasury 国库分配比例
     */
    function getTaxDistribution() external view returns (
        uint256 _liquidityPool,
        uint256 _burn,
        uint256 _treasury
    ) {
        return (
            taxDistribution.liquidityPoolRate,
            taxDistribution.burn,
            taxDistribution.treasury
        );
    }
}
