const BaseStrategy = require('./BaseStrategy');

class TrendFollowStrategy extends BaseStrategy {
  constructor(config) {
    super(config);
    this.strategyType = 'trend_follow';
    this.prices = [];
    this.lastTradeTime = null;
    this.tradingCooldown = 2 * 60 * 60 * 1000; // 2 hours between trades
    
    // Default config
    this.config = {
      macdFast: 12,
      macdSlow: 26,
      macdSignal: 9,
      emaPeriod: 200,
      klineInterval: '4h',
      orderSizePercent: 10,
      trailingStopPercent: 2,
      fixedStopPercent: 3,
      ...config
    };
    
    this.trailingStopPrice = null;
    this.highestPriceSinceEntry = 0;
  }

  async initialize(binanceService, positionManager) {
    await super.initialize(binanceService, positionManager);
    
    // Fetch enough data for EMA200
    const klines = await this.binance.getKlines(
      this.symbol, 
      this.config.klineInterval, 
      this.config.emaPeriod + 50
    );
    this.prices = klines.map(k => parseFloat(k.close));
  }

  async onTick(klineData) {
    if (this.status !== 'running') return;
    
    this.prices.push(klineData.close);
    if (this.prices.length > this.config.emaPeriod + 50) {
      this.prices.shift();
    }
    
    if (this.prices.length < this.config.emaPeriod + 5) return;
    
    const signal = await this.calculateSignal();
    if (signal) {
      await this.executeSignal(signal);
    }
    
    // Update trailing stop
    await this.updateTrailingStop(klineData.close);
  }

  async calculateSignal() {
    const currentPrice = this.prices[this.prices.length - 1];
    const position = await this.positionManager.getPosition(this.symbol);
    
    // Check cooldown
    if (this.lastTradeTime && 
        (Date.now() - this.lastTradeTime) < this.tradingCooldown) {
      return null;
    }
    
    // Calculate EMA200
    const ema200 = this.calculateEMA(this.config.emaPeriod);
    
    // Trend filter: only trade when price is above EMA200
    const isUptrend = currentPrice > ema200;
    
    // Calculate MACD
    const macd = this.calculateMACD();
    
    // Previous MACD values for crossover detection
    const prevMacdLine = this.macdHistory[this.macdHistory.length - 2];
    const prevSignalLine = this.signalHistory[this.signalHistory.length - 2];
    
    if (!position.quantity && isUptrend) {
      // Golden cross - MACD crosses above signal line
      if (macd.macd > macd.signal && 
          prevMacdLine <= prevSignalLine) {
        return {
          action: 'buy',
          price: currentPrice,
          quantity: this.calculateQuantity(),
          reason: 'MACD Golden Cross in uptrend',
          indicators: { macd, ema200, trend: 'up' }
        };
      }
    }
    
    if (position.quantity > 0) {
      // Death cross - MACD crosses below signal line
      if (macd.macd < macd.signal && 
          prevMacdLine >= prevSignalLine) {
        return {
          action: 'sell',
          price: currentPrice,
          quantity: position.quantity,
          reason: 'MACD Death Cross',
          indicators: { macd }
        };
      }
      
      // Stop loss check
      const avgCost = position.averageCost;
      if (currentPrice < avgCost * (1 - this.config.fixedStopPercent / 100)) {
        return {
          action: 'sell',
          price: currentPrice,
          quantity: position.quantity,
          reason: 'Fixed stop loss',
          indicators: { loss: ((currentPrice - avgCost) / avgCost * 100).toFixed(2) + '%' }
        };
      }
    }
    
    return null;
  }

  calculateEMA(period) {
    const prices = this.prices.slice(-period);
    const multiplier = 2 / (period + 1);
    let ema = prices.slice(0, period).reduce((a, b) => a + b, 0) / period;
    
    for (let i = period; i < prices.length; i++) {
      ema = (prices[i] - ema) * multiplier + ema;
    }
    
    return ema;
  }

  calculateMACD() {
    const fastEMA = this.calculateEMAForMACD(this.config.macdFast);
    const slowEMA = this.calculateEMAForMACD(this.config.macdSlow);
    
    if (!this.macdHistory) {
      this.macdHistory = [];
      this.signalHistory = [];
    }
    
    const macdLine = fastEMA - slowEMA;
    this.macdHistory.push(macdLine);
    
    // Calculate signal line (EMA of MACD)
    const signalLine = this.macdHistory.slice(-this.config.macdSignal)
      .reduce((a, b) => a + b, 0) / this.config.macdSignal;
    this.signalHistory.push(signalLine);
    
    if (this.macdHistory.length > 50) {
      this.macdHistory.shift();
      this.signalHistory.shift();
    }
    
    return {
      macd: macdLine,
      signal: signalLine,
      histogram: macdLine - signalLine
    };
  }

  calculateEMAForMACD(period) {
    const prices = this.prices.slice(-period);
    const multiplier = 2 / (period + 1);
    let ema = prices[0];
    
    for (let i = 1; i < prices.length; i++) {
      ema = (prices[i] - ema) * multiplier + ema;
    }
    
    return ema;
  }

  async updateTrailingStop(currentPrice) {
    const position = await this.positionManager.getPosition(this.symbol);
    if (position.quantity <= 0) {
      this.trailingStopPrice = null;
      this.highestPriceSinceEntry = 0;
      return;
    }
    
    if (currentPrice > this.highestPriceSinceEntry) {
      this.highestPriceSinceEntry = currentPrice;
      this.trailingStopPrice = currentPrice * (1 - this.config.trailingStopPercent / 100);
    }
    
    // Check if trailing stop triggered
    if (this.trailingStopPrice && currentPrice < this.trailingStopPrice) {
      await this.executeSignal({
        action: 'sell',
        price: currentPrice,
        quantity: position.quantity,
        reason: 'Trailing stop triggered'
      });
    }
  }

  calculateQuantity() {
    const accountValue = this.positionManager.getAccountValue();
    return parseFloat(((accountValue * this.config.orderSizePercent / 100) / this.prices[this.prices.length - 1]).toFixed(6));
  }
}

module.exports = TrendFollowStrategy;
