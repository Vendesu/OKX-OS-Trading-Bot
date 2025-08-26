const { Bot, InlineKeyboard } = require("grammy");
const { bip39, BigNumber } = require("@okxweb3/crypto-lib");
const { EthWallet } = require("@okxweb3/coin-ethereum");
const fetch = require("node-fetch");
const crypto = require("crypto");
const TradingEngine = require("./trading_engine");

// Validate required environment variables
const REQUIRED_ENV = [
  "TELEGRAM_BOT_TOKEN",
  "OKX_PROJECT_ID",
  "OKX_API_KEY",
  "OKX_API_SECRET_KEY",
  "OKX_API_PASSPHRASE",
  "ENCRYPTION_KEY",
];

for (const env of REQUIRED_ENV) {
  if (!process.env[env]) {
    throw new Error(`Missing ${env} environment variable`);
  }
}

// Initialize bot and wallet
const bot = new Bot(process.env.TELEGRAM_BOT_TOKEN);
const wallet = new EthWallet();
const tradingEngine = new TradingEngine();

// Constants
const API_BASE_URL = "https://www.okx.com";
const CHAIN_ID = "196";

// In-memory state management with cleanup
const userStates = {};
const USER_STATE_TIMEOUT = 30 * 60 * 1000; // 30 minutes

// Initialize trading engine
async function initializeTradingEngine() {
  try {
    await tradingEngine.initialize();
    console.log("✅ Trading engine integrated successfully");
  } catch (error) {
    console.error("❌ Failed to initialize trading engine:", error);
  }
}

// Helper function to update user state with timestamp
function updateUserState(user, state) {
  const userId = user.id || user;
  if (!userStates[userId]) {
    userStates[userId] = {};
  }
  userStates[userId] = { 
    ...userStates[userId], 
    ...state, 
    lastUpdated: Date.now() 
  };
}

function clearUserState(user) {
  const userId = user.id || user;
  delete userStates[userId];
}

// Cleanup old user states periodically
setInterval(() => {
  const now = Date.now();
  Object.keys(userStates).forEach(userId => {
    if (userStates[userId].lastUpdated && 
        (now - userStates[userId].lastUpdated) > USER_STATE_TIMEOUT) {
      delete userStates[userId];
    }
  });
}, 10 * 60 * 1000); // Check every 10 minutes

// Helper function to generate API request URL
function getRequestUrl(path, params = {}) {
  const url = new URL(path, API_BASE_URL);
  Object.entries(params).forEach(([key, value]) =>
    url.searchParams.append(key, value),
  );
  return url.toString();
}

// Helper function to generate API headers with proper signature
function getHeaders(method, path, body = "", params = {}) {
  const timestamp = new Date().toISOString();
  let signString = timestamp + method.toUpperCase() + path;
  
  // Add query parameters to signature if present
  if (Object.keys(params).length > 0) {
    const queryString = new URLSearchParams(params).toString();
    signString += "?" + queryString;
  }
  
  // Add body to signature for POST requests
  if (body && method.toUpperCase() === "POST") {
    signString += body;
  }

  const signature = crypto
    .createHmac("sha256", process.env.OKX_API_SECRET_KEY)
    .update(signString)
    .digest("base64");

  return {
    "Content-Type": "application/json",
    "OK-ACCESS-KEY": process.env.OKX_API_KEY,
    "OK-ACCESS-SIGN": signature,
    "OK-ACCESS-TIMESTAMP": timestamp,
    "OK-ACCESS-PASSPHRASE": process.env.OKX_API_PASSPHRASE,
    "OK-ACCESS-PROJECT": process.env.OKX_PROJECT_ID,
  };
}

// Helper function to send reply and update message ID
async function sendReply(ctx, text, options = {}) {
  try {
    const message = await ctx.reply(text, options);
    updateUserState(ctx.from, { messageId: message.message_id });
    return message;
  } catch (error) {
    console.error("Error sending reply:", error);
    throw error;
  }
}

// Consistent status mapping
function getTxStatusText(status) {
  const statusMap = {
    0: "Processing",
    1: "Pending", 
    2: "Success",
    3: "Failed",
  };
  return statusMap[status] || "Unknown";
}

