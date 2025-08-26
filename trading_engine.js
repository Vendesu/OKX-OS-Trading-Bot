const WebSocket = require('ws');
const cron = require('node-cron');
const moment = require('moment');
const _ = require('lodash');
const { SMA, RSI, MACD, BollingerBands } = require('technicalindicators');

class TradingEngine {
  constructor() {
    this.priceFeeds = new Map();
    this.alerts = new Map();
    this.portfolios = new Map();
    this.tradingStrategies = new Map();
    this.marketData = new Map();
    this.isRunning = false;
    
    // Trading configuration
    this.config = {
      maxSlippage: 0.02, // 2%
      maxPositionSize: 0.1, // 10% of portfolio
      stopLossPercentage: 0.05, // 5%
      takeProfitPercentage: 0.1, // 10%
      riskPerTrade: 0.02, // 2% risk per trade
      maxOpenTrades: 5
    };
    
    // Supported tokens
    this.supportedTokens = [
      { symbol: 'OKB', address: '0x0000000000000000000000000000000000000000', decimals: 18 },
      { symbol: 'ETH', address: '0x2170ed0880ac9a755fd29b2688956bd959f933f8', decimals: 18 },
      { symbol: 'USDT', address: '0x55d398326f99059ff775485246999027b3197955', decimals: 18 },
      { symbol: 'USDC', address: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d', decimals: 18 },
      { symbol: 'BTCB', address: '0x7130d2a12b9bcbfae4f2634d864a1ee1ce3ead9c', decimals: 18 }
    ];
  }

  // Initialize trading engine
  async initialize() {
    try {
      console.log('🚀 Initializing Advanced Trading Engine...');
      
      // Start price feeds
      await this.startPriceFeeds();
      
      // Initialize portfolios
      await this.initializePortfolios();
      
      // Start automated strategies
      await this.startAutomatedStrategies();
      
      // Start market monitoring
      await this.startMarketMonitoring();
      
      this.isRunning = true;
      console.log('✅ Trading Engine initialized successfully');
      
    } catch (error) {
      console.error('❌ Failed to initialize trading engine:', error);
      throw error;
    }
  }

  // Start real-time price feeds
  async startPriceFeeds() {
    console.log('📊 Starting price feeds...');
    
    for (const token of this.supportedTokens) {
      try {
        await this.startTokenPriceFeed(token);
      } catch (error) {
        console.error(`Failed to start price feed for ${token.symbol}:`, error);
      }
    }
  }

  // Start price feed for specific token
  async startTokenPriceFeed(token) {
    const ws = new WebSocket('wss://ws.okx.com:8443/ws/v5/public');
    
    ws.on('open', () => {
      console.log(`🔗 Connected to OKX WebSocket for ${token.symbol}`);
      
      // Subscribe to ticker data
      const subscribeMsg = {
        op: 'subscribe',
        args: [{
          channel: 'tickers',
          instId: `${token.symbol}-USDT`
        }]
      };
      
      ws.send(JSON.stringify(subscribeMsg));
    });

    ws.on('message', (data) => {
      try {
        const message = JSON.parse(data);
        
        if (message.data && message.data[0]) {
          const ticker = message.data[0];
          const price = parseFloat(ticker.last);
          const volume = parseFloat(ticker.vol24h);
          const change24h = parseFloat(ticker.change24h);
          
          this.updateTokenPrice(token.symbol, {
            price,
            volume,
            change24h,
            timestamp: Date.now(),
            high24h: parseFloat(ticker.high24h),
            low24h: parseFloat(ticker.low24h)
          });
          
          // Check price alerts
          this.checkPriceAlerts(token.symbol, price);
        }
      } catch (error) {
        console.error('Error processing price feed message:', error);
      }
    });

    ws.on('error', (error) => {
      console.error(`WebSocket error for ${token.symbol}:`, error);
    });

    ws.on('close', () => {
      console.log(`WebSocket closed for ${token.symbol}, attempting to reconnect...`);
      setTimeout(() => this.startTokenPriceFeed(token), 5000);
    });

    this.priceFeeds.set(token.symbol, ws);
  }

  // Update token price in memory
  updateTokenPrice(symbol, priceData) {
    if (!this.marketData.has(symbol)) {
      this.marketData.set(symbol, []);
    }
    
    const prices = this.marketData.get(symbol);
    prices.push(priceData);
    
    // Keep only last 1000 price points
    if (prices.length > 1000) {
      prices.shift();
    }
    
    this.marketData.set(symbol, prices);
  }

  // Get current price for token
  getCurrentPrice(symbol) {
    const prices = this.marketData.get(symbol);
    return prices && prices.length > 0 ? prices[prices.length - 1] : null;
  }

  // Get price history for token
  getPriceHistory(symbol, period = '24h') {
    const prices = this.marketData.get(symbol);
    if (!prices || prices.length === 0) return [];
    
    const now = Date.now();
    let cutoff;
    
    switch (period) {
      case '1h':
        cutoff = now - (60 * 60 * 1000);
        break;
      case '4h':
        cutoff = now - (4 * 60 * 60 * 1000);
        break;
      case '24h':
        cutoff = now - (24 * 60 * 60 * 1000);
        break;
      case '7d':
        cutoff = now - (7 * 24 * 60 * 60 * 1000);
        break;
      default:
        cutoff = now - (24 * 60 * 60 * 1000);
    }
    
    return prices.filter(p => p.timestamp >= cutoff);
  }

  // Calculate technical indicators
  calculateIndicators(symbol, period = '24h') {
    const prices = this.getPriceHistory(symbol, period);
    if (prices.length < 20) return null;
    
    const closePrices = prices.map(p => p.price);
    const volumes = prices.map(p => p.volume);
    
    try {
      // Simple Moving Average (20 period)
      const sma20 = SMA.calculate({ period: 20, values: closePrices });
      const currentSMA = sma20[sma20.length - 1];
      
      // RSI (14 period)
      const rsi = RSI.calculate({ period: 14, values: closePrices });
      const currentRSI = rsi[rsi.length - 1];
      
      // MACD
      const macd = MACD.calculate({
        fastPeriod: 12,
        slowPeriod: 26,
        signalPeriod: 9,
        values: closePrices
      });
      const currentMACD = macd[macd.length - 1];
      
      // Bollinger Bands
      const bb = BollingerBands.calculate({
        period: 20,
        values: closePrices,
        stdDev: 2
      });
      const currentBB = bb[bb.length - 1];
      
      return {
        sma20: currentSMA,
        rsi: currentRSI,
        macd: currentMACD,
        bollingerBands: currentBB,
        price: closePrices[closePrices.length - 1],
        volume: volumes[volumes.length - 1],
        timestamp: Date.now()
      };
    } catch (error) {
      console.error(`Error calculating indicators for ${symbol}:`, error);
      return null;
    }
  }

  // Set price alert
  setPriceAlert(userId, symbol, targetPrice, condition = 'above', callback) {
    const alertId = `${userId}_${symbol}_${Date.now()}`;
    
    this.alerts.set(alertId, {
      userId,
      symbol,
      targetPrice,
      condition,
      callback,
      isActive: true,
      createdAt: Date.now()
    });
    
    console.log(`🔔 Price alert set for ${symbol} at ${targetPrice} (${condition})`);
    return alertId;
  }

  // Check price alerts
  checkPriceAlerts(symbol, currentPrice) {
    for (const [alertId, alert] of this.alerts) {
      if (!alert.isActive || alert.symbol !== symbol) continue;
      
      let shouldTrigger = false;
      
      switch (alert.condition) {
        case 'above':
          shouldTrigger = currentPrice >= alert.targetPrice;
          break;
        case 'below':
          shouldTrigger = currentPrice <= alert.targetPrice;
          break;
        case 'crosses_above':
          // Implementation for crossing above
          break;
        case 'crosses_below':
          // Implementation for crossing below
          break;
      }
      
      if (shouldTrigger) {
        this.triggerPriceAlert(alertId, alert, currentPrice);
      }
    }
  }

  // Trigger price alert
  async triggerPriceAlert(alertId, alert, currentPrice) {
    try {
      console.log(`🚨 Price alert triggered: ${alert.symbol} ${alert.condition} ${alert.targetPrice}`);
      
      // Execute callback
      if (alert.callback) {
        await alert.callback(alert.symbol, currentPrice, alert.targetPrice);
      }
      
      // Deactivate alert
      alert.isActive = false;
      this.alerts.set(alertId, alert);
      
    } catch (error) {
      console.error('Error triggering price alert:', error);
    }
  }

  // Initialize user portfolios
  async initializePortfolios() {
    console.log('💼 Initializing portfolios...');
    
    // This would typically load from database
    // For now, we'll create empty portfolios
  }

  // Get user portfolio
  getUserPortfolio(userId) {
    if (!this.portfolios.has(userId)) {
      this.portfolios.set(userId, {
        userId,
        balances: new Map(),
        openPositions: [],
        closedPositions: [],
        totalValue: 0,
        pnl: 0,
        createdAt: Date.now(),
        lastUpdated: Date.now()
      });
    }
    
    return this.portfolios.get(userId);
  }

  // Update portfolio balance
  updatePortfolioBalance(userId, symbol, amount, type = 'add') {
    const portfolio = this.getUserPortfolio(userId);
    
    if (!portfolio.balances.has(symbol)) {
      portfolio.balances.set(symbol, 0);
    }
    
    const currentBalance = portfolio.balances.get(symbol);
    
    if (type === 'add') {
      portfolio.balances.set(symbol, currentBalance + amount);
    } else if (type === 'subtract') {
      portfolio.balances.set(symbol, Math.max(0, currentBalance - amount));
    }
    
    portfolio.lastUpdated = Date.now();
    this.portfolios.set(userId, portfolio);
    
    return portfolio.balances.get(symbol);
  }

  // Calculate portfolio value
  calculatePortfolioValue(userId) {
    const portfolio = this.getUserPortfolio(userId);
    let totalValue = 0;
    
    for (const [symbol, balance] of portfolio.balances) {
      const currentPrice = this.getCurrentPrice(symbol);
      if (currentPrice) {
        totalValue += balance * currentPrice.price;
      }
    }
    
    portfolio.totalValue = totalValue;
    portfolio.lastUpdated = Date.now();
    this.portfolios.set(userId, portfolio);
    
    return totalValue;
  }

  // Open trading position
  openPosition(userId, symbol, side, amount, price, stopLoss = null, takeProfit = null) {
    const portfolio = this.getUserPortfolio(userId);
    
    // Check if user has enough balance
    const requiredBalance = side === 'buy' ? amount * price : amount;
    const currentBalance = portfolio.balances.get(symbol) || 0;
    
    if (currentBalance < requiredBalance) {
      throw new Error(`Insufficient balance. Required: ${requiredBalance}, Available: ${currentBalance}`);
    }
    
    // Check max open trades
    if (portfolio.openPositions.length >= this.config.maxOpenTrades) {
      throw new Error(`Maximum open trades reached (${this.config.maxOpenTrades})`);
    }
    
    const position = {
      id: `${userId}_${symbol}_${Date.now()}`,
      userId,
      symbol,
      side,
      amount,
      openPrice: price,
      currentPrice: price,
      stopLoss,
      takeProfit,
      status: 'open',
      openedAt: Date.now(),
      pnl: 0,
      pnlPercentage: 0
    };
    
    portfolio.openPositions.push(position);
    
    // Update balance
    if (side === 'buy') {
      this.updatePortfolioBalance(userId, 'USDT', amount * price, 'subtract');
      this.updatePortfolioBalance(userId, symbol, amount, 'add');
    } else {
      this.updatePortfolioBalance(userId, symbol, amount, 'subtract');
      this.updatePortfolioBalance(userId, 'USDT', amount * price, 'add');
    }
    
    this.portfolios.set(userId, portfolio);
    
    console.log(`📈 Position opened: ${side} ${amount} ${symbol} at ${price}`);
    return position;
  }

  // Close trading position
  closePosition(userId, positionId, closePrice) {
    const portfolio = this.getUserPortfolio(userId);
    const positionIndex = portfolio.openPositions.findIndex(p => p.id === positionId);
    
    if (positionIndex === -1) {
      throw new Error('Position not found');
    }
    
    const position = portfolio.openPositions[positionIndex];
    const pnl = position.side === 'buy' 
      ? (closePrice - position.openPrice) * position.amount
      : (position.openPrice - closePrice) * position.amount;
    
    const pnlPercentage = (pnl / (position.openPrice * position.amount)) * 100;
    
    // Update position
    position.status = 'closed';
    position.closePrice = closePrice;
    position.closedAt = Date.now();
    position.pnl = pnl;
    position.pnlPercentage = pnlPercentage;
    
    // Move to closed positions
    portfolio.closedPositions.push(position);
    portfolio.openPositions.splice(positionIndex, 1);
    
    // Update portfolio PnL
    portfolio.pnl += pnl;
    
    // Update balances
    if (position.side === 'buy') {
      this.updatePortfolioBalance(userId, symbol, position.amount, 'subtract');
      this.updatePortfolioBalance(userId, 'USDT', position.amount * closePrice, 'add');
    } else {
      this.updatePortfolioBalance(userId, 'USDT', position.amount * closePrice, 'subtract');
      this.updatePortfolioBalance(userId, symbol, position.amount, 'add');
    }
    
    this.portfolios.set(userId, portfolio);
    
    console.log(`📉 Position closed: ${position.symbol} with PnL: ${pnl.toFixed(4)} (${pnlPercentage.toFixed(2)}%)`);
    return position;
  }

  // Check stop loss and take profit
  checkPositionExits() {
    for (const [userId, portfolio] of this.portfolios) {
      for (const position of portfolio.openPositions) {
        const currentPrice = this.getCurrentPrice(position.symbol);
        if (!currentPrice) continue;
        
        let shouldClose = false;
        let reason = '';
        
        // Check stop loss
        if (position.stopLoss) {
          if (position.side === 'buy' && currentPrice.price <= position.stopLoss) {
            shouldClose = true;
            reason = 'Stop Loss';
          } else if (position.side === 'sell' && currentPrice.price >= position.stopLoss) {
            shouldClose = true;
            reason = 'Stop Loss';
          }
        }
        
        // Check take profit
        if (position.takeProfit && !shouldClose) {
          if (position.side === 'buy' && currentPrice.price >= position.takeProfit) {
            shouldClose = true;
            reason = 'Take Profit';
          } else if (position.side === 'sell' && currentPrice.price <= position.takeProfit) {
            shouldClose = true;
            reason = 'Take Profit';
          }
        }
        
        if (shouldClose) {
          try {
            this.closePosition(userId, position.id, currentPrice.price);
            console.log(`🔄 Position closed automatically: ${reason} - ${position.symbol}`);
          } catch (error) {
            console.error('Error auto-closing position:', error);
          }
        }
      }
    }
  }

  // Start automated trading strategies
  async startAutomatedStrategies() {
    console.log('🤖 Starting automated trading strategies...');
    
    // Start position monitoring
    cron.schedule('*/30 * * * * *', () => {
      this.checkPositionExits();
    });
    
    // Start portfolio rebalancing
    cron.schedule('0 */6 * * *', () => {
      this.rebalancePortfolios();
    });
    
    // Start market analysis
    cron.schedule('0 */1 * * *', () => {
      this.analyzeMarkets();
    });
  }

  // Portfolio rebalancing
  async rebalancePortfolios() {
    console.log('⚖️ Running portfolio rebalancing...');
    
    for (const [userId, portfolio] of this.portfolios) {
      try {
        await this.rebalanceUserPortfolio(userId, portfolio);
      } catch (error) {
        console.error(`Error rebalancing portfolio for user ${userId}:`, error);
      }
    }
  }

  // Rebalance specific user portfolio
  async rebalanceUserPortfolio(userId, portfolio) {
    // This is a simple rebalancing strategy
    // In production, you'd implement more sophisticated strategies
    
    const targetAllocation = {
      'OKB': 0.4,    // 40%
      'ETH': 0.3,    // 30%
      'USDT': 0.2,   // 20%
      'USDC': 0.1    // 10%
    };
    
    const currentValue = this.calculatePortfolioValue(userId);
    if (currentValue === 0) return;
    
    for (const [symbol, targetPercentage] of Object.entries(targetAllocation)) {
      const currentBalance = portfolio.balances.get(symbol) || 0;
      const currentPrice = this.getCurrentPrice(symbol);
      
      if (!currentPrice) continue;
      
      const currentValue = currentBalance * currentPrice.price;
      const targetValue = portfolio.totalValue * targetPercentage;
      const difference = targetValue - currentValue;
      
      if (Math.abs(difference) > portfolio.totalValue * 0.05) { // 5% threshold
        if (difference > 0) {
          // Need to buy
          const amount = difference / currentPrice.price;
          console.log(`🔄 Rebalancing: Buy ${amount.toFixed(4)} ${symbol}`);
          // Implement buy logic here
        } else {
          // Need to sell
          const amount = Math.abs(difference) / currentPrice.price;
          console.log(`🔄 Rebalancing: Sell ${amount.toFixed(4)} ${symbol}`);
          // Implement sell logic here
        }
      }
    }
  }

  // Market analysis
  async analyzeMarkets() {
    console.log('📊 Analyzing markets...');
    
    for (const token of this.supportedTokens) {
      try {
        const indicators = this.calculateIndicators(token.symbol);
        if (!indicators) continue;
        
        // Generate trading signals
        const signals = this.generateTradingSignals(token.symbol, indicators);
        
        // Store analysis results
        this.marketAnalysis.set(token.symbol, {
          indicators,
          signals,
          timestamp: Date.now()
        });
        
      } catch (error) {
        console.error(`Error analyzing ${token.symbol}:`, error);
      }
    }
  }

  // Generate trading signals
  generateTradingSignals(symbol, indicators) {
    const signals = [];
    
    // RSI signals
    if (indicators.rsi < 30) {
      signals.push({ type: 'BUY', strength: 'STRONG', reason: 'RSI oversold', indicator: 'RSI' });
    } else if (indicators.rsi > 70) {
      signals.push({ type: 'SELL', strength: 'STRONG', reason: 'RSI overbought', indicator: 'RSI' });
    }
    
    // MACD signals
    if (indicators.macd && indicators.macd.MACD > indicators.macd.signal) {
      signals.push({ type: 'BUY', strength: 'MEDIUM', reason: 'MACD bullish crossover', indicator: 'MACD' });
    } else if (indicators.macd && indicators.macd.MACD < indicators.macd.signal) {
      signals.push({ type: 'SELL', strength: 'MEDIUM', reason: 'MACD bearish crossover', indicator: 'MACD' });
    }
    
    // Price vs SMA
    if (indicators.price > indicators.sma20) {
      signals.push({ type: 'BUY', strength: 'WEAK', reason: 'Price above SMA20', indicator: 'SMA' });
    } else {
      signals.push({ type: 'SELL', strength: 'WEAK', reason: 'Price below SMA20', indicator: 'SMA' });
    }
    
    return signals;
  }

  // Start market monitoring
  async startMarketMonitoring() {
    console.log('👀 Starting market monitoring...');
    
    // Monitor for extreme market conditions
    cron.schedule('*/5 * * * * *', () => {
      this.monitorMarketConditions();
    });
  }

  // Monitor market conditions
  monitorMarketConditions() {
    for (const token of this.supportedTokens) {
      try {
        const indicators = this.calculateIndicators(token.symbol);
        if (!indicators) continue;
        
        // Check for extreme conditions
        if (indicators.rsi < 20) {
          console.log(`🚨 EXTREME: ${token.symbol} RSI extremely oversold (${indicators.rsi.toFixed(2)})`);
        } else if (indicators.rsi > 80) {
          console.log(`🚨 EXTREME: ${token.symbol} RSI extremely overbought (${indicators.rsi.toFixed(2)})`);
        }
        
        // Check for high volatility
        const prices = this.getPriceHistory(token.symbol, '1h');
        if (prices.length > 10) {
          const returns = [];
          for (let i = 1; i < prices.length; i++) {
            returns.push(Math.abs((prices[i].price - prices[i-1].price) / prices[i-1].price));
          }
          
          const avgReturn = returns.reduce((a, b) => a + b, 0) / returns.length;
          if (avgReturn > 0.05) { // 5% average return per period
            console.log(`⚡ HIGH VOLATILITY: ${token.symbol} average return: ${(avgReturn * 100).toFixed(2)}%`);
          }
        }
        
      } catch (error) {
        console.error(`Error monitoring ${token.symbol}:`, error);
      }
    }
  }

  // Get trading summary
  getTradingSummary(userId) {
    const portfolio = this.getUserPortfolio(userId);
    const currentValue = this.calculatePortfolioValue(userId);
    
    const openPositions = portfolio.openPositions.map(p => ({
      symbol: p.symbol,
      side: p.side,
      amount: p.amount,
      openPrice: p.openPrice,
      currentPrice: this.getCurrentPrice(p.symbol)?.price || p.openPrice,
      pnl: p.pnl,
      pnlPercentage: p.pnlPercentage
    }));
    
    const closedPositions = portfolio.closedPositions.slice(-10); // Last 10
    
    return {
      userId,
      totalValue: currentValue,
      totalPnL: portfolio.pnl,
      openPositions: openPositions.length,
      closedPositions: portfolio.closedPositions.length,
      positions: {
        open: openPositions,
        closed: closedPositions
      },
      lastUpdated: portfolio.lastUpdated
    };
  }

  // Stop trading engine
  stop() {
    console.log('🛑 Stopping trading engine...');
    
    this.isRunning = false;
    
    // Close all WebSocket connections
    for (const [symbol, ws] of this.priceFeeds) {
      ws.close();
    }
    
    console.log('✅ Trading engine stopped');
  }
}

module.exports = TradingEngine;