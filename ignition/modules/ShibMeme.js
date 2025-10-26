const { buildModule } = require("@nomicfoundation/hardhat-ignition/modules");

module.exports = buildModule("ShibMemeModule", (m) => {
  // 获取部署参数
  const taxRecipient = m.getParameter("taxRecipient", "0x742d35Cc6634C0532925a3b8D4C9db96C4b4d8b6");
  const liquidityToken = m.getParameter("liquidityToken", "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2"); // WETH

  // 部署 ShibMeme 合约
  const shibMeme = m.contract("ShibMeme", [taxRecipient, liquidityToken]);

  return { shibMeme };
});