async function createWalletAccount(user) {
  if (userStates[user.id]?.walletAccount) {
    return userStates[user.id].walletAccount;
  }

  try {
    // 1. Generate wallet components
    const mnemonic = bip39.generateMnemonic();
    const hdPath = await wallet.getDerivedPath({ index: 0 });
    const privateKey = await wallet.getDerivedPrivateKey({
      mnemonic,
      hdPath,
    });
    const newAddress = await wallet.getNewAddress({ privateKey });

    // 2. Prepare address data exactly as shown in docs
    const addresses = [
      {
        chainIndex: CHAIN_ID,
        address: newAddress.address.toLowerCase(),
      },
    ];

    // 3. Create request body matching docs example
    const createAccountBody = {
      addresses: addresses,
    };

    // 4. Make API request with correct endpoint and headers
    const response = await fetch(
      getRequestUrl("/api/v5/wallet/account/create-wallet-account"),
      {
        method: "POST",
        headers: getHeaders(
          "POST",
          "/api/v5/wallet/account/create-wallet-account",
          JSON.stringify(createAccountBody),
        ),
        body: JSON.stringify(createAccountBody),
      },
    );

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    console.log("API Response:", JSON.stringify(data, null, 2));

    if (data.code !== "0") {
      throw new Error(data.msg || "Failed to create account");
    }

    // 5. Store wallet info if successful
    updateUserState(user, {
      address: newAddress.address,
      privateKey: privateKey,
      publicKey: newAddress.publicKey,
      walletAccount: data.data[0].accountId,
      mnemonic: mnemonic, // Store mnemonic for backup
    });

    return data.data[0].accountId;
  } catch (error) {
    console.error("Failed to create wallet account:", error);
    throw error;
  }
}

// Create or get existing wallet address
async function getOrCreateAddress(user) {
  if (userStates[user.id]?.address) {
    return userStates[user.id].address;
  }

  try {
    const mnemonic = bip39.generateMnemonic();
    const hdPath = await wallet.getDerivedPath({ index: 0 });
    const privateKey = await wallet.getDerivedPrivateKey({
      mnemonic,
      hdPath,
    });
    const newAddress = await wallet.getNewAddress({ privateKey });

    updateUserState(user, {
      address: newAddress.address,
      privateKey: privateKey,
      publicKey: newAddress.publicKey,
      mnemonic: mnemonic,
    });

    return newAddress.address;
  } catch (error) {
    console.error("Error creating address:", error);
    throw error;
  }
}

//handleCreateWalletAccount
async function handleCreateWalletAccount(ctx) {
  try {
    clearUserState(ctx.from);
    const { from: user } = ctx;
    const walletAccount = await createWalletAccount(user);
    const userAddress = userStates[user.id].address;
    await sendReply(
      ctx,
      `Your new wallet account has been created!\n\nAccount ID: \`${walletAccount}\`\nWallet Address: \`${userAddress}\``,
      {
        parse_mode: "Markdown",
      },
    );
  } catch (error) {
    console.error("handleCreateWalletAccount error:", error);
    await sendReply(
      ctx,
      "An error occurred while creating your wallet account. Please try again later.",
    );
  }
}

// Start command handler with enhanced trading menu
bot.command("start", async (ctx) => {
  console.log("Processing start command...");
  try {
    const { from: user } = ctx;
    const walletAccount = await createWalletAccount(user);
    const userAddress = userStates[user.id].address;
    
    const keyboard = new InlineKeyboard()
      .text("💰 Check Balance", "check_balance")
      .row()
      .text("📊 Market Data", "market_data")
      .row()
      .text("🚀 Trading", "trading_menu")
      .row()
      .text("📈 Portfolio", "portfolio")
      .row()
      .text("🔔 Price Alerts", "price_alerts")
      .row()
      .text("📋 Trading History", "trading_history")
      .row()
      .text("⚙️ Settings", "settings")
      .row()
      .text("🔑 Export Key", "export_key")
      .row()
      .text("🆕 Create New Wallet", "create_wallet_account");

    await sendReply(
      ctx,
      `*🚀 Welcome to Advanced XLayer Trading Bot!*\n\n` +
      `*Wallet Info:*\n` +
      `• Account ID: \`${walletAccount}\`\n` +
      `• Address: \`${userAddress}\`\n\n` +
      `*Features:*\n` +
      `• Real-time price feeds 📊\n` +
      `• Advanced trading strategies 🤖\n` +
      `• Portfolio management 💼\n` +
      `• Price alerts & notifications 🔔\n` +
      `• Technical analysis indicators 📈\n\n` +
      `Select an option below:`,
      { reply_markup: keyboard, parse_mode: "Markdown" },
    );
  } catch (error) {
    console.error("Error in start command:", error);
    await ctx.reply("Failed to initialize bot. Please try again later.");
  }
});

