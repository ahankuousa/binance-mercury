const log = require('electron-log');
const path = require('path');
const { app } = require('electron');

// Configure structured JSON logging
log.transports.file.resolvePathFn = () => {
  const logPath = app.getPath('userData') + '/logs/';
  require('fs').mkdirSync(logPath, { recursive: true });
  return logPath + 'app.json.log';
};

log.transports.file.format = '{json}';
log.transports.file.level = 'info';
log.transports.console.level = 'debug';

// Structured log helper
function createLogger(category) {
  return {
    info: (action, detail = {}) => {
      log.info({
        timestamp: new Date().toISOString(),
        level: 'info',
        category,
        action,
        detail
      });
    },
    warn: (action, detail = {}) => {
      log.warn({
        timestamp: new Date().toISOString(),
        level: 'warn',
        category,
        action,
        detail
      });
    },
    error: (action, detail = {}) => {
      log.error({
        timestamp: new Date().toISOString(),
        level: 'error',
        category,
        action,
        detail
      });
    },
    critical: (action, detail = {}) => {
      log.error({
        timestamp: new Date().toISOString(),
        level: 'critical',
        category,
        action,
        detail
      });
    }
  };
}

module.exports = {
  API: createLogger('API'),
  ORDER: createLogger('ORDER'),
  STRATEGY: createLogger('STRATEGY'),
  SYSTEM: createLogger('SYSTEM'),
  SECURITY: createLogger('SECURITY')
};
