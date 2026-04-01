const crypto = require('crypto');
const https = require('https');
const http = require('http');

const BASE_URL = 'api.binance.com';
const TESTNET_API = 'https://testnet.binance.vision/api';

class BinanceRestService {
  constructor() {
    this.apiKey = null;
    this.apiSecret = null;
    this.isTestnet = false;
    this.baseUrl = BASE_URL;
  }

  configure(apiKey, apiSecret, isTestnet = false) {
    this.apiKey = apiKey;
    this.apiSecret = apiSecret;
    this.isTestnet = isTestnet;
    this.baseUrl = isTestnet ? TESTNET_API : `https://${BASE_URL}`;
  }

  async request(method, endpoint, params = {}) {
    // Add timestamp
    params.timestamp = Date.now();
    params.recvWindow = 5000;

    // Build query string
    const queryString = Object.keys(params)
      .map(key => `${key}=${params[key]}`)
      .join('&');

    // Generate signature
    const signature = crypto
      .createHmac('sha256', this.apiSecret)
      .update(queryString)
      .digest('hex');

    const url = `${this.baseUrl}${endpoint}?${queryString}&signature=${signature}`;

    const options = {
      method,
      headers: {
        'X-MBX-APIKEY': this.apiKey,
        'Content-Type': 'application/json'
      }
    };

    return this.httpRequest(url, options);
  }

  async httpRequest(url, options) {
    return new Promise((resolve, reject) => {
      const protocol = url.startsWith('https') ? https : http;
      
      const req = protocol.request(url, options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data);
            if (parsed.code || parsed.msg) {
              reject(new Error(`Binance API Error: ${parsed.code} - ${parsed.msg}`));
            } else {
              resolve(parsed);
            }
          } catch (e) {
            resolve(data);
          }
        });
      });

      req.on('error', reject);
      req.setTimeout(10000, () => {
        req.destroy();
        reject(new Error('Request timeout'));
      });

      req.end();
    });
  }

  // Account
  async getAccount() {
    return this.request('GET', '/api/v3/account');
  }

  async getBalance() {
    const account = await this.getAccount();
    return account.balances.filter(b => parseFloat(b.free) > 0 || parseFloat(b.locked) > 0);
  }

  // Exchange info
  async getExchangeInfo(symbol = null) {
    const data = await this.httpRequest(
      `${this.baseUrl}/api/v3/exchangeInfo`,
      { method: 'GET' }
    );
    if (symbol) {
      return data.symbols.find(s => s.symbol === symbol);
    }
    return data;
  }

  // Orders
  async placeOrder(orderParams) {
    const params = {
      symbol: orderParams.symbol,
      side: orderParams.side,
      type: orderParams.type,
      quantity: orderParams.quantity.toString()
    };

    if (orderParams.type === 'LIMIT') {
      params.price = orderParams.price.toString();
      params.timeInForce = 'GTC';
    }

    if (orderParams.clientOrderId) {
      params.newClientOrderId = orderParams.clientOrderId;
    }

    if (orderParams.strategyType) {
      params.newClientOrderId = `${orderParams.strategyType}_${Date.now()}`;
    }

    try {
      return await this.request('POST', '/api/v3/order', params);
    } catch (error) {
      console.error('[Binance] Place order failed:', error.message);
      throw error;
    }
  }

  async cancelOrder(symbol, orderId) {
    return this.request('DELETE', '/api/v3/order', { symbol, orderId });
  }

  async cancelAllOrders(symbol) {
    return this.request('DELETE', '/api/v3/openOrders', { symbol });
  }

  async getOrder(symbol, orderId) {
    return this.request('GET', '/api/v3/order', { symbol, orderId });
  }

  async getOpenOrders(symbol = null) {
    if (symbol) {
      return this.request('GET', '/api/v3/openOrders', { symbol });
    }
    return this.request('GET', '/api/v3/openOrders');
  }

  async getMyTrades(symbol, limit = 100) {
    return this.request('GET', '/api/v3/myTrades', { symbol, limit });
  }

  // Market data
  async getCurrentPrice(symbol) {
    const data = await this.httpRequest(
      `${this.baseUrl}/api/v3/ticker/price?symbol=${symbol}`,
      { method: 'GET' }
    );
    return parseFloat(data.price);
  }

  async getKlines(symbol, interval, limit = 100) {
    const data = await this.httpRequest(
      `${this.baseUrl}/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`,
      { method: 'GET' }
    );
    return data.map(k => ({
      openTime: k[0],
      open: parseFloat(k[1]),
      high: parseFloat(k[2]),
      low: parseFloat(k[3]),
      close: parseFloat(k[4]),
      volume: parseFloat(k[5]),
      closeTime: k[6]
    }));
  }

  async get24hrTicker(symbol) {
    const data = await this.httpRequest(
      `${this.baseUrl}/api/v3/ticker/24hr?symbol=${symbol}`,
      { method: 'GET' }
    );
    return {
      symbol: data.symbol,
      priceChange: parseFloat(data.priceChange),
      priceChangePercent: parseFloat(data.priceChangePercent),
      lastPrice: parseFloat(data.lastPrice),
      volume: parseFloat(data.volume),
      quoteVolume: parseFloat(data.quoteVolume)
    };
  }

  async getOrderBook(symbol, limit = 20) {
    return this.httpRequest(
      `${this.baseUrl}/api/v3/depth?symbol=${symbol}&limit=${limit}`,
      { method: 'GET' }
    );
  }

  // Volatility calculation
  async getVolatility(symbol, days = 7) {
    const klines = await this.getKlines(symbol, '1d', days + 1);
    if (klines.length < 2) return 0.05; // Default 5%
    
    const returns = [];
    for (let i = 1; i < klines.length; i++) {
      returns.push((klines[i].close - klines[i-1].close) / klines[i-1].close);
    }
    
    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const variance = returns.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / returns.length;
    const stdDev = Math.sqrt(variance);
    
    return stdDev; // Daily volatility
  }

  // Ping
  async ping() {
    return this.httpRequest(`${this.baseUrl}/api/v3/ping`, { method: 'GET' });
  }
}

module.exports = new BinanceRestService();
