// Trading Configuration File
// Contains all trading parameters, strategies, and risk management settings

module.exports = {
  // Trading Engine Configuration
  trading: {
    // Position Management
    maxOpenPositions: 5,
    maxPositionSize: 0.1, // 10% of portfolio
    minPositionSize: 0.01, // 1% of portfolio
    
    // Risk Management
    maxRiskPerTrade: 0.02, // 2% risk per trade
    maxDailyLoss: 0.05, // 5% max daily loss
    maxPortfolioRisk: 0.15, // 15% max portfolio risk
    
    // Stop Loss & Take Profit
    defaultStopLoss: 0.05, // 5% default stop loss
    defaultTakeProfit: 0.1, // 10% default take profit
    trailingStop: true,
    trailingStopDistance: 0.02, // 2% trailing stop distance
    
    // Slippage & Fees
    maxSlippage: 0.02, // 2% max slippage
    tradingFee: 0.001, // 0.1% trading fee
    gasLimit: 300000, // Gas limit for transactions
    
    // Order Types
    supportedOrderTypes: ['market', 'limit', 'stop_loss', 'take_profit'],
    defaultOrderType: 'market',
    
    // Timeouts
    orderTimeout: 30000, // 30 seconds
    priceUpdateInterval: 1000, // 1 second
    positionCheckInterval: 30000, // 30 seconds
  },

  // Technical Analysis Configuration
  technicalAnalysis: {
    // RSI Settings
    rsi: {
      period: 14,
      oversold: 30,
      overbought: 70,
      extremeOversold: 20,
      extremeOverbought: 80
    },
    
    // MACD Settings
    macd: {
      fastPeriod: 12,
      slowPeriod: 26,
      signalPeriod: 9
    },
    
    // Moving Averages
    movingAverages: {
      sma: [20, 50, 200],
      ema: [12, 26, 50],
      wma: [20]
    },
    
    // Bollinger Bands
    bollingerBands: {
      period: 20,
      standardDeviation: 2
    },
    
    // Stochastic
    stochastic: {
      kPeriod: 14,
      dPeriod: 3,
      oversold: 20,
      overbought: 80
    },
    
    // Volume Indicators
    volume: {
      vwapPeriod: 20,
      obvEnabled: true,
      moneyFlowIndex: 14
    }
  },

  // Trading Strategies Configuration
  strategies: {
    // Trend Following Strategy
    trendFollowing: {
      enabled: true,
      name: "Trend Following",
      description: "Follows established market trends using moving averages",
      parameters: {
        shortMA: 20,
        longMA: 50,
        confirmationPeriod: 3,
        minTrendStrength: 0.6
      },
      signals: {
        buy: "Price above both MAs with upward slope",
        sell: "Price below both MAs with downward slope",
        hold: "Price between MAs or unclear trend"
      }
    },
    
    // Mean Reversion Strategy
    meanReversion: {
      enabled: true,
      name: "Mean Reversion",
      description: "Trades against extreme price movements",
      parameters: {
        lookbackPeriod: 20,
        standardDeviations: 2,
        minReversionStrength: 0.7
      },
      signals: {
        buy: "Price below lower Bollinger Band",
        sell: "Price above upper Bollinger Band",
        hold: "Price within normal range"
      }
    },
    
    // Momentum Strategy
    momentum: {
      enabled: true,
      name: "Momentum",
      description: "Captures strong price momentum",
      parameters: {
        rsiPeriod: 14,
        macdFast: 12,
        macdSlow: 26,
        volumeThreshold: 1.5
      },
      signals: {
        buy: "RSI > 50, MACD positive, high volume",
        sell: "RSI < 50, MACD negative, high volume",
        hold: "Mixed signals or low momentum"
      }
    },
    
    // Breakout Strategy
    breakout: {
      enabled: true,
      name: "Breakout",
      description: "Trades breakouts from key levels",
      parameters: {
        resistanceLevels: 3,
        supportLevels: 3,
        breakoutThreshold: 0.02,
        volumeConfirmation: true
      },
      signals: {
        buy: "Price breaks above resistance with volume",
        sell: "Price breaks below support with volume",
        hold: "Price within range or weak breakout"
      }
    }
  },

  // Portfolio Management
  portfolio: {
    // Asset Allocation
    targetAllocation: {
      'OKB': 0.4,    // 40%
      'ETH': 0.3,    // 30%
      'USDT': 0.2,   // 20%
      'USDC': 0.1    // 10%
    },
    
    // Rebalancing
    rebalancing: {
      enabled: true,
      frequency: '6h', // Every 6 hours
      threshold: 0.05, // 5% deviation threshold
      maxRebalanceSize: 0.2 // 20% max rebalance size
    },
    
    // Diversification
    diversification: {
      maxSingleAsset: 0.5, // 50% max in single asset
      minAssets: 3,
      correlationThreshold: 0.7
    }
  },

  // Risk Management Rules
  riskManagement: {
    // Position Sizing
    positionSizing: {
      method: 'kelly', // 'fixed', 'kelly', 'martingale'
      maxRiskPerPosition: 0.02,
      maxTotalRisk: 0.1
    },
    
    // Stop Loss Rules
    stopLoss: {
      enabled: true,
      method: 'trailing', // 'fixed', 'trailing', 'atr'
      maxDrawdown: 0.15,
      timeBasedStop: true,
      maxHoldTime: '7d' // 7 days
    },
    
    // Take Profit Rules
    takeProfit: {
      enabled: true,
      method: 'fixed', // 'fixed', 'trailing', 'atr'
      partialTakeProfit: true,
      partialAmounts: [0.3, 0.3, 0.4] // 30%, 30%, 40%
    },
    
    // Correlation Rules
    correlation: {
      maxCorrelatedPositions: 2,
      correlationThreshold: 0.7,
      sectorLimits: {
        'DeFi': 0.4,
        'Layer1': 0.3,
        'Stablecoins': 0.3
      }
    }
  },

  // Market Data Configuration
  marketData: {
    // Price Feeds
    priceFeeds: {
      primary: 'okx',
      backup: ['binance', 'coinbase'],
      updateInterval: 1000, // 1 second
      maxRetries: 3
    },
    
    // Historical Data
    historicalData: {
      maxDataPoints: 1000,
      timeframes: ['1m', '5m', '15m', '1h', '4h', '1d'],
      storageMethod: 'memory' // 'memory', 'database', 'file'
    },
    
    // Market Hours
    marketHours: {
      tradingHours: '24/7',
      maintenanceWindow: '02:00-03:00 UTC',
      holidayCalendar: []
    }
  },

  // Notification Settings
  notifications: {
    // Price Alerts
    priceAlerts: {
      enabled: true,
      channels: ['telegram', 'email'],
      updateFrequency: '5m',
      maxAlertsPerUser: 10
    },
    
    // Trading Notifications
    tradingNotifications: {
      positionOpened: true,
      positionClosed: true,
      stopLossTriggered: true,
      takeProfitTriggered: true,
      portfolioRebalanced: true
    },
    
    // Risk Alerts
    riskAlerts: {
      highDrawdown: true,
      largeLoss: true,
      unusualVolume: true,
      marketVolatility: true
    }
  },

  // Performance Metrics
  performance: {
    // Key Metrics
    metrics: [
      'totalReturn',
      'sharpeRatio',
      'maxDrawdown',
      'winRate',
      'profitFactor',
      'averageTrade',
      'riskAdjustedReturn'
    ],
    
    // Benchmarking
    benchmarks: {
      enabled: true,
      reference: ['BTC', 'ETH', 'SPY'],
      comparisonPeriod: '1y'
    },
    
    // Reporting
    reporting: {
      frequency: 'daily',
      format: 'json',
      includeCharts: true,
      emailReports: false
    }
  },

  // API Configuration
  api: {
    // Rate Limits
    rateLimits: {
      requestsPerMinute: 60,
      requestsPerHour: 1000,
      burstLimit: 10
    },
    
    // Timeouts
    timeouts: {
      request: 10000, // 10 seconds
      connection: 5000, // 5 seconds
      response: 30000 // 30 seconds
    },
    
    // Retry Logic
    retry: {
      maxRetries: 3,
      retryDelay: 1000, // 1 second
      exponentialBackoff: true
    }
  },

  // Environment Specific Settings
  environments: {
    development: {
      logging: 'debug',
      tradingEnabled: false,
      paperTrading: true,
      riskMultiplier: 0.1
    },
    
    staging: {
      logging: 'info',
      tradingEnabled: false,
      paperTrading: true,
      riskMultiplier: 0.5
    },
    
    production: {
      logging: 'warn',
      tradingEnabled: true,
      paperTrading: false,
      riskMultiplier: 1.0
    }
  }
};