const { ethers } = require("hardhat");

async function main() {
    console.log("开始部署 ShibMeme 合约...");
    
    // 获取部署者账户
    const [deployer,deployer2] = await ethers.getSigners();
    console.log("部署者地址:", deployer.address);
    console.log("部署者余额:", ethers.formatEther(await deployer.provider.getBalance(deployer.address)), "ETH");
    
    // 设置部署参数
    const taxRecipient = deployer.address; // 税费接收地址（可以设置为其他地址）
    const liquidityToken = ethers.getAddress("0xB4e16d0168e52d35CaCD2c6185b44281Ec28C9Dc"); // 流动性代币地址（示例：WETH）
    
    console.log("税费接收地址:", taxRecipient);
    console.log("流动性代币地址:", liquidityToken);
    
    // 部署合约
    const ShibMeme = await ethers.getContractFactory("ShibMeme");
    const shibMeme = await ShibMeme.deploy(taxRecipient, liquidityToken);
    
    await shibMeme.waitForDeployment();
    
    const contractAddress = await shibMeme.getAddress();
    console.log("ShibMeme 合约已部署到:", contractAddress);
    
    // 验证合约信息
    const contractInfo = await shibMeme.getContractInfo();
    console.log("\n=== 合约信息 ===");
    console.log("最大供应量:", ethers.formatEther(contractInfo[0]), "SHIBMEME");
    console.log("当前供应量:", ethers.formatEther(contractInfo[1]), "SHIBMEME");
    console.log("交易税率:", Number(contractInfo[2] / BigInt(100)), "%");
    console.log("税费接收地址:", contractInfo[3]);
    console.log("流动性池地址:", contractInfo[4]);
    console.log("单笔交易限额:", ethers.formatEther(contractInfo[5]), "SHIBMEME");
    console.log("每日交易次数限制:", contractInfo[6]);
    console.log("交易限制是否启用:", contractInfo[7]);
    console.log("交易税是否启用:", contractInfo[8]);
    
    // 验证税费分配
    const taxDistribution = await shibMeme.getTaxDistribution();
    console.log("\n=== 税费分配 ===");
    console.log("流动性池分配:", Number(taxDistribution[0] / BigInt(1000)), "%");
    console.log("销毁分配:", Number(taxDistribution[1] / BigInt(1000)), "%");
    console.log("国库分配:", Number(taxDistribution[2] / BigInt(1000)), "%");
    
    // 保存部署信息
    const deploymentInfo = {
        contractAddress: contractAddress,
        deployer: deployer.address,
        taxRecipient: taxRecipient,
        liquidityToken: liquidityToken,
        deploymentTime: new Date().toISOString(),
        network: await deployer.provider.getNetwork()
    };
    
    console.log("\n=== 部署信息 ===");
    console.log(JSON.stringify(deploymentInfo, null, 2));
    
    console.log("\n部署完成！");
    console.log("请保存合约地址:", contractAddress);
}

main()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error("部署失败:", error);
        process.exit(1);
    });
