# Binance Mercury 技術規格書 v1.0

## 1. 系統概述

| 項目 | 內容 |
|------|------|
| 專案名稱 | Binance Mercury |
| 專案類型 | Windows 桌面量化交易應用程式 |
| 核心功能 | 現貨 (Spot) 自動化交易、策略引擎、風險控制 |
| 目標用戶 | 專業加密貨幣現貨交易者 |
| Electron 版本 | ^28.0.0 |
| Node.js 版本 | ^20.0.0 (Electron 內建) |
| React 版本 | ^18.3.0 |
| Vite 版本 | ^5.4.0 |

---

## 2. 系統架構

### 2.1 整體架構圖

```
┌─────────────────────────────────────────────────────────────┐
│                    Renderer Process (React)                    │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐   │
│  │Dashboard │  │ Terminal │  │  Market  │  │ Strategy │   │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └────┬─────┘   │
│       └───────────────┴───────────────┴───────────┘          │
│                           │                                   │
│                    Context Bridge                              │
│                    (preload.js)                               │
└───────────────────────────┬─────────────────────────────────┘
                            │ IPC
┌───────────────────────────┴─────────────────────────────────┐
│                     Main Process (Node.js)                    │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐       │
│  │ CryptoService│  │OrderRouter  │  │PositionManager│       │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘       │
│         │                │                 │                 │
│  ┌──────┴────────────────┴─────────────────┴───────┐        │
│  │              Binance API Layer                    │        │
│  │    (REST API + WebSocket + Rate Limiter)        │        │
│  └─────────────────────────┬───────────────────────┘        │
│                            │                                  │
│                    Binance Cloud                              │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 IPC 通道定義

| Channel | Direction | Purpose |
|---------|-----------|---------|
| `binance:auth:encrypt` | R → M | 加密並儲存 API Key |
| `binance:auth:decrypt` | R → M | 解密 API Key |
| `binance:account:balance` | R → M | 查詢帳戶餘額 |
| `binance:order:place` | R → M | 下單 |
| `binance:order:cancel` | R → M | 取消訂單 |
| `binance:order:getOpen` | R → M | 查詢掛單 |
| `binance:ws:subscribe` | R → M | 訂閱 WebSocket 串流 |
| `binance:ws:unsubscribe` | R → M | 取消訂閱 |
| `binance:strategy:start` | R → M | 啟動策略 |
| `binance:strategy:stop` | R → M | 停止策略 |
| `binance:emergency:stopAll` | R → M | 緊急停止所有 |
| `app:theme:get` | R → M | 取得主題設定 |
| `app:theme:set` | R → M | 設定主題 |

---

## 3. Binance API 對照表

### 3.1 REST API 端點

| 功能 | Method | Endpoint | 說明 |
|------|--------|----------|------|
| 測試連線 | GET | `/api/v3/ping` | 驗證 API 連線 |
| 伺服器時間 | GET | `/api/v3/time` | 取得 Binance 伺服器時間 |
| 交易所資訊 | GET | `/api/v3/exchangeInfo` | 取得交易規則、幣種精度 |
| 帳戶資訊 | GET | `/api/v3/account` | 帳戶餘額、持倉 |
| 現價掛單 | POST | `/api/v3/order` | **SYNTHETIC_TEST** 測試用 |
| 現價下單 | POST | `/api/v3/order` | `newOrderRespType: ACK` |
| 市價下單 | POST | `/api/v3/order` | `type: MARKET` |
| 取消訂單 | DELETE | `/api/v3/order` | 取消指定訂單 |
| 查詢訂單 | GET | `/api/v3/order` | 查詢訂單狀態 |
| 查詢掛單 | GET | `/api/v3/openOrders` | 所有掛單 |
| 歷史訂單 | GET | `/api/v3/allOrders` | 已成交/取消訂單 |
| 累計成交 | GET | `/api/v3/myTrades` | 帳戶成交紀錄 |
| 行情快照 | GET | `/api/v3/depth` | 訂單簿 |
| K 線資料 | GET | `/api/v3/klines` | 歷史 K 線 |
| 現貨價格 | GET | `/api/v3/ticker/price` | 單一幣種最新價格 |
| 24hr 行情 | GET | `/api/v3/ticker/24hr` | 24hr 漲跌量 |

### 3.2 WebSocket 串流

| 串流 | URL | 說明 |
|------|-----|------|
| Individual Symbol Ticker | `<symbol>@ticker` | 24hr 統計 |
| Partial Book Depth | `<symbol>@depth20@100ms` | 20 檔深度 |
| Kline/Candlestick | `<symbol>@kline_<interval>` | K 線資料 |
| Trade | `<symbol>@trade` | 即時成交 |
| User Data Stream | `<symbol>@arr` | 帳戶更新（需 Listen Key） |

### 3.3 HMAC 簽章流程

```
1. 取得伺服器時間 (GET /api/v3/time)
2. 組建 query string: timestamp={serverTime}&recvWindow=5000
3. 使用 HMAC-SHA256 對 query string 簽章
4. 將 signature 附加到 query string
5. 在 Header 帶入: X-MBX-APIKEY: {apiKey}
```

### 3.4 精度處理（LOT_SIZE & MIN_NOTIONAL）

每次下單前必須查詢 `/api/v3/exchangeInfo`：

```javascript
// 取得精度
const symbolInfo = exchangeInfo.symbols.find(s => s.symbol === 'BTCUSDT');
const lotSizeFilter = symbolInfo.filters.find(f => f.filterType === 'LOT_SIZE');
const minQty = parseFloat(lotSizeFilter.minQty);      // e.g., 0.00001
const stepSize = parseFloat(lotSizeFilter.stepSize);  // e.g., 0.00001

