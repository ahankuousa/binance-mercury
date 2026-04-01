// Export all strategies
const BaseStrategy = require('./BaseStrategy');
const GridStrategy = require('./GridStrategy');
const MeanReversionStrategy = require('./MeanReversionStrategy');
const TrendFollowStrategy = require('./TrendFollowStrategy');
const DCAStrategy = require('./DCAStrategy');

module.exports = {
  BaseStrategy,
  GridStrategy,
  MeanReversionStrategy,
  TrendFollowStrategy,
  DCAStrategy,
  
  createStrategy(type, config) {
    switch (type) {
      case 'grid':
        return new GridStrategy(config);
      case 'mean_reversion':
        return new MeanReversionStrategy(config);
      case 'trend_follow':
        return new TrendFollowStrategy(config);
      case 'dca':
        return new DCAStrategy(config);
      default:
        throw new Error(`Unknown strategy type: ${type}`);
    }
  }
};
