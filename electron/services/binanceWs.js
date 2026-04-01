const WebSocket = require('ws');

class BinanceWsService {
  constructor() {
    this.ws = null;
    this.subscriptions = new Map();
    this.listeners = new Map();
    this.isConnected = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.isTestnet = false;
  }

  configure(isTestnet = false) {
    this.isTestnet = isTestnet;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const url = this.isTestnet
        ? 'wss://testnet.binance.vision/ws'
        : 'wss://stream.binance.com:9443/ws';

      this.ws = new WebSocket(url);

      this.ws.on('open', () => {
        console.log('[WS] Connected to Binance WebSocket');
        this.isConnected = true;
        this.reconnectAttempts = 0;
        this.resubscribeAll();
        resolve();
      });

      this.ws.on('message', (data) => {
        this.handleMessage(data);
      });

      this.ws.on('close', () => {
        console.log('[WS] Disconnected');
        this.isConnected = false;
        this.attemptReconnect();
      });

      this.ws.on('error', (error) => {
        console.error('[WS] Error:', error.message);
        reject(error);
      });
    });
  }

  handleMessage(data) {
    try {
      const msg = JSON.parse(data);
      
      // Handle array of streams
      if (Array.isArray(msg)) {
        msg.forEach(m => this.handleStreamMessage(m));
      } else {
        this.handleStreamMessage(msg);
      }
    } catch (e) {
      console.error('[WS] Parse error:', e.message);
    }
  }

  handleStreamMessage(msg) {
    // Extract stream name from combined stream
    if (msg.stream) {
      const handlers = this.subscriptions.get(msg.stream);
      if (handlers) {
        handlers.forEach(handler => handler(msg.data));
      }
    }

    // Handle user data stream
    if (msg.e === 'executionReport') {
      const handlers = this.subscriptions.get('userData');
      if (handlers) {
        handlers.forEach(handler => handler(msg));
      }
    }
  }

  subscribe(streams, callback) {
    if (!Array.isArray(streams)) streams = [streams];
    
    streams.forEach(stream => {
      if (!this.subscriptions.has(stream)) {
        this.subscriptions.set(stream, new Set());
      }
      this.subscriptions.get(stream).add(callback);
    });

    if (this.isConnected) {
      this.sendSubscription('SUBSCRIBE', streams);
    }
  }

  unsubscribe(streams) {
    if (!Array.isArray(streams)) streams = [streams];
    
    streams.forEach(stream => {
      this.subscriptions.delete(stream);
    });

    if (this.isConnected) {
      this.sendSubscription('UNSUBSCRIBE', streams);
    }
  }

  sendSubscription(type, streams) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({
        method: type,
        params: streams,
        id: Date.now()
      }));
    }
  }

  resubscribeAll() {
    const streams = Array.from(this.subscriptions.keys());
    if (streams.length > 0) {
      this.sendSubscription('SUBSCRIBE', streams);
    }
  }

  attemptReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('[WS] Max reconnect attempts reached');
      return;
    }

    this.reconnectAttempts++;
    const delay = Math.pow(2, this.reconnectAttempts) * 1000; // Exponential backoff

    console.log(`[WS] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts})`);
    
    setTimeout(() => {
      this.connect().catch(console.error);
    }, delay);
  }

  // Convenience methods for common subscriptions
  subscribeKline(symbol, interval, callback) {
    this.subscribe(`${symbol.toLowerCase()}@kline_${interval}`, callback);
  }

  subscribeTicker(symbol, callback) {
    this.subscribe(`${symbol.toLowerCase()}@ticker`, callback);
  }

  subscribeDepth(symbol, callback) {
    this.subscribe(`${symbol.toLowerCase()}@depth20@100ms`, callback);
  }

  subscribeUserData(callback) {
    // Note: Requires user data stream listen key from REST API
    this.subscribe('userData', callback);
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.subscriptions.clear();
    this.isConnected = false;
  }
}

module.exports = new BinanceWsService();
