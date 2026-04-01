// Base class for all trading strategies
class BaseStrategy {
  constructor(config) {
    this.config = config;
    this.status = 'stopped'; // stopped, running, paused
    this.symbol = config.symbol;
    this.strategyType = config.strategyType;
    this.lastSignal = null;
    this.lastActionTime = null;
    this.position = { quantity: 0, averageCost: 0 };
  }

  async initialize(binanceService, positionManager) {
    this.binance = binanceService;
    this.positionManager = positionManager;
    this.logger = require('../services/logger').STRATEGY;
  }

  // Template method - override in subclasses
  async onTick(klineData) {
    if (this.status !== 'running') return;
    
    const signal = await this.calculateSignal(klineData);
    if (signal && signal !== this.lastSignal) {
      await this.executeSignal(signal);
      this.lastSignal = signal;
    }
  }

  // Override in subclasses
  async calculateSignal(klineData) {
    throw new Error('calculateSignal must be implemented');
  }

  async executeSignal(signal) {
    this.logger.info('SIGNAL_DETECTED', {
      strategy: this.strategyType,
      symbol: this.symbol,
      signal,
      position: this.position
    });

    if (signal.action === 'buy') {
      await this.executeBuy(signal);
    } else if (signal.action === 'sell') {
      await this.executeSell(signal);
    }
  }

  async executeBuy(signal) {
    // Check position manager for conflict
    const conflict = await this.positionManager.checkConflict(
      this.symbol, 
      'buy', 
      signal.quantity,
      this.config.priority || 5
    );
    
    if (conflict.blocked) {
      this.logger.warn('SIGNAL_BLOCKED', { reason: conflict.reason });
      return;
    }

    await this.binance.placeOrder({
      symbol: this.symbol,
      side: 'BUY',
      type: 'LIMIT',
      quantity: signal.quantity,
      price: signal.price
    });
  }

  async executeSell(signal) {
    if (this.position.quantity <= 0) {
      this.logger.warn('SELL_NO_POSITION', { symbol: this.symbol });
      return;
    }

    await this.binance.placeOrder({
      symbol: this.symbol,
      side: 'SELL',
      type: 'LIMIT',
      quantity: signal.quantity || this.position.quantity,
      price: signal.price
    });
  }

  start() {
    this.status = 'running';
    this.logger.info('STRATEGY_STARTED', { strategy: this.strategyType, symbol: this.symbol });
  }

  stop() {
    this.status = 'stopped';
    this.lastSignal = null;
    this.logger.info('STRATEGY_STOPPED', { strategy: this.strategyType, symbol: this.symbol });
  }

  pause() {
    this.status = 'paused';
    this.logger.info('STRATEGY_PAUSED', { strategy: this.strategyType, symbol: this.symbol });
  }

  getStatus() {
    return {
      type: this.strategyType,
      symbol: this.symbol,
      status: this.status,
      position: this.position,
      config: this.config
    };
  }
}

module.exports = BaseStrategy;
