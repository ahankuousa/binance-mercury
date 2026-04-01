const logger = require('./logger');

class RateLimiter {
  constructor() {
    // Binance rate limits (conservative)
    this.limits = {
      'ORDER_RATE': { maxRequests: 10, windowMs: 1000 },      // 10 orders/sec
      'REQUEST_RATE': { maxRequests: 1200, windowMs: 60000 }, // 1200 requests/min
      'WEIGHT_RATE': { maxRequests: 6000, windowMs: 60000 }    // 6000 weight/min
    };
    
    this.queues = {
      'ORDER_RATE': [],
      'REQUEST_RATE': [],
      'WEIGHT_RATE': []
    };

    this.processing = {
      'ORDER_RATE': false,
      'REQUEST_RATE': false,
      'WEIGHT_RATE': false
    };
  }

  async checkLimit(type, weight = 1) {
    const limit = this.limits[type];
    const now = Date.now();
    
    // Clean old requests
    this.queues[type] = this.queues[type].filter(ts => now - ts < limit.windowMs);
    
    if (this.queues[type].length >= limit.maxRequests) {
      const oldestRequest = this.queues[type][0];
      const waitTime = limit.windowMs - (now - oldestRequest);
      logger.API.warn('rate_limit_wait', { type, waitTime, current: this.queues[type].length });
      return waitTime;
    }
    
    return 0;
  }

  async execute(type, fn, weight = 1) {
    const limit = this.limits[type];
    let waitTime;
    
    while ((waitTime = await this.checkLimit(type, weight)) > 0) {
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
    
    const now = Date.now();
    this.queues[type].push(now);
    
    logger.API.info('rate_limit_execute', { type, weight });
    return fn();
  }

  // Order-specific execution with safety
  async executeOrder(orderFn) {
    return this.execute('ORDER_RATE', orderFn, 1);
  }

  // Request execution
  async executeRequest(requestFn, weight = 1) {
    return this.execute('REQUEST_RATE', requestFn, weight);
  }
}

module.exports = new RateLimiter();
