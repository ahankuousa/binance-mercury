const BaseStrategy = require('./BaseStrategy');

class GridStrategy extends BaseStrategy {
  constructor(config) {
    super(config);
    this.strategyType = 'grid';
    this.gridLevels = [];
    this.gridOrders = new Map();
    this.paused = false;
    this.lastPrice = 0;
    
    // Default config
    this.config = {
      gridCount: 30,
      investmentPercent: 20,
      priceRangeMin: 0,
      priceRangeMax: 0,
      profitTargetPerGrid: 0.3, // 0.3%
      ...config
    };
  }

  async initialize(binanceService, positionManager) {
    await super.initialize(binanceService, positionManager);
    await this.calculateGridLevels();
  }

  async calculateGridLevels() {
    const currentPrice = await this.binance.getCurrentPrice(this.symbol);
    this.lastPrice = currentPrice;
    
    const { priceRangeMin, priceRangeMax } = this.config;
    
    // If no range specified, use volatility-based calculation
    if (priceRangeMin === 0 && priceRangeMax === 0) {
      const volatility = await this.binance.getVolatility(this.symbol, 7); // 7-day ATR
      const range = currentPrice * volatility * 2;
      this.gridLevels = [];
      
      const gridSpacing = range / this.config.gridCount;
      const startPrice = currentPrice - range / 2;
      
      for (let i = 0; i <= this.config.gridCount; i++) {
        const price = startPrice + (gridSpacing * i);
        const isBuy = price < currentPrice;
        const isSell = price > currentPrice;
        
        this.gridLevels.push({
          level: i,
          price: parseFloat(price.toFixed(2)),
          isBuy,
          isSell,
          filled: false,
          orderId: null
        });
      }
    } else {
      // Use specified range
      const gridSpacing = (priceRangeMax - priceRangeMin) / this.config.gridCount;
      this.gridLevels = [];
      
      for (let i = 0; i <= this.config.gridCount; i++) {
        const price = priceRangeMin + (gridSpacing * i);
        const isBuy = price < currentPrice;
        const isSell = price > currentPrice;
        
        this.gridLevels.push({
          level: i,
          price: parseFloat(price.toFixed(2)),
          isBuy,
          isSell,
          filled: false,
          orderId: null
        });
      }
    }

    this.logger.info('GRID_CALCULATED', {
      symbol: this.symbol,
      gridCount: this.gridLevels.length,
      currentPrice,
      priceRange: { min: priceRangeMin || 'auto', max: priceRangeMax || 'auto' }
    });
  }

  async calculateSignal(klineData) {
    const currentPrice = klineData.close;
    
    // Check if price is out of range
    const gridPrices = this.gridLevels.map(g => g.price);
    const minPrice = Math.min(...gridPrices);
    const maxPrice = Math.max(...gridPrices);
    
    if (currentPrice < minPrice || currentPrice > maxPrice) {
      if (!this.paused) {
        this.paused = true;
        this.logger.warn('GRID_OUT_OF_RANGE', { currentPrice, minPrice, maxPrice });
        // Cancel all grid orders
        await this.cancelAllGridOrders();
      }
      return null;
    }
    
    if (this.paused && currentPrice >= minPrice && currentPrice <= maxPrice) {
      this.paused = false;
      this.logger.info('GRID_RESUMED', { currentPrice });
    }
    
    // Find the grid level closest to current price
    const closestLevel = this.gridLevels.find(g => 
      Math.abs(g.price - currentPrice) < (this.config.priceRangeMax - this.config.priceRangeMin) / this.config.gridCount / 2
    );
    
    if (!closestLevel || closestLevel.filled) return null;
    
    // Check if we should place orders
    const position = await this.positionManager.getPosition(this.symbol);
    
    if (closestLevel.isBuy && !closestLevel.filled) {
      // Place buy order
      const quantity = this.calculateGridQuantity();
      return {
        action: 'buy',
        price: closestLevel.price,
        quantity,
        gridLevel: closestLevel.level
      };
    }
    
    if (closestLevel.isSell && position.quantity > 0 && !closestLevel.filled) {
      // Place sell order
      const quantity = this.calculateGridQuantity();
      return {
        action: 'sell',
        price: closestLevel.price,
        quantity,
        gridLevel: closestLevel.level
      };
    }
    
    return null;
  }

  calculateGridQuantity() {
    const accountValue = this.positionManager.getAccountValue();
    const investment = accountValue * (this.config.investmentPercent / 100);
    const quantityPerGrid = investment / this.config.gridCount;
    return parseFloat((quantityPerGrid / this.lastPrice).toFixed(6));
  }

  async executeSignal(signal) {
    try {
      const order = await this.binance.placeOrder({
        symbol: this.symbol,
        side: signal.action.toUpperCase(),
        type: 'LIMIT',
        quantity: signal.quantity,
        price: signal.price
      });
      
      // Track the order
      if (signal.gridLevel !== undefined) {
        this.gridLevels[signal.gridLevel].orderId = order.orderId;
        if (signal.action === 'buy') {
          this.gridLevels[signal.gridLevel].filled = true;
        }
      }
      
      this.logger.info('GRID_ORDER_PLACED', {
        symbol: this.symbol,
        side: signal.action,
        price: signal.price,
        quantity: signal.quantity,
        orderId: order.orderId
      });
    } catch (error) {
      this.logger.error('GRID_ORDER_FAILED', { error: error.message, signal });
    }
  }

  async cancelAllGridOrders() {
    for (const level of this.gridLevels) {
      if (level.orderId) {
        try {
          await this.binance.cancelOrder(this.symbol, level.orderId);
          level.orderId = null;
        } catch (error) {
          this.logger.error('CANCEL_GRID_ORDER_FAILED', { 
            level: level.level, 
            error: error.message 
          });
        }
      }
    }
  }

  // Called when an order is filled
  async onOrderFilled(order) {
    const level = this.gridLevels.find(g => g.orderId === order.orderId);
    if (level) {
      level.filled = true;
      level.orderId = null;
      
      // Update position
      await this.positionManager.updatePosition(this.symbol, order);
      
      this.logger.info('GRID_LEVEL_FILLED', {
        symbol: this.symbol,
        level: level.level,
        price: level.price,
        side: order.side
      });
    }
  }
}

module.exports = GridStrategy;