const notionalFilter = symbolInfo.filters.find(f => f.filterType === 'MIN_NOTIONAL');
const minNotional = parseFloat(notionalFilter.minNotional); // e.g., 10

// 精度處理
const precision = Math.ceil(-Math.log10(stepSize));
const quantity = parseFloat(quantity.toFixed(precision));

// 驗證最小金額
if (quantity * price < minNotional) {
  throw new Error(`Order value ${quantity * price} below minimum ${minNotional}`);
}
```

---

## 4. 安全性規格

### 4.1 金鑰加密流程

```
┌──────────────────────────────────────────────────────────────┐
│                    首次設定金鑰                                 │
├──────────────────────────────────────────────────────────────┤
│ 1. 使用者輸入 API Key + Secret + 錢包密碼                      │
│ 2. 生成 random Salt (32 bytes)                                │
│ 3. PBKDF2(密碼, Salt, 100000 iterations) → 256-bit Key       │
│ 4. 生成 random IV (16 bytes)                                  │
│ 5. AES-256-GCM(plaintext, Key, IV) → ciphertext + authTag      │
│ 6. safeStorage.encryptString(JSON.stringify({                  │
│      ciphertext, salt: btoa(salt), iv: btoa(iv), authTag      │
│    })) → encryptedData                                        │
│ 7. 將 encryptedData 存入 electron-store                        │
└──────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│                    啟動時解密                                 │
├──────────────────────────────────────────────────────────────┤
│ 1. safeStorage.decryptString(encryptedData) → raw JSON        │
│ 2. 解析 { ciphertext, salt, iv, authTag }                     │
│ 3. 使用者輸入錢包密碼                                          │
│ 4. PBKDF2(密碼, salt, 100000) → Key                           │
│ 5. AES-256-GCM-Decrypt(ciphertext, Key, iv, authTag)          │
│ 6. 驗證 authTag，失敗則報錯                                    │
│ 7. 成功 → 將 plaintext 存在 main process 記憶體                 │
│ 8. 閒置 5 分鐘 → 主動清除記憶體                                 │
└──────────────────────────────────────────────────────────────┘
```

### 4.2 Rate Limiter 配置

| 參數 | 值 | 說明 |
|------|-----|------|
| WEIGHT 限制 | 6000/分鐘 | Binance 預設 |
| 訂單限制 | 10/秒 | 每個端點有不同限制 |
| 重試策略 | 指數退避 | 1s → 2s → 4s → 8s |
| 最大重試 | 3 次 | 超過後放棄並通知 |
| recvWindow | 5000ms | 請求有效期 |

---

## 5. 策略引擎規格

### 5.1 統一倉位管理器

```typescript
interface PositionState {
  symbol: string;
  totalQuantity: number;      // 總持有數量
  availableQuantity: number;  // 可交易數量
  lockedByStrategies: {
    [strategyId: string]: number;  // 各策略鎖定的數量
  };
  averageCost: number;        // 平均成本價
  unrealizedPnL: number;       // 未實現損益
}
```

### 5.2 衝突檢測矩陣

| 策略組合 | 同一幣種同一方向 | 處理方式 |
|----------|-----------------|---------|
| 趨勢 + 均值回歸 | 可能同時買入 | 趨勢優先，均值回歸跳過 |
| 網格 + DCA | 不可能同時（網格賣，DCA 買） | 各自獨立 |
| 趨勢 + 網格 | 可能相反方向 | 衝突檢測，後到者跳過 |
| DCA + 均值回歸 | 都是買入 | DCA 優先（更低成本） |

### 5.3 各策略觸發邏輯

#### 網格策略
```
輸入: priceRange {min, max}, gridCount, totalInvestment