// Enhanced balance check with multiple tokens
async function handleCheckBalance(ctx) {
  console.log("Checking balance...");
  try {
    const address = await getOrCreateAddress(ctx.from);

    const requestBody = {
      address,
      tokenAddresses: [{ chainIndex: CHAIN_ID, tokenAddress: "" }],
    };

    const response = await fetch(
      getRequestUrl("/api/v5/wallet/asset/token-balances-by-address"),
      {
        method: "POST",
        headers: getHeaders(
          "POST",
          "/api/v5/wallet/asset/token-balances-by-address",
          JSON.stringify(requestBody),
        ),
        body: JSON.stringify(requestBody),
      },
    );

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    console.log("Balance API Response:", JSON.stringify(data, null, 2));

    if (data.code === "0" && data.data?.[0]?.tokenAssets?.[0]) {
      const {
        balance,
        tokenPrice,
        symbol = "OKB",
      } = data.data[0].tokenAssets[0];
      const formattedBalance = parseFloat(balance).toFixed(8);
      const value = (parseFloat(balance) * parseFloat(tokenPrice)).toFixed(2);

      // Get additional token prices from trading engine
      let additionalInfo = "";
      const supportedTokens = ['OKB', 'ETH', 'USDT', 'USDC', 'BTCB'];
      
      for (const token of supportedTokens) {
        if (token !== symbol) {
          const tokenPrice = tradingEngine.getCurrentPrice(token);
          if (tokenPrice) {
            additionalInfo += `\n• ${token}: $${tokenPrice.price.toFixed(4)}`;
          }
        }
      }

      await sendReply(
        ctx,
        `*💰 Your XLayer Portfolio Balance*\n\n` +
        `*${symbol} Balance:*\n` +
        `• Amount: \`${formattedBalance} ${symbol}\`\n` +
        `• Value: \`$${value}\`\n\n` +
        `*Market Prices:*${additionalInfo}`,
        { parse_mode: "Markdown" }
      );
    } else {
      throw new Error(data.msg || "No balance data received");
    }
  } catch (error) {
    console.error("Balance check error:", error);
    await ctx.reply(
      "An error occurred while checking your balance. Please try again later.",
    );
  }
}

// Market data handler
async function handleMarketData(ctx) {
  try {
    const keyboard = new InlineKeyboard()
      .text("📊 OKB/USDT", "token_price_OKB")
      .text("📊 ETH/USDT", "token_price_ETH")
      .row()
      .text("📊 USDT/USDC", "token_price_USDT")
      .text("📊 BTCB/USDT", "token_price_BTCB")
      .row()
      .text("📈 Technical Analysis", "technical_analysis")
      .row()
      .text("🔙 Back to Menu", "start");

    await sendReply(
      ctx,
      `*📊 Market Data & Analysis*\n\n` +
      `Select a token to view real-time data, or choose technical analysis for detailed indicators.`,
      { reply_markup: keyboard, parse_mode: "Markdown" }
    );
  } catch (error) {
    console.error("Market data error:", error);
    await ctx.reply("An error occurred while fetching market data.");
  }
}

// Token price handler
async function handleTokenPrice(ctx, symbol) {
  try {
    const currentPrice = tradingEngine.getCurrentPrice(symbol);
    const indicators = tradingEngine.calculateIndicators(symbol);
    
    if (!currentPrice) {
      await ctx.reply(`Price data not available for ${symbol}. Please try again later.`);
      return;
    }

    let analysisText = "";
    if (indicators) {
      analysisText = `\n\n*📈 Technical Indicators:*\n` +
        `• RSI: \`${indicators.rsi?.toFixed(2) || 'N/A'}\`\n` +
        `• SMA(20): \`${indicators.sma20?.toFixed(4) || 'N/A'}\`\n` +
        `• MACD: \`${indicators.macd?.MACD?.toFixed(6) || 'N/A'}\``;
    }

    const keyboard = new InlineKeyboard()
      .text("🔔 Set Price Alert", `set_alert_${symbol}`)
      .row()
      .text("📊 View Chart", `view_chart_${symbol}`)
      .row()
      .text("🔙 Back", "market_data");

    await sendReply(
      ctx,
      `*📊 ${symbol}/USDT Market Data*\n\n` +
      `*Current Price:* \`$${currentPrice.price.toFixed(4)}\`\n` +
      `*24h Change:* \`${currentPrice.change24h >= 0 ? '+' : ''}${(currentPrice.change24h * 100).toFixed(2)}%\`\n` +
      `*24h High:* \`$${currentPrice.high24h.toFixed(4)}\`\n` +
      `*24h Low:* \`$${currentPrice.low24h.toFixed(4)}\`\n` +
      `*24h Volume:* \`${currentPrice.volume.toLocaleString()}\`` +
      analysisText,
      { reply_markup: keyboard, parse_mode: "Markdown" }
    );
  } catch (error) {
    console.error("Token price error:", error);
    await ctx.reply("An error occurred while fetching token price.");
  }
}

