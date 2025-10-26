# ShibMeme 代币合约操作指南

## 概述

ShibMeme 是一个基于以太坊的 SHIB 风格 Meme 代币合约，具有以下核心功能：

- **代币税功能**：对每笔交易征收税费，支持多种分配方式
- **流动性池集成**：支持添加和移除流动性
- **交易限制功能**：防止恶意操纵市场的多种限制机制
- **黑名单/白名单**：灵活的地址管理功能

## 合约特性

### 基本参数
- **代币名称**：ShibMeme Token
- **代币符号**：SHIBMEME
- **最大供应量**：1,000,000,000,000 SHIBMEME (1万亿代币)
- **小数位数**：18
- **初始税率**：5%
- **单笔交易限额**：100亿 SHIBMEME
- **每日交易次数限制**：10次

### 税费分配
- **流动性池**：30%
- **销毁**：20%
- **国库**：50%

## 部署指南

### 1. 环境准备

确保已安装以下依赖：
```bash
npm install hardhat @nomicfoundation/hardhat-toolbox @openzeppelin/contracts
```

### 2. 部署合约

```bash
# 编译合约
npx hardhat compile

# 部署到本地网络
npx hardhat run scripts/deploy-shibmeme.js --network localhost

# 部署到测试网（如 Sepolia）
npx hardhat run scripts/deploy-shibmeme.js --network sepolia
```

### 3. 部署参数

部署时需要提供以下参数：
- `taxRecipient`：税费接收地址
- `liquidityToken`：流动性代币地址（如 WETH）

## 使用指南

### 1. 基本代币操作

#### 转账代币
```javascript
// 普通转账（会征收税费）
await shibMeme.transfer(recipientAddress, amount);

// 查看余额
const balance = await shibMeme.balanceOf(userAddress);
```

#### 授权转账
```javascript
// 授权
await shibMeme.approve(spenderAddress, amount);

// 从授权地址转账
await shibMeme.transferFrom(fromAddress, toAddress, amount);
```

### 2. 税费管理

#### 查看当前税率
```javascript
const taxRate = await shibMeme.taxRate(); // 返回基点值（500 = 5%）
```

#### 更新税率（仅所有者）
```javascript
// 设置税率为 3%
await shibMeme.setTaxRate(300);
```

#### 更新税费接收地址（仅所有者）
```javascript
await shibMeme.setTaxRecipient(newTaxRecipientAddress);
```

#### 更新税费分配比例（仅所有者）
```javascript
// 设置分配比例：流动性池40%，销毁30%，国库30%
await shibMeme.setTaxDistribution(4000, 3000, 3000);
```

#### 启用/禁用交易税（仅所有者）
```javascript
// 禁用交易税
await shibMeme.setTaxEnabled(false);

// 启用交易税
await shibMeme.setTaxEnabled(true);
```

### 3. 交易限制管理

#### 查看交易限制设置
```javascript
const contractInfo = await shibMeme.getContractInfo();
console.log("单笔交易限额:", contractInfo[5]);
console.log("每日交易次数限制:", contractInfo[6]);
console.log("交易限制是否启用:", contractInfo[7]);
```

#### 更新单笔交易限额（仅所有者）
```javascript
// 设置单笔交易限额为 50亿代币
await shibMeme.setMaxTransactionAmount(ethers.parseEther("50000000000"));
```

#### 更新每日交易次数限制（仅所有者）
```javascript
// 设置每日交易次数限制为 20次
await shibMeme.setDailyTransactionLimit(20);
```

#### 启用/禁用交易限制（仅所有者）
```javascript
// 禁用交易限制
await shibMeme.setTradingLimitsEnabled(false);

// 启用交易限制
await shibMeme.setTradingLimitsEnabled(true);
```

#### 查看用户剩余交易次数
```javascript
const remaining = await shibMeme.getRemainingTransactions(userAddress);
console.log("剩余交易次数:", remaining);
```

### 4. 黑名单和白名单管理

#### 添加/移除黑名单（仅所有者）
```javascript
// 添加黑名单
await shibMeme.setBlacklisted(userAddress, true);

// 移除黑名单
await shibMeme.setBlacklisted(userAddress, false);
```

