# ShibMeme Token Contract

这是一个基于以太坊的 SHIB 风格 Meme 代币合约项目，使用 Solidity 开发，具有完整的代币税、流动性池集成和交易限制功能。

## 项目特性

### 🚀 核心功能
- **代币税功能**：实现交易税机制，对每笔代币交易征收一定比例的税费
- **流动性池集成**：支持用户向流动性池添加和移除流动性
- **交易限制功能**：设置合理的交易限制，防止恶意操纵市场
- **黑名单/白名单**：灵活的地址管理功能

### 📊 代币参数
- **代币名称**：ShibMeme Token
- **代币符号**：SHIBMEME
- **最大供应量**：1,000,000,000,000 SHIBMEME (1万亿代币)
- **初始税率**：5%
- **单笔交易限额**：100亿 SHIBMEME
- **每日交易次数限制**：10次

### 💰 税费分配
- **流动性池**：30%
- **销毁**：20%
- **国库**：50%

## 快速开始

### 安装依赖
```bash
npm install
```

### 编译合约
```bash
npx hardhat compile
```

### 运行测试
```bash
npx hardhat test
```

### 部署合约
```bash
# 部署到本地网络
npx hardhat run scripts/deploy-shibmeme.js --network localhost

# 使用 Ignition 部署
npx hardhat ignition deploy ./ignition/modules/ShibMeme.js
```

## 项目结构

```
contracts/
├── ShibMeme.sol          # 主合约文件
├── Lock.sol             # 示例合约
└── Meme.sol             # 原始示例合约

scripts/
└── deploy-shibmeme.js   # 部署脚本

test/
├── ShibMeme.js          # 主合约测试
└── Lock.js              # 示例测试

ignition/modules/
├── ShibMeme.js          # Ignition 部署模块
└── Lock.js              # 示例部署模块

SHIBMEME_操作指南.md      # 详细操作指南
```

## 主要功能说明

### 1. 代币税功能
- 可配置的交易税率（最高20%）
- 灵活的税费分配机制
- 支持启用/禁用交易税

### 2. 流动性池集成
- 支持添加和移除流动性
- 与主流 DEX 兼容
- 自动税费分配到流动性池

### 3. 交易限制功能
- 单笔交易金额限制
- 每日交易次数限制
- 可配置的限制参数

### 4. 地址管理
- 黑名单功能（禁止交易）
- 白名单功能（免除限制）
- 灵活的权限管理

## 安全特性

- ✅ 重入攻击保护
- ✅ 整数溢出保护
- ✅ 权限控制
- ✅ 输入验证
- ✅ 事件日志记录

## 技术栈

- **Solidity**: ^0.8.28
- **Hardhat**: ^2.26.3
- **OpenZeppelin**: ^5.4.0
- **Chai**: 测试框架

## 使用指南

详细的使用说明请参考 [SHIBMEME_操作指南.md](./SHIBMEME_操作指南.md)

## 测试

运行所有测试：
```bash
npx hardhat test
```

运行特定测试：
```bash
npx hardhat test test/ShibMeme.js
```

## 部署

### 本地部署
```bash
npx hardhat node
npx hardhat run scripts/deploy-shibmeme.js --network localhost
```

### 测试网部署
```bash
npx hardhat run scripts/deploy-shibmeme.js --network sepolia
```

## 贡献

欢迎提交 Issue 和 Pull Request！

## 许可证

MIT License

## 免责声明

本项目仅供学习和研究使用，投资有风险，请谨慎操作。
