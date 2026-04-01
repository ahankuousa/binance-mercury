const { createStrategy } = require('./strategies');
const logger = require('../services/logger');

class StrategyManager {
  constructor(binanceService, positionManager) {
    this.strategies = new Map();
    this.binance = binanceService;
    this.positionManager = positionManager;
  }

  async addStrategy(config) {
    const { id, type, symbol, strategyConfig } = config;
    
    if (this.strategies.has(id)) {
      throw new Error(`Strategy ${id} already exists`);
    }

    const strategy = createStrategy(type, {
      symbol,
      ...strategyConfig
    });

    await strategy.initialize(this.binance, this.positionManager);
    this.strategies.set(id, strategy);

    logger.STRATEGY.info('STRATEGY_ADDED', {
      id,
      type,
      symbol,
      config: strategyConfig
    });

    return strategy;
  }

  async removeStrategy(id) {
    const strategy = this.strategies.get(id);
    if (strategy) {
      strategy.stop();
      this.strategies.delete(id);
      logger.STRATEGY.info('STRATEGY_REMOVED', { id });
    }
  }

  async startStrategy(id) {
    const strategy = this.strategies.get(id);
    if (!strategy) {
      throw new Error(`Strategy ${id} not found`);
    }

    strategy.start();
    logger.STRATEGY.info('STRATEGY_STARTED', { id, type: strategy.strategyType });
  }

  async stopStrategy(id) {
    const strategy = this.strategies.get(id);
    if (strategy) {
      strategy.stop();
      logger.STRATEGY.info('STRATEGY_STOPPED', { id });
    }
  }

  async pauseStrategy(id) {
    const strategy = this.strategies.get(id);
    if (strategy) {
      strategy.pause();
      logger.STRATEGY.info('STRATEGY_PAUSED', { id });
    }
  }

  async emergencyStopAll() {
    logger.STRATEGY.critical('EMERGENCY_STOP_ALL', {
      strategyCount: this.strategies.size
    });

    const stopPromises = [];
    for (const [id, strategy] of this.strategies) {
      strategy.stop();
      stopPromises.push(
        this.binance.cancelAllOrders(strategy.symbol)
      );
    }

    await Promise.allSettled(stopPromises);
    
    logger.STRATEGY.info('ALL_STRATEGIES_STOPPED', {
      stoppedCount: this.strategies.size
    });
  }

  async onKlineUpdate(symbol, klineData) {
    for (const [id, strategy] of this.strategies) {
      if (strategy.symbol === symbol && strategy.status === 'running') {
        await strategy.onTick(klineData);
      }
    }
  }

  async onOrderUpdate(order) {
    for (const [id, strategy] of this.strategies) {
      if (strategy.symbol === order.symbol) {
        if (strategy.onOrderFilled) {
          await strategy.onOrderFilled(order);
        }
      }
    }
  }

  getAllStrategies() {
    const result = [];
    for (const [id, strategy] of this.strategies) {
      result.push(strategy.getStatus());
    }
    return result;
  }

  getStrategy(id) {
    return this.strategies.get(id);
  }
}

module.exports = StrategyManager;