// Trading menu handler
async function handleTradingMenu(ctx) {
  try {
    const keyboard = new InlineKeyboard()
      .text("📈 Open Position", "open_position")
      .text("📉 Close Position", "close_position")
      .row()
      .text("🔄 Swap Tokens", "swap_tokens")
      .text("⚖️ Portfolio Rebalance", "rebalance_portfolio")
      .row()
      .text("🤖 Auto Trading", "auto_trading")
      .text("📊 Trading Signals", "trading_signals")
      .row()
      .text("🔙 Back to Menu", "start");

    await sendReply(
      ctx,
      `*🚀 Advanced Trading Features*\n\n` +
      `*Available Actions:*\n` +
      `• Open/Close trading positions\n` +
      `• Token swaps with DEX integration\n` +
      `• Automated portfolio rebalancing\n` +
      `• AI-powered trading signals\n` +
      `• Risk management tools\n\n` +
      `Select an option to start trading:`,
      { reply_markup: keyboard, parse_mode: "Markdown" }
    );
  } catch (error) {
    console.error("Trading menu error:", error);
    await ctx.reply("An error occurred while opening trading menu.");
  }
}

// Portfolio handler
async function handlePortfolio(ctx) {
  try {
    const userId = ctx.from.id;
    const portfolio = tradingEngine.getUserPortfolio(userId);
    const summary = tradingEngine.getTradingSummary(userId);
    
    const keyboard = new InlineKeyboard()
      .text("📊 Performance", "portfolio_performance")
      .text("📈 Open Positions", "open_positions")
      .row()
      .text("📉 Closed Positions", "closed_positions")
      .text("💰 P&L History", "pnl_history")
      .row()
      .text("🔙 Back to Menu", "start");

    await sendReply(
      ctx,
      `*💼 Your Trading Portfolio*\n\n` +
      `*Portfolio Value:* \`$${summary.totalValue.toFixed(2)}\`\n` +
      `*Total P&L:* \`$${summary.totalPnL.toFixed(2)}\`\n` +
      `*Open Positions:* \`${summary.openPositions}\`\n` +
      `*Closed Positions:* \`${summary.closedPositions}\`\n\n` +
      `*Last Updated:* \`${new Date(summary.lastUpdated).toLocaleString()}\``,
      { reply_markup: keyboard, parse_mode: "Markdown" }
    );
  } catch (error) {
    console.error("Portfolio error:", error);
    await ctx.reply("An error occurred while fetching portfolio data.");
  }
}

// Price alerts handler
async function handlePriceAlerts(ctx) {
  try {
    const userId = ctx.from.id;
    const userAlerts = Array.from(tradingEngine.alerts.values())
      .filter(alert => alert.userId === userId && alert.isActive);
    
    let alertsText = "";
    if (userAlerts.length > 0) {
      alertsText = "\n\n*Active Alerts:*\n";
      userAlerts.forEach(alert => {
        alertsText += `• ${alert.symbol} ${alert.condition} $${alert.targetPrice}\n`;
      });
    } else {
      alertsText = "\n\n*No active alerts*";
    }

    const keyboard = new InlineKeyboard()
      .text("🔔 Set New Alert", "set_new_alert")
      .text("❌ Remove Alert", "remove_alert")
      .row()
      .text("🔙 Back to Menu", "start");

    await sendReply(
      ctx,
      `*🔔 Price Alerts Management*${alertsText}`,
      { reply_markup: keyboard, parse_mode: "Markdown" }
    );
  } catch (error) {
    console.error("Price alerts error:", error);
    await ctx.reply("An error occurred while fetching price alerts.");
  }
}

// Trading history handler
async function handleTradingHistory(ctx) {
  try {
    const userId = ctx.from.id;
    const summary = tradingEngine.getTradingSummary(userId);
    
    let historyText = "";
    if (summary.positions.closed.length > 0) {
      historyText = "\n\n*Recent Trades:*\n";
      summary.positions.closed.slice(-5).forEach(trade => {
        const pnlColor = trade.pnl >= 0 ? "🟢" : "🔴";
        historyText += `${pnlColor} ${trade.symbol} ${trade.side.toUpperCase()} - P&L: $${trade.pnl.toFixed(2)} (${trade.pnlPercentage.toFixed(2)}%)\n`;
      });
    } else {
      historyText = "\n\n*No trading history yet*";
    }

    const keyboard = new InlineKeyboard()
      .text("📊 Detailed History", "detailed_history")
      .text("📈 Performance Chart", "performance_chart")
      .row()
      .text("🔙 Back to Menu", "start");

    await sendReply(
      ctx,
      `*📋 Trading History & Performance*${historyText}`,
      { reply_markup: keyboard, parse_mode: "Markdown" }
    );
  } catch (error) {
    console.error("Trading history error:", error);
    await ctx.reply("An error occurred while fetching trading history.");
  }
}

