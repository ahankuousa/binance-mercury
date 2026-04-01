const Database = require('better-sqlite3');
const path = require('path');
const { app } = require('electron');
const fs = require('fs');

class DatabaseService {
  constructor() {
    this.db = null;
  }

  initialize() {
    const dbPath = path.join(app.getPath('userData'), 'binance-mercury.db');
    
    // Ensure directory exists
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    
    this.createTables();
    this.seedDefaultData();
    
    console.log('[DB] Database initialized at:', dbPath);
    return this;
  }

  createTables() {
    // Settings
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        key TEXT UNIQUE NOT NULL,
        value TEXT NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Strategy templates
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS strategy_templates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        strategy_type TEXT NOT NULL,
        template_name TEXT NOT NULL,
        config TEXT NOT NULL,
        description TEXT,
        is_preset BOOLEAN DEFAULT FALSE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // Strategy instances
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS strategy_instances (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        instance_name TEXT NOT NULL,
        strategy_type TEXT NOT NULL,
        symbol TEXT NOT NULL,
        config TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'stopped',
        priority INTEGER DEFAULT 5,
        max_position_percent REAL DEFAULT 20,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        started_at DATETIME,
        stopped_at DATETIME,
        last_triggered_at DATETIME
      )
    `);

    // Orders
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        client_order_id TEXT UNIQUE NOT NULL,
        binance_order_id TEXT,
        symbol TEXT NOT NULL,
        side TEXT NOT NULL,
        type TEXT NOT NULL,
        price REAL,
        stop_price REAL,
        quantity REAL NOT NULL,
        quote_quantity REAL,
        status TEXT NOT NULL,
        filled_quantity REAL DEFAULT 0,
        avg_fill_price REAL,
        strategy_type TEXT,
        is_testnet BOOLEAN DEFAULT FALSE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        filled_at DATETIME,
        canceled_at DATETIME
      )
    `);

