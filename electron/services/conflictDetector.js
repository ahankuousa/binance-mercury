const logger = require('./logger');

class ConflictDetector {
  constructor() {
    this.activeStrategies = new Map();
    this.strategyAssets = new Map(); // asset -> strategy[]
  }

  registerStrategy(strategyId, config) {
    this.activeStrategies.set(strategyId, {
      ...config,
      registeredAt: Date.now()
    });

    // Track which assets this strategy trades
    const assets = config.assets || [config.symbol];
    for (const asset of assets) {
      if (!this.strategyAssets.has(asset)) {
        this.strategyAssets.set(asset, []);
      }
      this.strategyAssets.get(asset).push(strategyId);
    }

    logger.STRATEGY.info('strategy_registered', { strategyId, assets });
  }

  unregisterStrategy(strategyId) {
    const strategy = this.activeStrategies.get(strategyId);
    if (!strategy) return;

    // Remove from asset tracking
    const assets = strategy.assets || [strategy.symbol];
    for (const asset of assets) {
      const strategies = this.strategyAssets.get(asset);
      if (strategies) {
        this.strategyAssets.set(asset, strategies.filter(id => id !== strategyId));
      }
    }

    this.activeStrategies.delete(strategyId);
    logger.STRATEGY.info('strategy_unregistered', { strategyId });
  }

  checkConflict(strategyId, symbol, side) {
    const conflicts = [];
    const asset = symbol.replace('USDT', '');
    const competingStrategies = this.strategyAssets.get(asset) || [];

    for (const compId of competingStrategies) {
      if (compId === strategyId) continue;
      
      const compStrategy = this.activeStrategies.get(compId);
      if (compStrategy) {
        conflicts.push({
          strategyId: compId,
          strategyType: compStrategy.type,
          side: compStrategy.side
        });
      }
    }

    if (conflicts.length > 0) {
      logger.STRATEGY.warn('strategy_conflict_detected', { 
        strategyId, 
        symbol, 
        side, 
        conflicts 
      });
    }

    return {
      hasConflict: conflicts.length > 0,
      conflicts
    };
  }

  getActiveStrategies() {
    return Array.from(this.activeStrategies.entries()).map(([id, config]) => ({
      id,
      ...config
    }));
  }

  getStrategiesForAsset(asset) {
    return (this.strategyAssets.get(asset) || []).map(id => ({
      id,
      ...this.activeStrategies.get(id)
    }));
  }
}

module.exports = new ConflictDetector();
