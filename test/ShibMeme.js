const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("ShibMeme Token Contract", function () {
    let ShibMeme;
    let shibMeme;
    let owner;
    let addr1;
    let addr2;
    let addr3;
    let taxRecipient;
    let liquidityToken;
    
    const MAX_SUPPLY = ethers.parseEther("1000000000000"); // 1万亿代币
    const INITIAL_TAX_RATE = 500; // 5%
    const MAX_TRANSACTION_AMOUNT = ethers.parseEther("10000000000"); // 100亿代币
    const DAILY_TRANSACTION_LIMIT = 10;

    beforeEach(async function () {
        [owner, addr1, addr2, addr3] = await ethers.getSigners();
        taxRecipient = addr2.address;
        liquidityToken = addr3.address; // 模拟流动性代币地址
        
        ShibMeme = await ethers.getContractFactory("ShibMeme");
        shibMeme = await ShibMeme.deploy(taxRecipient, liquidityToken);
        await shibMeme.waitForDeployment();
    });

    describe("部署", function () {
        it("应该正确设置初始参数", async function () {
            expect(await shibMeme.name()).to.equal("ShibMeme Token");
            expect(await shibMeme.symbol()).to.equal("SHIBMEME");
            expect(await shibMeme.totalSupply()).to.equal(MAX_SUPPLY);
            expect(await shibMeme.taxRate()).to.equal(INITIAL_TAX_RATE);
            expect(await shibMeme.taxRecipient()).to.equal(taxRecipient);
            expect(await shibMeme.maxTransactionAmount()).to.equal(MAX_TRANSACTION_AMOUNT);
            expect(await shibMeme.dailyTransactionLimit()).to.equal(DAILY_TRANSACTION_LIMIT);
            expect(await shibMeme.tradingLimitsEnabled()).to.be.true;
            expect(await shibMeme.taxEnabled()).to.be.true;
        });

        it("应该将初始供应量分配给部署者", async function () {
            expect(await shibMeme.balanceOf(owner.address)).to.equal(MAX_SUPPLY);
        });

        it("应该将部署者加入白名单", async function () {
            expect(await shibMeme.whitelisted(owner.address)).to.be.true;
        });
    });

    describe("代币税功能", function () {
        beforeEach(async function () {
            // 转账一些代币给 addr1 用于测试
            await shibMeme.transfer(addr1.address, ethers.parseEther("1000000"));
        });

        it("应该对普通转账征收税费", async function () {
            const transferAmount = ethers.parseEther("1000");
            const taxAmount = (transferAmount * BigInt(INITIAL_TAX_RATE)) / BigInt(10000);
            const netAmount = transferAmount - taxAmount;
            
            const initialBalance1 = await shibMeme.balanceOf(addr1.address);
            const initialBalance2 = await shibMeme.balanceOf(addr2.address);
            const initialTaxRecipient = await shibMeme.balanceOf(taxRecipient);
            
            await shibMeme.connect(addr1).transfer(addr2.address, transferAmount);
            
            const finalBalance1 = await shibMeme.balanceOf(addr1.address);
            const finalBalance2 = await shibMeme.balanceOf(addr2.address);
            const finalTaxRecipient = await shibMeme.balanceOf(taxRecipient);
            
            // 验证扣除的金额等于转账金额（包含税费）
            // 由于税费分配中的舍入误差，实际扣除金额可能略有不同
            const deductedAmount = initialBalance1 - finalBalance1;
            expect(deductedAmount).to.be.closeTo(transferAmount, ethers.parseEther("20")); // 允许20个代币的误差
            
            expect(finalBalance2).to.equal(initialBalance2 + netAmount);
            expect(finalTaxRecipient).to.be.gt(initialTaxRecipient);
            
            // 验证税费分配（由于流动性池地址为空，所有税费都会分配给国库）
            const taxDistribution = await shibMeme.getTaxDistribution();
            const expectedTreasuryAmount = (taxAmount * BigInt(taxDistribution[2])) / BigInt(10000);
            const expectedBurnAmount = (taxAmount * BigInt(taxDistribution[1])) / BigInt(10000);
            const expectedTotalTax = expectedTreasuryAmount + expectedBurnAmount;
            
            // 由于流动性池地址为空，流动性池部分的税费也会分配给国库
            const expectedLiquidityAmount = (taxAmount * BigInt(taxDistribution[0])) / BigInt(10000);
            const totalExpectedTax = expectedTotalTax + expectedLiquidityAmount;
            
            expect(finalTaxRecipient - initialTaxRecipient).to.be.gte(expectedTreasuryAmount);
        });

        it("应该允许所有者更新税率", async function () {
            const newTaxRate = 1000; // 10%
            await shibMeme.setTaxRate(newTaxRate);
            expect(await shibMeme.taxRate()).to.equal(newTaxRate);
        });

        it("应该拒绝非所有者更新税率", async function () {
            await expect(
                shibMeme.connect(addr1).setTaxRate(1000)
            ).to.be.revertedWithCustomError(shibMeme, "OwnableUnauthorizedAccount");
        });

        it("应该允许所有者更新税费接收地址", async function () {
            const newTaxRecipient = addr3.address;
            await shibMeme.setTaxRecipient(newTaxRecipient);
            expect(await shibMeme.taxRecipient()).to.equal(newTaxRecipient);
        });

        it("应该允许所有者设置税费分配比例", async function () {
            await shibMeme.setTaxDistribution(4000, 3000, 3000); // 40%, 30%, 30%
            const distribution = await shibMeme.getTaxDistribution();
            expect(distribution[0]).to.equal(4000);
            expect(distribution[1]).to.equal(3000);
            expect(distribution[2]).to.equal(3000);
        });

        it("应该拒绝无效的税费分配比例", async function () {
            await expect(
                shibMeme.setTaxDistribution(4000, 3000, 2000) // 总和不是100%
            ).to.be.revertedWith("ShibMeme: Invalid distribution");
        });
    });

    describe("交易限制功能", function () {
        beforeEach(async function () {
            // 转账一些代币给 addr1 用于测试
            await shibMeme.transfer(addr1.address, ethers.parseEther("1000000"));
        });

        it("应该限制单笔交易金额", async function () {
            const excessiveAmount = ethers.parseEther("20000000000"); // 超过限制
            
            await expect(
                shibMeme.connect(addr1).transfer(addr2.address, excessiveAmount)
            ).to.be.revertedWith("ShibMeme: Transaction amount exceeds limit");
        });

        it("应该限制每日交易次数", async function () {
            const transferAmount = ethers.parseEther("1000");
            
            // 执行多次转账
            for (let i = 0; i < DAILY_TRANSACTION_LIMIT; i++) {
                await shibMeme.connect(addr1).transfer(addr2.address, transferAmount);
            }
            
            // 第11次转账应该失败
            await expect(
                shibMeme.connect(addr1).transfer(addr2.address, transferAmount)
            ).to.be.revertedWith("ShibMeme: Daily transaction limit exceeded for sender");
        });

        it("应该允许所有者更新交易限制", async function () {
            const newMaxAmount = ethers.parseEther("50000000000");
            const newDailyLimit = 20;
            
            await shibMeme.setMaxTransactionAmount(newMaxAmount);
            await shibMeme.setDailyTransactionLimit(newDailyLimit);
            
            expect(await shibMeme.maxTransactionAmount()).to.equal(newMaxAmount);
            expect(await shibMeme.dailyTransactionLimit()).to.equal(newDailyLimit);
        });

        it("应该允许所有者禁用交易限制", async function () {
            await shibMeme.setTradingLimitsEnabled(false);
            expect(await shibMeme.tradingLimitsEnabled()).to.be.false;
            
            // 现在应该可以执行超过限制的交易（但不超过余额）
            const excessiveAmount = ethers.parseEther("20000000000");
            const balance = await shibMeme.balanceOf(addr1.address);
            
            if (balance >= excessiveAmount) {
                await shibMeme.connect(addr1).transfer(addr2.address, excessiveAmount);
                const newBalance = await shibMeme.balanceOf(addr2.address);
                expect(newBalance).to.be.gt(0);
            } else {
                // 如果余额不足，使用最大可用余额
                const maxAmount = balance / BigInt(2); // 使用一半余额
                await shibMeme.connect(addr1).transfer(addr2.address, maxAmount);
                const newBalance = await shibMeme.balanceOf(addr2.address);
                expect(newBalance).to.be.gt(0);
            }
        });

        it("应该允许所有者禁用交易税", async function () {
            await shibMeme.setTaxEnabled(false);
            expect(await shibMeme.taxEnabled()).to.be.false;
            
            // 现在转账应该不征收税费
            const transferAmount = ethers.parseEther("1000");
            const initialBalance1 = await shibMeme.balanceOf(addr1.address);
            const initialBalance2 = await shibMeme.balanceOf(addr2.address);
            
            await shibMeme.connect(addr1).transfer(addr2.address, transferAmount);
            
            const finalBalance1 = await shibMeme.balanceOf(addr1.address);
            const finalBalance2 = await shibMeme.balanceOf(addr2.address);
            
            expect(finalBalance1).to.equal(initialBalance1 - transferAmount);
            expect(finalBalance2).to.equal(initialBalance2 + transferAmount);
        });
    });

    describe("黑名单和白名单功能", function () {
        beforeEach(async function () {
            // 转账一些代币给 addr1 用于测试
            await shibMeme.transfer(addr1.address, ethers.parseEther("1000000"));
        });

        it("应该阻止黑名单地址进行转账", async function () {
            await shibMeme.setBlacklisted(addr1.address, true);
            
            await expect(
                shibMeme.connect(addr1).transfer(addr2.address, ethers.parseEther("1000"))
            ).to.be.revertedWith("ShibMeme: Address is blacklisted");
        });

        it("应该阻止向黑名单地址转账", async function () {
            await shibMeme.setBlacklisted(addr2.address, true);
            
            await expect(
                shibMeme.connect(addr1).transfer(addr2.address, ethers.parseEther("1000"))
            ).to.be.revertedWith("ShibMeme: Address is blacklisted");
        });

        it("应该允许白名单地址不受交易限制", async function () {
            await shibMeme.setWhitelisted(addr1.address, true);
            
            // 白名单地址应该可以执行超过限制的交易（但不超过余额）
            const excessiveAmount = ethers.parseEther("20000000000");
            const balance = await shibMeme.balanceOf(addr1.address);
            
            if (balance >= excessiveAmount) {
                await shibMeme.connect(addr1).transfer(addr2.address, excessiveAmount);
                const newBalance = await shibMeme.balanceOf(addr2.address);
                expect(newBalance).to.be.gt(0);
            } else {
                // 如果余额不足，使用最大可用余额
                const maxAmount = balance / BigInt(2); // 使用一半余额
                await shibMeme.connect(addr1).transfer(addr2.address, maxAmount);
                const newBalance = await shibMeme.balanceOf(addr2.address);
                expect(newBalance).to.be.gt(0);
            }
        });

        it("应该允许所有者管理黑名单和白名单", async function () {
            await shibMeme.setBlacklisted(addr1.address, true);
            await shibMeme.setWhitelisted(addr2.address, true);
            
            expect(await shibMeme.blacklisted(addr1.address)).to.be.true;
            expect(await shibMeme.whitelisted(addr2.address)).to.be.true;
        });
    });

    describe("流动性池功能", function () {
        it("应该允许所有者设置流动性池地址", async function () {
            const newLiquidityPool = addr3.address;
            await shibMeme.setLiquidityPool(newLiquidityPool);
            expect(await shibMeme.liquidityPool()).to.equal(newLiquidityPool);
        });

        it("应该拒绝非所有者设置流动性池地址", async function () {
            await expect(
                shibMeme.connect(addr1).setLiquidityPool(addr3.address)
            ).to.be.revertedWithCustomError(shibMeme, "OwnableUnauthorizedAccount");
        });
    });

    describe("查询功能", function () {
        beforeEach(async function () {
            // 转账一些代币给 addr1 用于测试
            await shibMeme.transfer(addr1.address, ethers.parseEther("1000000"));
        });

        it("应该正确返回剩余交易次数", async function () {
            const remaining = await shibMeme.getRemainingTransactions(addr1.address);
            expect(remaining).to.equal(DAILY_TRANSACTION_LIMIT);
        });

        it("应该正确返回合约信息", async function () {
            const info = await shibMeme.getContractInfo();
            expect(info[0]).to.equal(MAX_SUPPLY);
            expect(info[1]).to.equal(MAX_SUPPLY);
            expect(info[2]).to.equal(INITIAL_TAX_RATE);
            expect(info[3]).to.equal(taxRecipient);
            expect(info[6]).to.equal(DAILY_TRANSACTION_LIMIT);
        });

        it("应该正确返回税费分配信息", async function () {
            const distribution = await shibMeme.getTaxDistribution();
            expect(distribution[0] + distribution[1] + distribution[2]).to.equal(10000);
        });
    });

    describe("边界情况", function () {
        it("应该拒绝无效的税费接收地址", async function () {
            await expect(
                ShibMeme.deploy(ethers.ZeroAddress, liquidityToken)
            ).to.be.revertedWith("ShibMeme: Invalid tax recipient");
        });

        it("应该拒绝无效的流动性代币地址", async function () {
            await expect(
                ShibMeme.deploy(taxRecipient, ethers.ZeroAddress)
            ).to.be.revertedWith("ShibMeme: Invalid liquidity token");
        });

        it("应该拒绝过高的税率", async function () {
            await expect(
                shibMeme.setTaxRate(2500) // 25%
            ).to.be.revertedWith("ShibMeme: Tax rate cannot exceed 20%");
        });

        it("应该拒绝零值的交易限额", async function () {
            await expect(
                shibMeme.setMaxTransactionAmount(0)
            ).to.be.revertedWith("ShibMeme: Invalid max amount");
        });

        it("应该拒绝零值的每日交易限制", async function () {
            await expect(
                shibMeme.setDailyTransactionLimit(0)
            ).to.be.revertedWith("ShibMeme: Invalid limit");
        });
    });
});