#### 添加/移除白名单（仅所有者）
```javascript
// 添加白名单（不受交易限制）
await shibMeme.setWhitelisted(userAddress, true);

// 移除白名单
await shibMeme.setWhitelisted(userAddress, false);
```

### 5. 流动性池管理

#### 设置流动性池地址（仅所有者）
```javascript
await shibMeme.setLiquidityPool(liquidityPoolAddress);
```

#### 添加流动性（仅所有者）
```javascript
// 需要先授权流动性代币
await liquidityToken.approve(shibMemeAddress, liquidityTokenAmount);

// 添加流动性
await shibMeme.addLiquidity(tokenAmount, liquidityTokenAmount);
```

#### 移除流动性（仅所有者）
```javascript
// 移除流动性
await shibMeme.removeLiquidity(tokenAmount, liquidityTokenAmount);
```

## 高级功能

### 1. 批量操作

#### 批量转账（需要自定义实现）
```javascript
async function batchTransfer(recipients, amounts) {
    for (let i = 0; i < recipients.length; i++) {
        await shibMeme.transfer(recipients[i], amounts[i]);
    }
}
```

### 2. 事件监听

#### 监听转账事件
```javascript
shibMeme.on("Transfer", (from, to, amount) => {
    console.log(`转账: ${from} -> ${to}, 金额: ${amount}`);
});
```

#### 监听税费更新事件
```javascript
shibMeme.on("TaxRateUpdated", (oldRate, newRate) => {
    console.log(`税率更新: ${oldRate} -> ${newRate}`);
});
```

### 3. 查询功能

#### 获取完整合约信息
```javascript
const info = await shibMeme.getContractInfo();
console.log("合约信息:", {
    maxSupply: info[0],
    totalSupply: info[1],
    taxRate: info[2],
    taxRecipient: info[3],
    liquidityPool: info[4],
    maxTransactionAmount: info[5],
    dailyTransactionLimit: info[6],
    tradingLimitsEnabled: info[7],
    taxEnabled: info[8]
});
```

#### 获取税费分配信息
```javascript
const distribution = await shibMeme.getTaxDistribution();
console.log("税费分配:", {
    liquidityPool: distribution[0] / 100 + "%",
    burn: distribution[1] / 100 + "%",
    treasury: distribution[2] / 100 + "%"
});
```

## 安全注意事项

### 1. 权限管理
- 只有合约所有者可以修改关键参数
- 建议使用多签钱包作为所有者地址
- 定期检查权限设置

### 2. 交易安全
- 在发送交易前检查余额是否充足
- 注意税费对实际到账金额的影响
- 遵守交易限制规则

### 3. 地址管理
- 定期检查黑名单和白名单设置
- 确保税费接收地址正确
- 验证流动性池地址的有效性

## 常见问题

### Q1: 为什么我的转账被拒绝了？
A: 可能的原因：
- 余额不足
- 地址在黑名单中
- 超过单笔交易限额
- 超过每日交易次数限制

### Q2: 如何计算实际到账金额？
A: 实际到账金额 = 转账金额 - (转账金额 × 税率)

### Q3: 如何查看我的交易历史？
A: 可以通过区块链浏览器或事件监听来查看交易历史。

### Q4: 税费是如何分配的？
A: 税费按照设定的比例分配给：
- 流动性池（增加流动性）
- 销毁（减少总供应量）
- 国库（用于项目发展）

### Q5: 如何成为白名单用户？
A: 只有合约所有者可以将地址加入白名单，请联系项目方。

## 技术支持

如果您在使用过程中遇到问题，请：

1. 检查本操作指南
2. 查看合约代码注释
3. 运行测试用例验证功能
4. 联系技术支持团队

## 版本信息

- **合约版本**：v1.0.0
- **Solidity 版本**：^0.8.28
- **OpenZeppelin 版本**：^5.4.0
- **最后更新**：2024年

---

**免责声明**：本操作指南仅供参考，使用前请仔细阅读合约代码并理解相关风险。投资有风险，请谨慎操作。