// Settings handler
async function handleSettings(ctx) {
  try {
    const keyboard = new InlineKeyboard()
      .text("⚙️ Trading Settings", "trading_settings")
      .text("🔒 Risk Management", "risk_management")
      .row()
      .text("📱 Notifications", "notifications")
      .text("🌐 Language", "language")
      .row()
      .text("🔙 Back to Menu", "start");

    await sendReply(
      ctx,
      `*⚙️ Bot Settings & Configuration*\n\n` +
      `*Available Settings:*\n` +
      `• Trading parameters & limits\n` +
      `• Risk management rules\n` +
      `• Notification preferences\n` +
      `• Language & localization\n\n` +
      `Configure your trading experience:`,
      { reply_markup: keyboard, parse_mode: "Markdown" }
    );
  } catch (error) {
    console.error("Settings error:", error);
    await ctx.reply("An error occurred while opening settings.");
  }
}

// Deposit handler
async function handleDeposit(ctx) {
  console.log("Processing deposit request...");
  try {
    const address = await getOrCreateAddress(ctx.from);

    await sendReply(
      ctx,
      "_Note: Make sure to deposit only to this address on the XLayer network!_",
      { parse_mode: "Markdown" },
    );
    await sendReply(ctx, "Please send your OKB to the following address:");
    await sendReply(ctx, `\`${address}\``, { parse_mode: "Markdown" });
  } catch (error) {
    console.error("Deposit handler error:", error);
    await ctx.reply("An error occurred while processing deposit request.");
  }
}

// Withdrawal flow handlers
async function handleWithdrawalRequest(ctx) {
  console.log("Starting withdrawal flow...");
  try {
    updateUserState(ctx.from, { withdrawalRequested: true });
    await sendReply(
      ctx,
      "Please respond with the amount of OKB you want to withdraw.",
      { reply_markup: { force_reply: true } },
    );
  } catch (error) {
    console.error("Withdrawal request error:", error);
    await ctx.reply("An error occurred while starting withdrawal process.");
  }
}

