# Binance Mercury

Desktop trading application for Binance spot trading with automated strategies.

## Features

- **Grid Trading**: Automated buy-low sell-high grid orders
- **Mean Reversion**: RSI + Bollinger Bands strategy
- **Trend Following**: MACD + EMA200 trend detection
- **DCA (Dollar Cost Averaging)**: Layered buy-the-dip strategy
- **Security**: AES-256-GCM encryption for API keys
- **Risk Management**: Position limits, daily loss caps, emergency stop

## Setup

### Prerequisites

- Node.js 18+
- npm or yarn
- Binance API key and secret

### Installation

```bash
# Clone the repository
git clone <repo-url>
cd binance-mercury

# Install dependencies
npm install

# Install native dependencies
npm install better-sqlite3
```

### Development

```bash
# Run in development mode
npm run electron:dev
```

### Production Build

```bash
# Build for macOS
npm run electron:build

# Build for Windows
npm run electron:build:win

# Build for Linux
npm run electron:build:linux
```

## Configuration

### API Keys

On first launch, enter your Binance API key and secret. They will be encrypted using AES-256-GCM with your wallet password.

### Risk Parameters

- Single day max loss: 1-20% (default 5%)
- Single order confirmation threshold: $100-$10,000 (default $500)
- Per-symbol max position: 5-50% (default 20%)

### Keyboard Shortcuts

- `Ctrl+Shift+Q` / `Cmd+Shift+Q`: Emergency stop all strategies

## Architecture

```
electron/
  main.js           # Main process
  preload.js        # Context bridge
  services/
    cryptoService   # AES-256-GCM encryption
    database        # SQLite via better-sqlite3
    binanceRest     # Binance REST API
    binanceWs       # WebSocket streams
    positionManager # Position tracking
    orderRouter     # Order routing & risk checks
  strategies/
    BaseStrategy    # Strategy base class
    GridStrategy    # Grid trading
    MeanReversion   # RSI + BB
    TrendFollow     # MACD + EMA
    DCAStrategy     # Layered DCA
    StrategyManager # Unified manager

src/
  pages/            # React page components
  components/       # Reusable UI components
  hooks/            # Custom React hooks
  styles/           # CSS modules
```

## Security

- API keys encrypted with AES-256-GCM
- PBKDF2 key derivation (100,000 iterations)
- Electron safeStorage for credential storage
- Context isolation enabled
- No nodeIntegration in renderer

## License

MIT
