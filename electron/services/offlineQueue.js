const Store = require('electron-store');
const logger = require('./logger');
const orderRouter = require('./orderRouter');

const store = new Store({ name: 'offlineQueue' });

class OfflineQueue {
  constructor() {
    this.queue = store.get('queue', []);
    this.isProcessing = false;
    this.maxRetries = 3;
  }

  add(orderParams) {
    const queueItem = {
      id: `Q_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      ...orderParams,
      retries: 0,
      status: 'PENDING',
      queuedAt: Date.now()
    };

    this.queue.push(queueItem);
    this.save();
    
    logger.ORDER.info('order_queued', { queueId: queueItem.id, orderParams });
    return queueItem.id;
  }

  save() {
    store.set('queue', this.queue);
  }

  async processQueue() {
    if (this.isProcessing || this.queue.length === 0) {
      return;
    }

    this.isProcessing = true;
    logger.ORDER.info('queue_processing_start', { queueLength: this.queue.length });

    const processedIds = [];
    const failedItems = [];

    for (const item of this.queue) {
      if (item.status !== 'PENDING') continue;

      try {
        logger.ORDER.info('queue_item_executing', { queueId: item.id });
        
        const result = await orderRouter.executeOrder(item.orderParams);
        
        if (result.success) {
          processedIds.push(item.id);
          logger.ORDER.info('queue_item_success', { queueId: item.id });
        } else {
          item.retries++;
          if (item.retries >= this.maxRetries) {
            item.status = 'FAILED';
            item.lastError = result.error;
            failedItems.push(item);
            logger.ORDER.error('queue_item_max_retries', { queueId: item.id });
          } else {
            logger.ORDER.warn('queue_item_retry', { queueId: item.id, retries: item.retries });
          }
        }
      } catch (error) {
        item.retries++;
        item.lastError = error.message;
        logger.ORDER.error('queue_item_error', { queueId: item.id, error: error.message });
      }
    }

    // Remove processed items
    this.queue = this.queue.filter(item => !processedIds.includes(item.id));
    this.save();

    this.isProcessing = false;
    
    logger.ORDER.info('queue_processing_complete', { 
      processed: processedIds.length, 
      failed: failedItems.length 
    });

    return { processed: processedIds.length, failed: failedItems };
  }

  getQueue() {
    return this.queue;
  }

  clear() {
    this.queue = [];
    this.save();
    logger.ORDER.info('queue_cleared', {});
  }

  removeItem(queueId) {
    this.queue = this.queue.filter(item => item.id !== queueId);
    this.save();
    logger.ORDER.info('queue_item_removed', { queueId });
  }
}

module.exports = new OfflineQueue();
