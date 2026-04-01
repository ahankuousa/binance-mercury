const logger = require('./logger');
const rateLimiter = require('./rateLimiter');
const binanceRest = require('./binanceRest');

class OrderRouter {
  constructor(binanceRestService, database) {
    this.binance = binanceRestService;
    this.db = database;
    this.pendingOrders = new Map();
    this.orderHistory = [];
  }

  async routeOrder(orderParams) {
    const clientOrderId = `ORD_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    logger.ORDER.info('ORDER_SUBMITTED', { clientOrderId, ...orderParams });

    try {
      // Check rate limit
      await rateLimiter.executeOrder(async () => {});

      // Place order via Binance REST
      const result = await this.binance.placeOrder({
        ...orderParams,
        clientOrderId,
        strategyType: orderParams.strategyType || null
      });

      // Record in local DB
      if (this.db) {
        this.db.createOrder({
          clientOrderId,
          binanceOrderId: result.orderId ? result.orderId.toString() : null,
          symbol: orderParams.symbol,
          side: orderParams.side,
          type: orderParams.type,
          price: orderParams.price || null,
          quantity: orderParams.quantity,
          status: 'new',
          strategyType: orderParams.strategyType || null
        });
      }

      const orderRecord = {
        clientOrderId,
        binanceOrderId: result.orderId ? result.orderId.toString() : null,
        symbol: orderParams.symbol,
        side: orderParams.side,
        type: orderParams.type,
        price: orderParams.price,
        quantity: orderParams.quantity,
        status: 'FILLED',
        fillPrice: result.price || orderParams.price,
        fillQty: result.executedQty || orderParams.quantity,
        timestamp: Date.now()
      };

      this.pendingOrders.set(clientOrderId, orderRecord);
      this.orderHistory.push(orderRecord);

      logger.ORDER.info('ORDER_FILLED', { clientOrderId, fillPrice: result.price });

      // Update DB
      if (this.db) {
        this.db.updateOrder(clientOrderId, {
          status: 'filled',
          binanceOrderId: result.orderId ? result.orderId.toString() : null,
          filledQuantity: parseFloat(result.executedQty || orderParams.quantity),
          avgFillPrice: parseFloat(result.price || orderParams.price),
          filledAt: new Date().toISOString()
        });
      }

      return { success: true, clientOrderId, result };

    } catch (error) {
      logger.ORDER.error('ORDER_FAILED', { clientOrderId, error: error.message });

      if (this.db) {
        this.db.updateOrder(clientOrderId, {
          status: 'failed'
        });
      }

      return { success: false, clientOrderId, error: error.message };
    }
  }

  async cancelOrder(symbol, orderId) {
    logger.ORDER.info('CANCEL_REQUESTED', { symbol, orderId });
    
    try {
      const result = await rateLimiter.executeOrder(async () => {
        return await this.binance.cancelOrder(symbol, orderId);
      });

      this.orderHistory.push({
        orderId,
        symbol,
        type: 'CANCEL',
        timestamp: Date.now()
      });

      logger.ORDER.info('ORDER_CANCELLED', { orderId });
      return { success: true, result };

    } catch (error) {
      logger.ORDER.error('CANCEL_FAILED', { orderId, error: error.message });
      return { success: false, error: error.message };
    }
  }

  async cancelAllOrders(symbol) {
    logger.ORDER.info('CANCEL_ALL_REQUESTED', { symbol });
    
    try {
      const result = await rateLimiter.executeOrder(async () => {
        return await this.binance.cancelAllOrders(symbol);
      });

      // Clear pending orders for this symbol
      for (const [orderId, order] of this.pendingOrders) {
        if (order.symbol === symbol) {
          this.pendingOrders.delete(orderId);
        }
      }

      logger.ORDER.info('ALL_ORDERS_CANCELLED', { symbol });
      return { success: true, result };

    } catch (error) {
      logger.ORDER.error('CANCEL_ALL_FAILED', { symbol, error: error.message });
      return { success: false, error: error.message };
    }
  }

  getPendingOrders() {
    return Array.from(this.pendingOrders.values());
  }

  getOrderHistory(limit = 100) {
    return this.orderHistory.slice(-limit);
  }
}

module.exports = OrderRouter;