async function handleWithdrawal(ctx) {
  const userState = userStates[ctx.from.id] || {};
  console.log("Processing withdrawal...");

  try {
    if (!userState.withdrawalAmount) {
      const amount = parseFloat(ctx.message.text);
      if (isNaN(amount) || amount <= 0) {
        await ctx.reply(
          "Invalid withdrawal amount. Please enter a positive number.",
        );
        return;
      }

      updateUserState(ctx.from, { withdrawalAmount: amount });
      await sendReply(
        ctx,
        "Please respond with the XLayer address where you would like to receive the OKB.",
        { reply_markup: { force_reply: true } },
      );
      return;
    }

    const destination = ctx.message.text.toLowerCase();
    if (!destination.startsWith("0x") || destination.length !== 42) {
      await ctx.reply(
        "Invalid destination address format. Please provide a valid Ethereum address.",
      );
      return;
    }

    await sendReply(ctx, "Initiating withdrawal...");

    const weiAmount = new BigNumber(userState.withdrawalAmount).times(1e18);
    console.log(`Amount in wei: ${weiAmount.toString()}`);

    // Get transaction info
    const signInfoBody = {
      chainIndex: CHAIN_ID,
      fromAddr: userState.address,
      toAddr: destination,
      txAmount: weiAmount.toString(),
    };

    const signInfoResponse = await fetch(
      getRequestUrl("/api/v5/wallet/pre-transaction/sign-info"),
      {
        method: "POST",
        headers: getHeaders(
          "POST",
          "/api/v5/wallet/pre-transaction/sign-info",
          JSON.stringify(signInfoBody),
        ),
        body: JSON.stringify(signInfoBody),
      },
    );

    if (!signInfoResponse.ok) {
      throw new Error(`HTTP ${signInfoResponse.status}: ${signInfoResponse.statusText}`);
    }

    const signInfoData = await signInfoResponse.json();
    console.log("Sign info response:", signInfoData);

    if (signInfoData.code !== "0") {
      throw new Error(signInfoData.msg || "Failed to get transaction info");
    }

    const txData = signInfoData.data[0];
    const txParams = {
      to: destination,
      value: weiAmount,
      nonce: parseInt(txData.nonce),
      gasPrice: new BigNumber(txData.gasPrice.normal),
      gasLimit: new BigNumber(txData.gasLimit),
      chainId: parseInt(CHAIN_ID),
    };

    console.log("Transaction params:", txParams);

    const privateKey = userState.privateKey.startsWith("0x")
      ? userState.privateKey
      : "0x" + userState.privateKey;

    const signedTx = await wallet.signTransaction({
      privateKey,
      data: txParams,
    });

    console.log("Transaction signed successfully");

    const broadcastBody = {
      signedTx,
      chainIndex: CHAIN_ID,
      address: userState.address,
    };

    const broadcastResponse = await fetch(
      getRequestUrl("/api/v5/wallet/pre-transaction/broadcast-transaction"),
      {
        method: "POST",
        headers: getHeaders(
          "POST",
          "/api/v5/wallet/pre-transaction/broadcast-transaction",
          JSON.stringify(broadcastBody),
        ),
        body: JSON.stringify(broadcastBody),
      },
    );

    if (!broadcastResponse.ok) {
      throw new Error(`HTTP ${broadcastResponse.status}: ${broadcastResponse.statusText}`);
    }

    const broadcastData = await broadcastResponse.json();
    console.log("Broadcast response:", broadcastData);

    if (broadcastData.code === "0") {
      // Store transaction info in user state
      updateUserState(ctx.from, {
        lastTxId: broadcastData.data[0].orderId,
        withdrawalRequested: false,
        withdrawalAmount: null,
      });

      const keyboard = new InlineKeyboard()
        .text("Check Status", "check_status")
        .row()
        .text("Back to Menu", "start");

      await sendReply(
        ctx,
        `*Withdrawal Initiated Successfully*\n\n` +
          `Amount: \`${userState.withdrawalAmount} OKB\`\n` +
          `To Address: \`${destination}\`\n` +
          `Order ID: \`${broadcastData.data[0].orderId}\`\n\n` +
          `_Click Check Status to monitor your transaction_`,
        {
          parse_mode: "Markdown",
          disable_web_page_preview: true,
          reply_markup: keyboard,
        },
      );
    } else {
      throw new Error(broadcastData.msg || "Failed to broadcast transaction");
    }
  } catch (error) {
    console.error("Withdrawal error:", error);
    await ctx.reply(
      "An error occurred while initiating the withdrawal. Error: " +
        (error.message || "Unknown error"),
    );
  }
}

// Export private key handler
async function handleExportKey(ctx) {
  console.log("Processing key export request...");
  try {
    const userState = userStates[ctx.from.id];

    if (userState?.privateKey) {
      await sendReply(
        ctx,
        "Your private key will be in the next message. Do NOT share it with anyone, and make sure you store it in a safe place.",
      );
      await sendReply(ctx, `\`${userState.privateKey}\``, {
        parse_mode: "Markdown",
      });
      
      // Also show mnemonic if available
      if (userState.mnemonic) {
        await sendReply(
          ctx,
          "Your mnemonic phrase (backup):",
        );
        await sendReply(ctx, `\`${userState.mnemonic}\``, {
          parse_mode: "Markdown",
        });
      }
    } else {
      await ctx.reply(
        "No wallet found for this user. Please start a new session.",
      );
    }
  } catch (error) {
    console.error("Export key error:", error);
    await ctx.reply("An error occurred while exporting your keys.");
  }
}

