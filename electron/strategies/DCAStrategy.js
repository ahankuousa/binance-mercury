const BaseStrategy = require('./BaseStrategy');

class DCAStrategy extends BaseStrategy {
  constructor(config) {
    super(config);
    this.strategyType = 'dca';
    this.currentLayer = 0;
    this.totalInvestment = 0;
    this.averageCost = 0;
    this.lastDCAExecuteTime = null;
    
    // Default config
    this.config = {
      maxLayers: 5,
      layerSpacingPercent: 5, // Buy every 5% drop
      multiplier: 1.5, // Increase size by 1.5x each layer
      profitTargetPercent: 2,
      maxTotalLossPercent: 10,
      abandonThreshold: 0.7, // Abandon if price drops to 70% of initial
      ...config
    };
  }

  async initialize(binanceService, positionManager) {
    await super.initialize(binanceService, positionManager);
    
    // Get current position if exists
    const position = await this.positionManager.getPosition(this.symbol);
    if (position.quantity > 0) {
      this.averageCost = position.averageCost;
      this.calculateCurrentLayer();
    }
  }

  calculateCurrentLayer() {
    if (this.averageCost === 0) {
      this.currentLayer = 0;
      return;
    }
    
    // Calculate how many layers we've bought
    const initialPrice = this.averageCost;
    let price = initialPrice;
    let layer = 0;
    
    while (layer < this.config.maxLayers) {
      const nextPrice = price * (1 - this.config.layerSpacingPercent / 100);
      // If current price is below this level, we've passed it
      const currentPrice = this.lastPrice || this.averageCost;
      if (currentPrice >= nextPrice) {
        layer++;
        price = nextPrice;
      } else {
        break;
      }
    }
    
    this.currentLayer = layer;
  }

  async onTick(klineData) {
    if (this.status !== 'running') return;
    
    this.lastPrice = klineData.close;
    const position = await this.positionManager.getPosition(this.symbol);
    
    // If no position, start with first layer
    if (position.quantity === 0) {
      this.currentLayer = 0;
      this.totalInvestment = 0;
      this.averageCost = 0;
      
      // Check if we should start
      await this.executeDCABuy(klineData.close);
      return;
    }
    
    // Check for profit taking
    const currentPrice = klineData.close;
    const profitPercent = ((currentPrice - this.averageCost) / this.averageCost) * 100;
    
    if (profitPercent >= this.config.profitTargetPercent) {
      await this.executeDCASell(currentPrice);
      return;
    }
    
    // Check for DCA (buy the dip)
    await this.checkDCA(currentPrice);
  }

  async checkDCA(currentPrice) {
    // Calculate price level for next DCA
    let dcaPrice = this.averageCost;
    for (let i = 0; i < this.currentLayer; i++) {
      dcaPrice *= (1 - this.config.layerSpacingPercent / 100);
    }
    
    // Check if price has dropped to next DCA level
    if (currentPrice <= dcaPrice && this.currentLayer < this.config.maxLayers) {
      // Check total loss limit
      const accountValue = this.positionManager.getAccountValue();
      const totalLossPercent = (this.totalInvestment / accountValue) * 100;
      
      if (totalLossPercent >= this.config.maxTotalLossPercent) {
        this.logger.warn('DCA_MAX_LOSS_REACHED', {
          totalLoss: totalLossPercent,
          maxLoss: this.config.maxTotalLossPercent
        });
        this.stop();
        return;
      }
      
      // Check abandon threshold
      const initialPrice = this.averageCost / Math.pow(1 + this.config.layerSpacingPercent / 100, this.currentLayer);
      if (currentPrice < initialPrice * this.config.abandonThreshold) {
        this.logger.warn('DCA_ABANDON_THRESHOLD', {
          currentPrice,
          threshold: initialPrice * this.config.abandonThreshold,
          initialPrice
        });
        this.stop();
        return;
      }
      
      // Execute DCA
      await this.executeDCABuy(currentPrice);
    }
  }

  async executeDCABuy(currentPrice) {
    // Calculate layer investment
    const baseInvestment = this.positionManager.getAccountValue() * 0.1; // 10% of account
    let layerInvestment = baseInvestment;
    for (let i = 0; i < this.currentLayer; i++) {
      layerInvestment *= this.config.multiplier;
    }
    
    const quantity = parseFloat((layerInvestment / currentPrice).toFixed(6));
    const actualInvestment = quantity * currentPrice;
    
    try {
      await this.binance.placeOrder({
        symbol: this.symbol,
        side: 'BUY',
        type: 'MARKET',
        quantity
      });
      
      // Update tracking
      const newQuantity = (this.averageCost * (this.totalInvestment || 0) + actualInvestment) / currentPrice;
      this.totalInvestment += actualInvestment;
      this.averageCost = currentPrice;
      this.currentLayer++;
      this.lastDCAExecuteTime = Date.now();
      
      this.logger.info('DCA_BUY_EXECUTED', {
        symbol: this.symbol,
        layer: this.currentLayer,
        price: currentPrice,
        quantity,
        investment: actualInvestment,
        averageCost: this.averageCost
      });
    } catch (error) {
      this.logger.error('DCA_BUY_FAILED', { error: error.message });
    }
  }

  async executeDCASell(currentPrice) {
    const position = await this.positionManager.getPosition(this.symbol);
    if (position.quantity <= 0) return;
    
    try {
      await this.binance.placeOrder({
        symbol: this.symbol,
        side: 'SELL',
        type: 'MARKET',
        quantity: position.quantity
      });
      
      const profit = (currentPrice - this.averageCost) * position.quantity;
      
      this.logger.info('DCA_SELL_EXECUTED', {
        symbol: this.symbol,
        price: currentPrice,
        quantity: position.quantity,
        profit,
        totalInvestment: this.totalInvestment
      });
      
      // Reset
      this.currentLayer = 0;
      this.totalInvestment = 0;
      this.averageCost = 0;
    } catch (error) {
      this.logger.error('DCA_SELL_FAILED', { error: error.message });
    }
  }

  getStatus() {
    return {
      ...super.getStatus(),
      currentLayer: this.currentLayer,
      maxLayers: this.config.maxLayers,
      totalInvestment: this.totalInvestment,
      averageCost: this.averageCost,
      lastPrice: this.lastPrice,
      nextDCAPrice: this.calculateNextDCAPrice()
    };
  }

  calculateNextDCAPrice() {
    let price = this.averageCost || this.lastPrice;
    for (let i = 0; i < this.currentLayer; i++) {
      price *= (1 - this.config.layerSpacingPercent / 100);
    }
    return price;
  }
}

module.exports = DCAStrategy;
