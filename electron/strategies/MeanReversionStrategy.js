const BaseStrategy = require('./BaseStrategy');

class MeanReversionStrategy extends BaseStrategy {
  constructor(config) {
    super(config);
    this.strategyType = 'mean_reversion';
    this.prices = [];
    this.lastBuyTime = null;
    this.minSignalInterval = 4 * 60 * 60 * 1000; // 4 hours minimum between signals
    
    // Default config
    this.config = {
      rsiPeriod: 14,
      rsiOversold: 30,
      rsiOverbought: 70,
      bbPeriod: 20,
      bbStdDev: 2.0,
      klineInterval: '1h',
      orderSizePercent: 10,
      stopLossPercent: 2,
      ...config
    };
  }

  async initialize(binanceService, positionManager) {
    await super.initialize(binanceService, positionManager);
    
    // Fetch historical data for initial calculation
    const klines = await this.binance.getKlines(
      this.symbol, 
      this.config.klineInterval, 
      100
    );
    this.prices = klines.map(k => parseFloat(k.close));
  }

  async onTick(klineData) {
    if (this.status !== 'running') return;
    
    // Add new price
    this.prices.push(klineData.close);
    if (this.prices.length > this.config.bbPeriod + 20) {
      this.prices.shift();
    }
    
    if (this.prices.length < this.config.bbPeriod + 5) return;
    
    const signal = await this.calculateSignal();
    if (signal) {
      await this.executeSignal(signal);
    }
  }

  async calculateSignal() {
    // Check minimum interval
    if (this.lastBuyTime && 
        (Date.now() - this.lastBuyTime) < this.minSignalInterval) {
      return null;
    }
    
    // Calculate RSI
    const rsi = this.calculateRSI();
    
    // Calculate Bollinger Bands
    const bb = this.calculateBollingerBands();
    
    const currentPrice = this.prices[this.prices.length - 1];
    const position = await this.positionManager.getPosition(this.symbol);
    
    // Buy signal: price below lower band AND RSI oversold
    if (currentPrice < bb.lower && rsi < this.config.rsiOversold) {
      return {
        action: 'buy',
        price: currentPrice,
        quantity: this.calculateQuantity(),
        reason: `RSI ${rsi.toFixed(2)} < ${this.config.rsiOversold}, Price below lower band`,
        indicators: { rsi, bb }
      };
    }
    
    // Sell signal: price above upper band OR RSI overbought OR stop loss
    if (position.quantity > 0) {
      const avgCost = position.averageCost;
      const pnlPercent = ((currentPrice - avgCost) / avgCost) * 100;
      
      if (currentPrice > bb.upper || rsi > this.config.rsiOverbought) {
        return {
          action: 'sell',
          price: currentPrice,
          quantity: position.quantity,
          reason: pnlPercent > 0 ? 'Take profit' : 'RSI overbought',
          indicators: { rsi, bb, pnlPercent }
        };
      }
      
      // Stop loss
      if (pnlPercent < -this.config.stopLossPercent) {
        return {
          action: 'sell',
          price: currentPrice,
          quantity: position.quantity,
          reason: `Stop loss triggered: ${pnlPercent.toFixed(2)}%`,
          indicators: { rsi, bb, pnlPercent }
        };
      }
    }
    
    return null;
  }

  calculateRSI() {
    const period = this.config.rsiPeriod;
    const prices = this.prices.slice(-period - 1);
    
    let gains = 0;
    let losses = 0;
    
    for (let i = 1; i < prices.length; i++) {
      const change = prices[i] - prices[i - 1];
      if (change > 0) gains += change;
      else losses -= change;
    }
    
    const avgGain = gains / period;
    const avgLoss = losses / period;
    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
  }

  calculateBollingerBands() {
    const period = this.config.bbPeriod;
    const stdDev = this.config.bbStdDev;
    const prices = this.prices.slice(-period);
    
    const sma = prices.reduce((a, b) => a + b, 0) / period;
    const squaredDiffs = prices.map(p => Math.pow(p - sma, 2));
    const variance = squaredDiffs.reduce((a, b) => a + b, 0) / period;
    const std = Math.sqrt(variance);
    
    return {
      upper: sma + (std * stdDev),
      middle: sma,
      lower: sma - (std * stdDev)
    };
  }

  calculateQuantity() {
    const accountValue = this.positionManager.getAccountValue();
    return parseFloat(((accountValue * this.config.orderSizePercent / 100) / this.prices[this.prices.length - 1]).toFixed(6));
  }
}

module.exports = MeanReversionStrategy;