async function getTransactionStatus(accountId, orderId) {
  try {
    // Construct params according to docs
    const params = {
      accountId,
      chainIndex: CHAIN_ID,
      orderId,
      limit: "20",
    };

    const queryParams = new URLSearchParams(params).toString();
    const path = `/api/v5/wallet/post-transaction/orders`;
    const url = getRequestUrl(path);

    console.log("Checking status with params:", params);

    const response = await fetch(`${url}?${queryParams}`, {
      method: "GET",
      headers: getHeaders("GET", `${path}?${queryParams}`, "", params),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    console.log("Status API Response:", JSON.stringify(data, null, 2));

    if (data.code === "0" && (!data.data || data.data.length === 0)) {
      return {
        status: "Pending",
        orderId: orderId,
        txHash: "Awaiting confirmation",
        message: "Transaction is being processed",
      };
    }

    if (data.code !== "0") {
      throw new Error(data.msg || "Failed to get transaction status");
    }

    const txInfo = data.data[0];
    return {
      chainIndex: txInfo.chainIndex,
      orderId: txInfo.orderId,
      status: getTxStatusText(txInfo.txStatus),
      txHash: txInfo.txhash || "Processing",
      blockHash: txInfo.blockHash || "Pending",
      blockHeight: txInfo.blockHeight || "Pending",
      blockTime: txInfo.blockTime
        ? new Date(parseInt(txInfo.blockTime)).toLocaleString()
        : "Pending",
      feeUsdValue: txInfo.feeUsdValue
        ? `$${parseFloat(txInfo.feeUsdValue).toFixed(4)}`
        : "Calculating",
      gasUsed: txInfo.gasUsed || "Pending",
      txDetail: txInfo.txDetail || [],
    };
  } catch (error) {
    console.error("Error getting transaction status:", error);
    throw error;
  }
}

async function handleCheckStatus(ctx) {
  try {
    const userState = userStates[ctx.from.id];
    if (!userState?.lastTxId || !userState?.walletAccount) {
      await sendReply(
        ctx,
        "No recent transaction found. Please make a transaction first.",
      );
      return;
    }

    await sendReply(ctx, "Checking transaction status...");

    const txStatus = await getTransactionStatus(
      userState.walletAccount,
      userState.lastTxId,
    );

    const keyboard = new InlineKeyboard()
      .text("🔄 Refresh Status", "check_status")
      .row();

    if (txStatus.status === "Pending") {
      await sendReply(
        ctx,
        `*Transaction Status*\n\n` +
          `Order ID: \`${txStatus.orderId}\`\n` +
          `Status: \`${txStatus.status}\`\n` +
          `Hash: \`${txStatus.txHash}\`\n\n` +
          `_${txStatus.message}. Click refresh to check again._`,
        {
          parse_mode: "Markdown",
          reply_markup: keyboard,
        },
      );
      return;
    }

    await sendReply(
      ctx,
      `*Transaction Status*\n\n` +
        `Chain ID: \`${txStatus.chainIndex}\`\n` +
        `Order ID: \`${txStatus.orderId}\`\n` +
        `Status: \`${txStatus.status}\`\n` +
        `Hash: \`${txStatus.txHash}\`\n` +
        `Block Hash: \`${txStatus.blockHash}\`\n` +
        `Block Height: \`${txStatus.blockHeight}\`\n` +
        `Time: \`${txStatus.blockTime}\`\n` +
        `Gas Used: \`${txStatus.gasUsed}\`\n` +
        `Fee: \`${txStatus.feeUsdValue}\`\n\n` +
        `_Click refresh to check for updates_`,
      {
        parse_mode: "Markdown",
        reply_markup: keyboard,
      },
    );
  } catch (error) {
    console.error("Check status error:", error);
    await sendReply(
      ctx,
      "Failed to get transaction status. Please try again later.",
    );
  }
}

// Pin message handler
async function handlePinMessage(ctx) {
  console.log("Attempting to pin message...");
  try {
    const userState = userStates[ctx.from.id];
    if (!userState?.messageId) {
      await ctx.reply("No message to pin. Please use the bot first.");
      return;
    }

    await ctx.api.pinChatMessage(
      ctx.chat.id,
      userState.messageId,
    );
    await ctx.reply("Message pinned successfully!");
  } catch (error) {
    console.error("Pin message error:", error);
    await ctx.reply(
      "Failed to pin the message. Ensure the bot has the proper permissions.",
    );
  }
}

// Register callback handlers with new trading features
const callbackHandlers = {
  // Basic features
  check_balance: handleCheckBalance,
  deposit_OKB: handleDeposit,
  withdraw_OKB: handleWithdrawalRequest,
  export_key: handleExportKey,
  create_wallet_account: handleCreateWalletAccount,
  pin_message: handlePinMessage,
  check_status: handleCheckStatus,
  
  // New trading features
  market_data: handleMarketData,
  trading_menu: handleTradingMenu,
  portfolio: handlePortfolio,
  price_alerts: handlePriceAlerts,
  trading_history: handleTradingHistory,
  settings: handleSettings,
  
  // Token price handlers
  token_price_OKB: (ctx) => handleTokenPrice(ctx, 'OKB'),
  token_price_ETH: (ctx) => handleTokenPrice(ctx, 'ETH'),
  token_price_USDT: (ctx) => handleTokenPrice(ctx, 'USDT'),
  token_price_BTCB: (ctx) => handleTokenPrice(ctx, 'BTCB'),
  
  // Technical analysis
  technical_analysis: async (ctx) => {
    try {
      const keyboard = new InlineKeyboard()
        .text("📊 OKB Analysis", "analysis_OKB")
        .text("📊 ETH Analysis", "analysis_ETH")
        .row()
        .text("📊 BTCB Analysis", "analysis_BTCB")
        .row()
        .text("🔙 Back", "market_data");

      await sendReply(
        ctx,
        `*📈 Technical Analysis*\n\n` +
        `Select a token to view detailed technical indicators including RSI, MACD, Bollinger Bands, and more.`,
        { reply_markup: keyboard, parse_mode: "Markdown" }
      );
    } catch (error) {
      console.error("Technical analysis error:", error);
      await ctx.reply("An error occurred while opening technical analysis.");
    }
  },
  
  // Portfolio features
  portfolio_performance: async (ctx) => {
    try {
      const userId = ctx.from.id;
      const summary = tradingEngine.getTradingSummary(userId);
      
      const keyboard = new InlineKeyboard()
        .text("📈 Performance Chart", "performance_chart")
        .text("📊 Risk Metrics", "risk_metrics")
        .row()
        .text("🔙 Back", "portfolio");

      await sendReply(
        ctx,
        `*📈 Portfolio Performance*\n\n` +
        `*Total Return:* \`${summary.totalPnL >= 0 ? '+' : ''}${summary.totalPnL.toFixed(2)}%\`\n` +
        `*Win Rate:* \`${summary.closedPositions > 0 ? ((summary.positions.closed.filter(p => p.pnl > 0).length / summary.closedPositions) * 100).toFixed(1) : 0}%\`\n` +
        `*Average Trade:* \`$${(summary.totalPnL / Math.max(summary.closedPositions, 1)).toFixed(2)}\``,
        { reply_markup: keyboard, parse_mode: "Markdown" }
      );
    } catch (error) {
      console.error("Portfolio performance error:", error);
      await ctx.reply("An error occurred while fetching performance data.");
    }
  },
  
  open_positions: async (ctx) => {
    try {
      const userId = ctx.from.id;
      const summary = tradingEngine.getTradingSummary(userId);
      
      let positionsText = "";
      if (summary.positions.open.length > 0) {
        positionsText = "\n\n*Open Positions:*\n";
        summary.positions.open.forEach(pos => {
          const pnlColor = pos.pnl >= 0 ? "🟢" : "🔴";
          positionsText += `${pnlColor} ${pos.symbol} ${pos.side.toUpperCase()} - P&L: $${pos.pnl.toFixed(2)} (${pos.pnlPercentage.toFixed(2)}%)\n`;
        });
      } else {
        positionsText = "\n\n*No open positions*";
      }

      const keyboard = new InlineKeyboard()
        .text("📉 Close Position", "close_position")
        .text("⚙️ Modify Position", "modify_position")
        .row()
        .text("🔙 Back", "portfolio");

      await sendReply(
        ctx,
        `*📈 Open Trading Positions*${positionsText}`,
        { reply_markup: keyboard, parse_mode: "Markdown" }
      );
    } catch (error) {
      console.error("Open positions error:", error);
      await ctx.reply("An error occurred while fetching open positions.");
    }
  }
};

// Handle callback queries
bot.on("callback_query:data", async (ctx) => {
  try {
    const handler = callbackHandlers[ctx.callbackQuery.data];
    if (handler) {
      console.log(`Executing callback handler: ${ctx.callbackQuery.data}`);
      await ctx.answerCallbackQuery();
      await handler(ctx);
    } else {
      console.log(`Unknown callback received: ${ctx.callbackQuery.data}`);
      await ctx.reply("Unknown button clicked!");
    }

    console.log(
      `User interaction - ID: ${ctx.from.id}, Username: ${ctx.from.username}, First Name: ${ctx.from.first_name}`,
    );
  } catch (error) {
    console.error("Callback handler error:", error);
    await ctx.reply("An error occurred while processing your request.");
  }
});

// Handle text messages for withdrawal flow
bot.on("message:text", async (ctx) => {
  try {
    const userState = userStates[ctx.from.id] || {};
    const messageId = ctx.message?.reply_to_message?.message_id;

    if (userState.withdrawalRequested && messageId === userState.messageId) {
      await handleWithdrawal(ctx);
    }
  } catch (error) {
    console.error("Text message handler error:", error);
    await ctx.reply("An error occurred while processing your message.");
  }
});

// Error handler
bot.catch((err) => {
  console.error("Bot error:", err);
});

// Initialize and start the bot
async function startBot() {
  try {
    // Initialize trading engine first
    await initializeTradingEngine();
    
    // Start the bot
    bot.start();
    console.log("🚀 Advanced XLayer Trading Bot is running...");
    
  } catch (error) {
    console.error("Failed to start bot:", error);
    process.exit(1);
  }
}

// Start the bot
startBot();

module.exports = bot;
