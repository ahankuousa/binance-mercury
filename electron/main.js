const { app, BrowserWindow, ipcMain, safeStorage } = require('electron');
const path = require('path');

// Services
const CryptoService = require('./services/cryptoService');
const Logger = require('./services/logger');
const DatabaseService = require('./services/database');
const BinanceRestService = require('./services/binanceRest');
const BinanceWsService = require('./services/binanceWs');
const PositionManager = require('./services/positionManager');
const StrategyManager = require('./strategies/StrategyManager');
const OrderRouter = require('./services/orderRouter');

let mainWindow;
let db;
let binanceRest;
let binanceWs;
let positionManager;
let strategyManager;
let orderRouter;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1200,
    minHeight: 700,
    backgroundColor: '#0a0a0f',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

async function initializeServices() {
  try {
    // Initialize database
    db = DatabaseService;
    db.initialize();
    Logger.SYSTEM.info('SERVICE_INITIALIZED', { service: 'Database' });

    // Initialize Binance REST
    binanceRest = BinanceRestService;

    // Initialize WebSocket
    binanceWs = BinanceWsService;

    // Initialize Position Manager
    positionManager = new PositionManager(binanceRest, db);

    // Initialize Strategy Manager
    strategyManager = new StrategyManager(binanceRest, positionManager);

    // Initialize Order Router
    orderRouter = new OrderRouter(binanceRest, db);

    // Wire up WebSocket updates to strategies
    binanceWs.onKlineUpdate = (symbol, data) => {
      if (strategyManager) {
        strategyManager.onKlineUpdate(symbol, data);
      }
    };

    binanceWs.onOrderUpdate = (order) => {
      if (strategyManager) {
        strategyManager.onOrderUpdate(order);
      }
    };

    Logger.SYSTEM.info('ALL_SERVICES_INITIALIZED');

  } catch (error) {
    Logger.SYSTEM.error('SERVICE_INIT_FAILED', { error: error.message });
    console.error('Service initialization failed:', error);
  }
}

// IPC Handlers
function setupIpcHandlers() {
  // Auth
  ipcMain.handle('binance:auth:encrypt', async (event, { apiKey, apiSecret, password }) => {
    try {
      CryptoService.encrypt(apiKey, apiSecret, password);
      Logger.SECURITY.info('API_KEY_ENCRYPTED');
      return { success: true };
    } catch (error) {
      Logger.SECURITY.error('ENCRYPT_FAILED', { error: error.message });
      throw error;
    }
  });

  ipcMain.handle('binance:auth:decrypt', async (event, { password }) => {
    try {
      const creds = CryptoService.decrypt(password);
      binanceRest.configure(creds.apiKey, creds.apiSecret, db.getSetting('testnet_mode', false));
      await binanceWs.connect();
      await positionManager.initialize();
      Logger.SECURITY.info('API_KEY_DECRYPTED');
      return { success: true };
    } catch (error) {
      Logger.SECURITY.error('DECRYPT_FAILED', { error: error.message });
      throw error;
    }
  });

  ipcMain.handle('binance:auth:isStored', () => {
    return CryptoService.isStored();
  });

  // Account
  ipcMain.handle('binance:account:get', async () => {
    try {
      const balances = await binanceRest.getBalance();
      const positions = positionManager.getAllPositions();
      return { balances, positions };
    } catch (error) {
      throw error;
    }
  });

  // Orders
  ipcMain.handle('binance:order:place', async (event, orderParams) => {
    try {
      return await orderRouter.routeOrder(orderParams);
    } catch (error) {
      Logger.ORDER.error('PLACE_ORDER_FAILED', { error: error.message, orderParams });
      throw error;
    }
  });

  ipcMain.handle('binance:order:cancel', async (event, { symbol, orderId }) => {
    try {
      return await binanceRest.cancelOrder(symbol, orderId);
    } catch (error) {
      throw error;
    }
  });

  ipcMain.handle('binance:order:getOpen', async (event, { symbol } = {}) => {
    try {
      return await binanceRest.getOpenOrders(symbol);
    } catch (error) {
      throw error;
    }
  });

  ipcMain.handle('binance:order:getHistory', async (event, { symbol, limit } = {}) => {
    try {
      return await db.getOrderHistory(symbol, limit || 100);
    } catch (error) {
      throw error;
    }
  });

  // Strategies
  ipcMain.handle('binance:strategy:list', () => {
    return strategyManager.getAllStrategies();
  });

  ipcMain.handle('binance:strategy:add', async (event, config) => {
    try {
      const id = await strategyManager.addStrategy(config);
      return { success: true, id };
    } catch (error) {
      throw error;
    }
  });

  ipcMain.handle('binance:strategy:start', async (event, { id }) => {
    await strategyManager.startStrategy(id);
    db.updateStrategyInstance(id, { status: 'running', startedAt: new Date().toISOString() });
    return { success: true };
  });

  ipcMain.handle('binance:strategy:stop', async (event, { id }) => {
    await strategyManager.stopStrategy(id);
    db.updateStrategyInstance(id, { status: 'stopped', stoppedAt: new Date().toISOString() });
    return { success: true };
  });

  ipcMain.handle('binance:strategy:remove', async (event, { id }) => {
    await strategyManager.removeStrategy(id);
    db.deleteStrategyInstance(id);
    return { success: true };
  });

  // Emergency
  ipcMain.handle('binance:emergency:stopAll', async () => {
    try {
      Logger.ORDER.critical('EMERGENCY_STOP_TRIGGERED');
      await strategyManager.emergencyStopAll();
      return { success: true };
    } catch (error) {
      Logger.ORDER.error('EMERGENCY_STOP_FAILED', { error: error.message });
      throw error;
    }
  });

  // WebSocket subscriptions
  ipcMain.handle('binance:ws:subscribe', async (event, { streams }) => {
    binanceWs.subscribe(streams, (data) => {
      mainWindow.webContents.send('binance:ws:update', data);
    });
    return { success: true };
  });

  // Settings
  ipcMain.handle('app:settings:get', (event, { key }) => {
    return db.getSetting(key);
  });

  ipcMain.handle('app:settings:set', (event, { key, value }) => {
    db.setSetting(key, value);
    return { success: true };
  });

  ipcMain.handle('app:theme:get', () => {
    return db.getSetting('theme', 'dark');
  });

  ipcMain.handle('app:theme:set', (event, theme) => {
    db.setSetting('theme', theme);
    return { success: true };
  });

  // Logs
  ipcMain.handle('app:logs:get', (event, { level, category, limit } = {}) => {
    return db.getLogs(level, category, limit || 100);
  });
}

// App lifecycle
app.whenReady().then(async () => {
  createWindow();
  await initializeServices();
  setupIpcHandlers();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  if (db) db.close();
  if (binanceWs) binanceWs.disconnect();
});
