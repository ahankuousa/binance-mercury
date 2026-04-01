-- Binance Mercury 本地資料庫 Schema
-- SQLite 3

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- ============================================
-- 1. 使用者設定 (App Settings)
-- ============================================
CREATE TABLE settings (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    key             TEXT UNIQUE NOT NULL,
    value           TEXT NOT NULL,          -- JSON string for complex values
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 預設設定項目
INSERT INTO settings (key, value) VALUES
    ('theme', '"dark"'),
    ('language', '"zh-TW"'),
    ('testnet_mode', 'false'),
    ('idle_timeout_minutes', '5'),
    ('risk_daily_loss_cap', '0.10'),       -- 10%
    ('risk_single_symbol_max', '0.20'),    -- 20%
    ('risk_order_confirm_threshold', '1000'), -- USDT
    ('wallet_encrypted', 'false');

-- ============================================
-- 2. API Key 加密儲存 (Encrypted Credentials)
-- ============================================
CREATE TABLE credentials (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    account_label   TEXT NOT NULL DEFAULT 'default',
    encrypted_data  TEXT NOT NULL,         -- safeStorage 加密後的 JSON
    salt            TEXT NOT NULL,         -- PBKDF2 salt (base64)
    iv              TEXT NOT NULL,         -- AES IV (base64)
    auth_tag        TEXT NOT NULL,         -- GCM auth tag (base64)
    is_active       BOOLEAN DEFAULT TRUE,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_used_at    DATETIME
);

-- ============================================
-- 3. 策略模板 (Strategy Templates)
-- ============================================
CREATE TABLE strategy_templates (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    strategy_type   TEXT NOT NULL,         -- 'grid' | 'mean_reversion' | 'trend_follow' | 'dca'
    template_name   TEXT NOT NULL,         -- 'conservative' | 'balanced' | 'aggressive'
    config          TEXT NOT NULL,         -- JSON: 完整參數設定
    description     TEXT,
    is_preset       BOOLEAN DEFAULT FALSE, -- 是否為系統預設
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Grid 策略預設模板
INSERT INTO strategy_templates (strategy_type, template_name, config, description, is_preset) VALUES
('grid', 'conservative', '{
    "priceRangeMode": "manual",
    "gridCount": 10,
    "investmentPercent": 10,
    "profitTargetPerGrid": 0.5,
    "maxPriceDeviation": 0.02
}', '保守型：少量網格，窄區間', TRUE),

('grid', 'balanced', '{
    "priceRangeMode": "auto_volatility",
    "gridCount": 30,
    "investmentPercent": 20,
    "profitTargetPerGrid": 0.3,
    "maxPriceDeviation": 0.05
}', '平衡型：波動率自動建議（預設）', TRUE),

('grid', 'aggressive', '{
    "priceRangeMode": "auto_volatility",
    "gridCount": 50,
    "investmentPercent": 40,
    "profitTargetPerGrid": 0.2,
    "maxPriceDeviation": 0.10
}', '積極型：多網格，寬區間', TRUE);

-- Mean Reversion 策略預設模板
INSERT INTO strategy_templates (strategy_type, template_name, config, description, is_preset) VALUES
('mean_reversion', 'conservative', '{
    "rsiPeriod": 14,
    "rsiOversold": 30,
    "rsiOverbought": 70,
    "bbPeriod": 20,
    "bbStdDev": 2.0,
    "klineInterval": "1h",
    "orderSizePercent": 5
}', '保守型', TRUE),

('mean_reversion', 'balanced', '{
    "rsiPeriod": 14,
    "rsiOversold": 30,
    "rsiOverbought": 70,
    "bbPeriod": 20,
    "bbStdDev": 2.0,
    "klineInterval": "1h",
    "orderSizePercent": 10
}', '平衡型（預設）', TRUE),

('mean_reversion', 'aggressive', '{
    "rsiPeriod": 21,
    "rsiOversold": 25,
    "rsiOverbought": 75,
    "bbPeriod": 20,
    "bbStdDev": 2.5,
    "klineInterval": "15m",
    "orderSizePercent": 15
}', '積極型', TRUE);

-- Trend Follow 策略預設模板
INSERT INTO strategy_templates (strategy_type, template_name, config, description, is_preset) VALUES
('trend_follow', 'conservative', '{
    "macdFast": 12,
    "macdSlow": 26,
    "macdSignal": 9,
    "emaPeriod": 200,
    "klineInterval": "4h",
    "orderSizePercent": 5,
    "stopLossPercent": 2
}', '保守型', TRUE),

('trend_follow', 'balanced', '{
    "macdFast": 12,
    "macdSlow": 26,
    "macdSignal": 9,
    "emaPeriod": 200,
    "klineInterval": "4h",
    "orderSizePercent": 10,
    "stopLossPercent": 3
}', '平衡型（預設）', TRUE),

('trend_follow', 'aggressive', '{
    "macdFast": 8,
    "macdSlow": 24,
    "macdSignal": 9,
    "emaPeriod": 100,
    "klineInterval": "1h",
    "orderSizePercent": 20,
    "stopLossPercent": 5
}', '積極型', TRUE);

-- DCA 策略預設模板
INSERT INTO strategy_templates (strategy_type, template_name, config, description, is_preset) VALUES
('dca', 'conservative', '{
    "maxLayers": 3,
    "layerSpacingPercent": 5,
    "multiplier": 1.5,
    "profitTargetPercent": 2,
    "maxTotalLossPercent": 5,
    "abandonThreshold": 0.7
}', '保守型', TRUE),

('dca', 'balanced', '{
    "maxLayers": 5,
    "layerSpacingPercent": 5,
    "multiplier": 1.5,
    "profitTargetPercent": 2,
    "maxTotalLossPercent": 10,
    "abandonThreshold": 0.7
}', '平衡型（預設）', TRUE),

('dca', 'aggressive', '{
    "maxLayers": 10,
    "layerSpacingPercent": 3,
    "multiplier": 2.0,
    "profitTargetPercent": 1.5,
    "maxTotalLossPercent": 20,
    "abandonThreshold": 0.5
}', '積極型', TRUE);

-- ============================================
-- 4. 策略執行個體 (Strategy Instances)
-- ============================================
CREATE TABLE strategy_instances (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    instance_name        TEXT NOT NULL,
    strategy_type       TEXT NOT NULL,
    symbol              TEXT NOT NULL,         -- e.g., 'BTCUSDT'
    config              TEXT NOT NULL,         -- JSON: 該實例的執行參數
    status              TEXT NOT NULL DEFAULT 'stopped',  -- 'running' | 'paused' | 'stopped'
    priority            INTEGER DEFAULT 5,     -- 1-10, 1 是最高
    maxPositionPercent  REAL DEFAULT 20,        -- 該策略最大佔用倉位比例
    trailingStopPercent REAL,                  -- 追蹤停損 %
    created_at          DATETIME DEFAULT CURRENT_TIMESTAMP,
    started_at          DATETIME,
    stopped_at          DATETIME,
    last_triggered_at   DATETIME,
    updated_at          DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 5. 掛單追蹤 (Open Orders Tracking)
-- ============================================
CREATE TABLE orders (
    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
    client_order_id         TEXT UNIQUE NOT NULL,  -- UUID
    binance_order_id        TEXT,                   -- Binance 回傳的 orderId
    strategy_instance_id    INTEGER REFERENCES strategy_instances(id),
    symbol                  TEXT NOT NULL,
    side                    TEXT NOT NULL,          -- 'BUY' | 'SELL'
    type                    TEXT NOT NULL,          -- 'LIMIT' | 'MARKET' | 'STOP_LOSS'
    price                   REAL,                   -- LIMIT 單價格
    stop_price              REAL,                   -- STOP 單價格
    quantity                 REAL NOT NULL,
    quote_quantity          REAL,                   -- 訂單金額 (USDT)
    status                  TEXT NOT NULL,          -- 'pending' | 'new' | 'filled' | 'partially_filled' | 'canceled' | 'rejected'
    filled_quantity         REAL DEFAULT 0,
    avg_fill_price          REAL,
    strategy_type           TEXT NOT NULL,
    is_testnet              BOOLEAN DEFAULT FALSE,
    created_at              DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at              DATETIME DEFAULT CURRENT_TIMESTAMP,
    filled_at               DATETIME,
    canceled_at              DATETIME
);

-- 訂單索引
CREATE INDEX idx_orders_symbol ON orders(symbol);
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_client_id ON orders(client_order_id);
CREATE INDEX idx_orders_strategy ON orders(strategy_instance_id);
CREATE INDEX idx_orders_created_at ON orders(created_at);

-- ============================================
-- 6. 持倉追蹤 (Position Tracking)
-- ============================================
CREATE TABLE positions (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol              TEXT UNIQUE NOT NULL,      -- e.g., 'BTCUSDT'
    total_quantity      REAL NOT NULL DEFAULT 0,
    available_quantity   REAL NOT NULL DEFAULT 0,
    locked_quantity      REAL NOT NULL DEFAULT 0,  -- 各策略鎖定的數量
    average_cost        REAL NOT NULL DEFAULT 0,   -- 平均成本價
    last_updated        DATETIME DEFAULT CURRENT_TIMESTAMP,
    -- 細項由 positions_snapshot 和 orders 計算得出
    FOREIGN KEY (symbol) REFERENCES symbols(symbol)
);

-- ============================================
-- 7. 持倉快照 (Position Snapshots - for PnL calculation)
-- ============================================
CREATE TABLE position_snapshots (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol              TEXT NOT NULL,
    quantity            REAL NOT NULL,
    average_cost        REAL NOT NULL,
    current_price       REAL NOT NULL,
    unrealized_pnl      REAL NOT NULL,
    snapshot_time       DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_snapshots_symbol_time ON position_snapshots(symbol, snapshot_time DESC);

-- ============================================
-- 8. 策略觸發日誌 (Strategy Trigger Logs)
-- ============================================
CREATE TABLE strategy_logs (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    strategy_instance_id INTEGER REFERENCES strategy_instances(id),
    strategy_type       TEXT NOT NULL,
    symbol              TEXT NOT NULL,
    action              TEXT NOT NULL,         -- 'buy_signal' | 'sell_signal' | 'stop_triggered' | 'param_recalculated'
    trigger_conditions  TEXT,                   -- JSON: 觸發時的指標數值
    action_result       TEXT,                   -- JSON: 執行情況
    status              TEXT NOT NULL,         -- 'success' | 'failed' | 'skipped'
    error_message       TEXT,
    is_testnet          BOOLEAN DEFAULT FALSE,
    created_at          DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_strategylogs_strategy ON strategy_logs(strategy_instance_id);
CREATE INDEX idx_strategylogs_created ON strategy_logs(created_at DESC);

-- ============================================
-- 9. 系統日誌 (System Logs)
-- ============================================
CREATE TABLE system_logs (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    level               TEXT NOT NULL,         -- 'info' | 'warn' | 'error' | 'critical'
    category            TEXT NOT NULL,         -- 'API' | 'ORDER' | 'STRATEGY' | 'SYSTEM' | 'SECURITY'
    action              TEXT NOT NULL,
    detail              TEXT,                   -- JSON: 詳細內容
    user_action         TEXT,                   -- 如果是使用者觸發
    is_testnet          BOOLEAN DEFAULT FALSE,
    created_at          DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_systemlogs_level ON system_logs(level);
CREATE INDEX idx_systemlogs_category ON system_logs(category);
CREATE INDEX idx_systemlogs_created ON system_logs(created_at DESC);

-- ============================================
-- 10. 離線佇列 (Offline Queue)
-- ============================================
CREATE TABLE offline_queue (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    queue_id            TEXT UNIQUE NOT NULL,  -- UUID
    original_action     TEXT NOT NULL,         -- JSON: 原本要執行的 action
    action_type         TEXT NOT NULL,         -- 'place_order' | 'cancel_order'
    status              TEXT NOT NULL DEFAULT 'pending',  -- 'pending' | 'executing' | 'completed' | 'failed' | 'skipped'
    retry_count         INTEGER DEFAULT 0,
    max_retries         INTEGER DEFAULT 3,
    error_message       TEXT,
    created_at          DATETIME DEFAULT CURRENT_TIMESTAMP,
    executed_at         DATETIME,
    completed_at        DATETIME
);

-- ============================================
-- 11. 交易所符號快取 (Exchange Symbol Cache)
-- ============================================
CREATE TABLE symbols (
    symbol              TEXT PRIMARY KEY,       -- 'BTCUSDT'
    base_asset          TEXT NOT NULL,          -- 'BTC'
    quote_asset         TEXT NOT NULL,          -- 'USDT'
    min_qty             REAL,                    -- 最小數量精度
    step_size           REAL,                    -- 數量遞進單位
    min_notional        REAL,                    -- 最小訂單金額
    tick_size           REAL,                    -- 價格遞進單位
    status              TEXT,
    cached_at           DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at          DATETIME                 -- 過期時間（1 小時後過期）
);

-- ============================================
-- 12. K 線數據快取 (Kline Cache)
-- ============================================
CREATE TABLE kline_cache (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol              TEXT NOT NULL,
    interval            TEXT NOT NULL,          -- '1m' | '5m' | '1h' | '4h' | '1d'
    open_time           INTEGER NOT NULL,        -- Unix timestamp (ms)
    open                REAL NOT NULL,
    high                REAL NOT NULL,
    low                 REAL NOT NULL,
    close               REAL NOT NULL,
    volume              REAL NOT NULL,
    close_time          INTEGER NOT NULL,
    is_closed           BOOLEAN DEFAULT TRUE,    -- K 線是否收盤
    cached_at           DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (symbol, interval, open_time)
);

CREATE INDEX idx_kline_symbol_interval ON kline_cache(symbol, interval);
CREATE INDEX idx_kline_open_time ON kline_cache(open_time DESC);

-- ============================================
-- 13. 使用者操作日誌 (Audit Log)
-- ============================================
CREATE TABLE audit_log (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    action              TEXT NOT NULL,          -- 'api_key_saved' | 'strategy_started' | 'emergency_stop' | 'testnet_switch'
    detail              TEXT,                   -- JSON
    ip_address          TEXT,
    created_at          DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_created ON audit_log(created_at DESC);

-- ============================================
-- 視圖：活躍策略摘要
-- ============================================
CREATE VIEW v_active_strategies AS
SELECT
    si.id,
    si.instance_name,
    si.strategy_type,
    si.symbol,
    si.status,
    si.priority,
    p.total_quantity,
    p.average_cost,
    p.unrealized_pnl
FROM strategy_instances si
LEFT JOIN positions p ON p.symbol = si.symbol
WHERE si.status = 'running';

-- ============================================
-- 視圖：今日風險概覽
-- ============================================
CREATE VIEW v_risk_overview AS
SELECT
    symbol,
    SUM(unrealized_pnl) as total_unrealized_pnl,
    COUNT(*) as snapshot_count,
    MAX(snapshot_time) as last_snapshot
FROM position_snapshots
WHERE snapshot_time >= date('now', '-1 day')
GROUP BY symbol;

-- ============================================
-- 函數：清理過期快取
-- ============================================
CREATE INDEX idx_kline_cache_expires ON kline_cache(cached_at);
CREATE INDEX idx_symbols_expires ON symbols(expires_at);

-- 自動清理：刪除 7 天前的系統日誌
-- 實作於 application layer，不在 DB 層級自動化

-- ============================================
-- 備份：匯出格式說明
-- ============================================
-- 匯出的 JSON 格式包含以下 sections:
-- {
--   "version": "1.0",
--   "exported_at": "ISO8601",
--   "data": {
--     "settings": [...],
--     "strategy_templates": [...],
--     "strategy_instances": [...],
--     "symbols": [...]  -- 只匯出使用者有使用的幣種
--   }
-- }