1. 取得現價 currentPrice
2. 若 currentPrice < min 或 currentPrice > max:
   - 發送通知，等待價格回歸
   - 設定 flag: gridPaused = true
3. 計算網格間距: (max - min) / gridCount
4. 計算每格數量: (totalInvestment / gridCount) / currentPrice / 2
5. 驗證 MIN_NOTIONAL，若不通過則縮小 gridCount
6. 掛出限價單:
   - 低於現價格: 買單 (限價)
   - 高於現價格: 賣單 (限價)
7. 等待撮合，更新持倉，重複 4-6
```

#### RSI + 布林帶策略
```
輸入: symbol, interval, rsiPeriod, bbPeriod, bbStdDev

1. 取得最近 K 線資料 (長度 = bbPeriod + rsiPeriod + 20)
2. 計算 RSI
3. 計算布林帶 (MA ± bbStdDev * 標準差)
4. 檢測信號:
   - 買入: price < lowerBand AND rsi < 30
   - 賣出: price > upperBand OR rsi > 70
5. 執行訂單，更新持倉
6. 紀錄最後動作時間，避免短時間重複觸發
```

#### MACD + EMA 策略
```
輸入: symbol, interval, macd {fast, slow, signal}, emaPeriod

1. 取得 K 線資料
2. 計算 EMA200:
   - 若現價 < EMA200: 趨勢向下，跳過所有買入信號
3. 計算 MACD (快線EMA - 慢線EMA)
4. 計算 MACD Signal Line (MACD 的 EMA)
5. 檢測金叉/死叉:
   - 買入: MACD 上穿 Signal
   - 賣出: MACD 下穿 Signal
6. 執行訂單
```

#### DCA Martingale 策略
```
輸入: symbol, maxLayers, layerSizePercent, multiplier, profitTargetPercent

1. 取得 currentPrice 和持倉
2. 若無持倉，買入第一層 (layerSizePercent of 總資產)
3. 若價格低於平均成本價 * (1 - layerSpacing%):
   - 若 layers < maxLayers AND totalLoss < maxTotalLoss:
     - 補倉數量 = 上一層數量 * multiplier
     - 更新平均成本價
4. 若價格 > 平均成本價 * (1 + profitTargetPercent):
   - 全數賣出，結算利潤，重置 layers
5. 若 currentPrice < costBasis * abandonThreshold:
   - 停止補倉，發送通知，等待手動干預
```

---

## 6. 風控矩陣

### 6.1 全域風控規則

| 規則 | 條件 | 動作 |
|------|------|------|
| 帳戶最大損失 | 單日總虧損 > 10% | 停止所有策略，發送警報 |
| 單幣種最大持倉 | 單幣種價值 > 總資產 20% | 禁止新買入 |
| 單筆最大金額 | 單筆訂單 > 設定門檻 | 彈出二次確認 |
| 總掛單數上限 | 掛單數 > 50 | 禁止新掛單 |
| API 限速保護 | 剩餘額度 < 10% | 降低下單頻率 |

### 6.2 緊急停止觸發條件

| 條件 | 觸發動作 |
|------|---------|
| 使用者點擊緊急停止 | 取消所有掛單，市價賣出所有持倉 |
| 單日虧損達 10% | 取消所有掛單，停止所有策略 |
| WebSocket 斷線超時 | 停止所有策略，顯示警告 |
| 策略觸發止損線 | 取消該策略掛單，記錄損失 |

---

## 7. 效能優化策略

### 7.1 WebSocket 訊息節流

```javascript
// K 線更新節流（最多每秒一次更新 UI）
class ThrottledKlineStore {
  constructor() {
    this.cache = new Map();
    this.pending = false;
  }

  onMessage(symbol, kline) {
    this.cache.set(symbol, kline);
    if (!this.pending) {
      this.pending = true;
      requestAnimationFrame(() => {
        this.flush();
        this.pending = false;
      });
    }
  }