    // Create indexes
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_orders_symbol ON orders(symbol)`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)`);

    // System logs
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS system_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        level TEXT NOT NULL,
        category TEXT NOT NULL,
        action TEXT NOT NULL,
        detail TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_logs_created ON system_logs(created_at DESC)`);
  }

  seedDefaultData() {
    // Check if templates already exist
    const count = this.db.prepare('SELECT COUNT(*) as c FROM strategy_templates WHERE is_preset = 1').get();
    if (count.c > 0) return;

    // Insert default strategy templates
    const insert = this.db.prepare(`
      INSERT INTO strategy_templates (strategy_type, template_name, config, description, is_preset)
      VALUES (?, ?, ?, ?, 1)
    `);

    // Grid templates
    insert.run('grid', 'conservative', JSON.stringify({
      gridCount: 10, investmentPercent: 10, profitTargetPerGrid: 0.5
    }), '保守型');
    insert.run('grid', 'balanced', JSON.stringify({
      gridCount: 30, investmentPercent: 20, profitTargetPerGrid: 0.3
    }), '平衡型');
    insert.run('grid', 'aggressive', JSON.stringify({
      gridCount: 50, investmentPercent: 40, profitTargetPerGrid: 0.2
    }), '積極型');

    // Mean reversion templates
    insert.run('mean_reversion', 'conservative', JSON.stringify({
      rsiPeriod: 14, rsiOversold: 30, rsiOverbought: 70, bbPeriod: 20, bbStdDev: 2.0
    }), '保守型');
    insert.run('mean_reversion', 'balanced', JSON.stringify({
      rsiPeriod: 14, rsiOversold: 30, rsiOverbought: 70, bbPeriod: 20, bbStdDev: 2.0
    }), '平衡型');
    insert.run('mean_reversion', 'aggressive', JSON.stringify({
      rsiPeriod: 21, rsiOversold: 25, rsiOverbought: 75, bbPeriod: 20, bbStdDev: 2.5
    }), '積極型');

    // Trend follow templates
    insert.run('trend_follow', 'conservative', JSON.stringify({
      macdFast: 12, macdSlow: 26, macdSignal: 9, emaPeriod: 200, stopLossPercent: 2
    }), '保守型');
    insert.run('trend_follow', 'balanced', JSON.stringify({
      macdFast: 12, macdSlow: 26, macdSignal: 9, emaPeriod: 200, stopLossPercent: 3
    }), '平衡型');
    insert.run('trend_follow', 'aggressive', JSON.stringify({
      macdFast: 8, macdSlow: 24, macdSignal: 9, emaPeriod: 100, stopLossPercent: 5
    }), '積極型');

    // DCA templates
    insert.run('dca', 'conservative', JSON.stringify({
      maxLayers: 3, layerSpacingPercent: 5, multiplier: 1.5, profitTargetPercent: 2
    }), '保守型');
    insert.run('dca', 'balanced', JSON.stringify({
      maxLayers: 5, layerSpacingPercent: 5, multiplier: 1.5, profitTargetPercent: 2
    }), '平衡型');
    insert.run('dca', 'aggressive', JSON.stringify({
      maxLayers: 10, layerSpacingPercent: 3, multiplier: 2.0, profitTargetPercent: 1.5
    }), '積極型');

    console.log('[DB] Seeded default strategy templates');
  }

  // Settings methods
  getSetting(key, defaultValue = null) {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
    return row ? JSON.parse(row.value) : defaultValue;
  }

  setSetting(key, value) {
    this.db.prepare(`
      INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = ?, updated_at = CURRENT_TIMESTAMP
    `).run(key, JSON.stringify(value), JSON.stringify(value));
  }

  // Strategy instance methods
  getStrategyInstances() {
    return this.db.prepare('SELECT * FROM strategy_instances ORDER BY created_at DESC').all();
  }

  getStrategyInstance(id) {
    return this.db.prepare('SELECT * FROM strategy_instances WHERE id = ?').get(id);
  }

  createStrategyInstance(data) {
    const stmt = this.db.prepare(`
      INSERT INTO strategy_instances (instance_name, strategy_type, symbol, config, status, priority)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(
      data.instanceName,
      data.strategyType,
      data.symbol,
      JSON.stringify(data.config),
      data.status || 'stopped',
      data.priority || 5
    );
    return result.lastInsertRowid;
  }

  updateStrategyInstance(id, data) {
    const updates = [];
    const values = [];
    
    if (data.status) { updates.push('status = ?'); values.push(data.status); }
    if (data.startedAt) { updates.push('started_at = ?'); values.push(data.startedAt); }
    if (data.stoppedAt) { updates.push('stopped_at = ?'); values.push(data.stoppedAt); }
    if (data.lastTriggeredAt) { updates.push('last_triggered_at = ?'); values.push(data.lastTriggeredAt); }
    
    if (updates.length === 0) return;
    
    values.push(id);
    this.db.prepare(`UPDATE strategy_instances SET ${updates.join(', ')} WHERE id = ?`).run(...values);
  }

  deleteStrategyInstance(id) {
    this.db.prepare('DELETE FROM strategy_instances WHERE id = ?').run(id);
  }

  // Order methods
  createOrder(order) {
    const stmt = this.db.prepare(`
      INSERT INTO orders (client_order_id, binance_order_id, symbol, side, type, price, quantity, status, strategy_type)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    return stmt.run(
      order.clientOrderId,
      order.binanceOrderId || null,
      order.symbol,
      order.side,
      order.type,
      order.price || null,
      order.quantity,
      order.status || 'pending',
      order.strategyType || null
    ).lastInsertRowid;
  }

  updateOrder(clientOrderId, data) {
    const updates = [];
    const values = [];
    
    if (data.status) { updates.push('status = ?'); values.push(data.status); }
    if (data.binanceOrderId) { updates.push('binance_order_id = ?'); values.push(data.binanceOrderId); }
    if (data.filledQuantity !== undefined) { updates.push('filled_quantity = ?'); values.push(data.filledQuantity); }
    if (data.avgFillPrice !== undefined) { updates.push('avg_fill_price = ?'); values.push(data.avgFillPrice); }
    if (data.filledAt) { updates.push('filled_at = ?'); values.push(data.filledAt); }
    if (data.canceledAt) { updates.push('canceled_at = ?'); values.push(data.canceledAt); }
    
    updates.push('updated_at = CURRENT_TIMESTAMP');
    values.push(clientOrderId);
    
    this.db.prepare(`UPDATE orders SET ${updates.join(', ')} WHERE client_order_id = ?`).run(...values);
  }

  getOpenOrders(symbol = null) {
    if (symbol) {
      return this.db.prepare(
        "SELECT * FROM orders WHERE status IN ('pending', 'new') AND symbol = ? ORDER BY created_at"
      ).all(symbol);
    }
    return this.db.prepare(
      "SELECT * FROM orders WHERE status IN ('pending', 'new') ORDER BY created_at"
    ).all();
  }

  getOrderHistory(symbol = null, limit = 100) {
    if (symbol) {
      return this.db.prepare(
        "SELECT * FROM orders WHERE symbol = ? ORDER BY created_at DESC LIMIT ?"
      ).all(symbol, limit);
    }
    return this.db.prepare(
      "SELECT * FROM orders ORDER BY created_at DESC LIMIT ?"
    ).all(limit);
  }

  // System log methods
  log(level, category, action, detail = null) {
    this.db.prepare(`
      INSERT INTO system_logs (level, category, action, detail)
      VALUES (?, ?, ?, ?)
    `).run(level, category, action, detail ? JSON.stringify(detail) : null);
  }

  getLogs(level = null, category = null, limit = 100) {
    let sql = 'SELECT * FROM system_logs WHERE 1=1';
    const params = [];
    
    if (level) { sql += ' AND level = ?'; params.push(level); }
    if (category) { sql += ' AND category = ?'; params.push(category); }
    sql += ' ORDER BY created_at DESC LIMIT ?';
    params.push(limit);
    
    return this.db.prepare(sql).all(...params);
  }

  close() {
    if (this.db) {
      this.db.close();
      console.log('[DB] Database closed');
    }
  }
}

module.exports = new DatabaseService();
