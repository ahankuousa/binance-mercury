class PositionManager {
  constructor(binanceRest, database) {
    this.binance = binanceRest;
    this.db = database;
    this.positions = new Map();
    this.listeners = new Set();
    this.isInitialized = false;
  }

  async initialize() {
    // Load positions from Binance account
    await this.syncFromBinance();
    this.isInitialized = true;
    console.log('[PositionManager] Initialized with', this.positions.size, 'positions');
  }

  async syncFromBinance() {
    try {
      const account = await this.binance.getAccount();
      
      account.balances.forEach(balance => {
        const free = parseFloat(balance.free);
        const locked = parseFloat(balance.locked);
        const total = free + locked;
        
        if (total > 0.00000001) { // Ignore dust
          const symbol = balance.asset + 'USDT';
          if (balance.asset !== 'USDT') {
            this.positions.set(balance.asset, {
              asset: balance.asset,
              free,
              locked,
              total,
              inPositions: true
            });
          }
        }
      });
    } catch (error) {
      console.error('[PositionManager] Sync failed:', error.message);
    }
  }

  getPosition(asset) {
    return this.positions.get(asset) || { asset, free: 0, locked: 0, total: 0, inPositions: false };
  }

  async updatePosition(symbol, order) {
    const baseAsset = symbol.replace('USDT', '');
    const position = this.getPosition(baseAsset);

    if (order.side === 'BUY') {
      const newTotal = position.total + parseFloat(order.executedQty || order.quantity);
      this.positions.set(baseAsset, {
        ...position,
        total: newTotal,
        free: newTotal - position.locked
      });
    } else if (order.side === 'SELL') {
      const newTotal = Math.max(0, position.total - parseFloat(order.executedQty || order.quantity));
      this.positions.set(baseAsset, {
        ...position,
        total: newTotal,
        free: newTotal - position.locked
      });
    }

    // Notify listeners
    this.listeners.forEach(cb => cb(symbol, this.getPosition(baseAsset)));
  }

  async checkConflict(symbol, side, quantity, priority) {
    const baseAsset = symbol.replace('USDT', '');
    const position = this.getPosition(baseAsset);

    // Check if another strategy has a position
    if (position.locked && position.locked > 0) {
      return {
        blocked: true,
        reason: `Position already locked by another strategy`
      };
    }

    // Check position limit
    const accountValue = await this.getAccountValue();
    const positionValue = parseFloat(position.total) * await this.binance.getCurrentPrice(symbol);
    const positionPercent = (positionValue / accountValue) * 100;

    const maxPositionPercent = this.db.getSetting('risk_single_symbol_max', 20);
    if (positionPercent > maxPositionPercent) {
      return {
        blocked: true,
        reason: `Position exceeds ${maxPositionPercent}% limit (current: ${positionPercent.toFixed(2)}%)`
      };
    }

    return { blocked: false };
  }

  async getAccountValue() {
    try {
      const balances = await this.binance.getBalance();
      let total = 0;
      
      for (const balance of balances) {
        if (balance.asset === 'USDT') {
          total += parseFloat(balance.free) + parseFloat(balance.locked);
        } else {
          const price = await this.binance.getCurrentPrice(balance.asset + 'USDT').catch(() => 0);
          total += (parseFloat(balance.free) + parseFloat(balance.locked)) * price;
        }
      }
      
      return total;
    } catch (error) {
      console.error('[PositionManager] Get account value failed:', error.message);
      return 0;
    }
  }

  addListener(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  getAllPositions() {
    return Array.from(this.positions.values());
  }

  clear() {
    this.positions.clear();
    this.isInitialized = false;
  }
}

module.exports = PositionManager;