  flush() {
    // 實際更新 React 狀態
    this.listeners.forEach(l => l(this.cache));
  }
}
```

### 7.2 Worker Thread 配置

```javascript
// indicatorWorker.js
self.onmessage = ({ data }) => {
  const { type, payload, id } = data;

  let result;
  switch (type) {
    case 'CALC_RSI':
      result = calculateRSI(payload.prices, payload.period);
      break;
    case 'CALC_BOLLINGER':
      result = calculateBollingerBands(payload.prices, payload.period, payload.stdDev);
      break;
    case 'CALC_MACD':
      result = calculateMACD(payload.prices, payload.fast, payload.slow, payload.signal);
      break;
  }

  self.postMessage({ id, result });
};
```

### 7.3 記憶體管理

| 資源 | 上限 | 清理策略 |
|------|------|---------|
| K 線快取 | 每幣種 1000 筆 | LRU 淘汰 |
| 訂單簿快照 | 50 筆/幣種 | 每次更新替換 |
| WebSocket 訊息緩衝 | 500 筆 | 每分鐘清理 |

---

## 8. 國際化架構

### 8.1 支援的鍵盤快捷鍵

| 快捷鍵 | 功能 |
|--------|------|
| `Ctrl+Shift+Q` | 緊急停止所有 |
| `Ctrl+1` | 切換至 Dashboard |
| `Ctrl+2` | 切換至 Terminal |
| `Ctrl+3` | 切換至 Market |
| `Ctrl+4` | 切換至 Strategy |
| `Ctrl+T` | 切換主題 |
| `Ctrl+,` | 開啟設定 |
| `Escape` | 關閉對話框 |

### 8.2 i18n 結構

```json
// zh-TW.json
{
  "app.name": "幣安水星",
  "nav.dashboard": "總覽",
  "nav.terminal": "交易",
  "nav.market": "行情",
  "nav.strategy": "策略",
  "emergency.stop": "緊急停止",
  "confirm.order.title": "確認下單",
  "confirm.order.message": "即將以 {price} 買入 {quantity} {symbol}",
  "error.minNotional": "訂單金額低於最低門檻 {min}",
  "strategy.grid.paused": "價格超出網格區間，已暫停",
  "strategy.dca.abandoned": "價格跌破放棄門檻，策略已停止"
}
```

---

## 9. 錯誤碼對照表

| 錯誤碼 | Binance 錯誤訊息 | 本系統處理 |
|--------|-----------------|---------|
| `-1013` | MIN_NOTIONAL | 提示調整數量 |
| `-1021` | Timestamp Invalid | 同步伺服器時間重試 |
| `-1022` | Invalid Signature | 重新生成簽章 |
| `-2010` | NEW_ORDER_REJECTED | 顯示 Binance 拒絕原因 |
| `-2011` | CANCEL_REJECTED | 訂單已成交或不存在 |
| `-1015` | Too many new orders | Rate Limiter 觸發，等待後重試 |

---

## 10. 測試矩陣

### 10.1 Testnet vs Mainnet 環境差異

| 功能 | Testnet | Mainnet |
|------|---------|---------|
| API Endpoint | `testnet.binance.vision` | `api.binance.com` |
| WebSocket | `wss://testnet.binance.vision/ws` | `wss://stream.binance.com:9443/ws` |
| 初始資金 | 免費測試資金 | 真實資金 |
| 訂單 | 模擬撮合 | 真實撮合 |
| 風險 | 無財務風險 | 有財務風險 |

### 10.2 驗證檢查清單

- [ ] API Key 加密/解密正常運作
- [ ] 錢包密碼錯誤 3 次後鎖定
- [ ] 閒置 5 分鐘後記憶體清除
- [ ] 緊急停止可取消所有掛單
- [ ] Rate Limiter 防止 API 被封
- [ ] 斷線重連後狀態同步正確
- [ ] Offline Queue 重新執行成功
- [ ] 策略衝突檢測正確運作
- [ ] DCA 止損門檻正確觸發
- [ ] 深色/淺色主題切換正常
- [ ] Testnet/Mainnet 切換正常
- [ ] Windows 縮放 100%/125%/150% 正常

---

**文件版本**: v1.0  
**建立日期**: 2026-04-01  
**最後更新**: 2026-04-01

---

## Phase 5: Build & Packaging

### Packaging Tool
- electron-builder for cross-platform builds

### Build Targets
- macOS: DMG + ZIP
- Windows: NSIS installer
- Linux: AppImage + DEB

### Security
- Hardened runtime for macOS
- Code signing ready (cert placeholder)
- SafeStorage for credential persistence

### Assets
- App icon: SVG → ICNS/ICO conversion
- Entitlements for macOS sandbox bypass

### Scripts
- `npm run electron:build` — Full production build (macOS)
- `npm run electron:build:win` — Windows NSIS installer
- `npm run electron:build:linux` — Linux AppImage + DEB
- `npm run electron:dev` — Development with hot reload
