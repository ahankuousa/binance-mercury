import { useState } from 'react';

const TEMPLATES = {
  grid: [
    { name: '保守型', config: { gridCount: 10, investmentPercent: 10, profitTargetPerGrid: 0.5 } },
    { name: '平衡型', config: { gridCount: 30, investmentPercent: 20, profitTargetPerGrid: 0.3 } },
    { name: '積極型', config: { gridCount: 50, investmentPercent: 40, profitTargetPerGrid: 0.2 } },
  ],
  mean_reversion: [
    { name: '保守型', config: { rsiPeriod: 14, rsiOversold: 30, rsiOverbought: 70 } },
    { name: '平衡型', config: { rsiPeriod: 14, rsiOversold: 30, rsiOverbought: 70 } },
    { name: '積極型', config: { rsiPeriod: 21, rsiOversold: 25, rsiOverbought: 75 } },
  ],
  trend_follow: [
    { name: '保守型', config: { macdFast: 12, macdSlow: 26, emaPeriod: 200 } },
    { name: '平衡型', config: { macdFast: 12, macdSlow: 26, emaPeriod: 200 } },
    { name: '積極型', config: { macdFast: 8, macdSlow: 24, emaPeriod: 100 } },
  ],
  dca: [
    { name: '保守型', config: { maxLayers: 3, layerSpacingPercent: 5, multiplier: 1.5 } },
    { name: '平衡型', config: { maxLayers: 5, layerSpacingPercent: 5, multiplier: 1.5 } },
    { name: '積極型', config: { maxLayers: 10, layerSpacingPercent: 3, multiplier: 2.0 } },
  ],
};

function getDefaultConfig(type) {
  const balanced = TEMPLATES[type]?.[1]?.config || {};
  return { ...balanced };
}

function StrategyConfigModal({ strategy, onClose, onSave }) {
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [template, setTemplate] = useState('balanced');
  const [isRunning, setIsRunning] = useState(false);
  const [config, setConfig] = useState(getDefaultConfig(strategy));

  const handleTemplateChange = (index) => {
    setTemplate(['conservative', 'balanced', 'aggressive'][index]);
    setConfig(TEMPLATES[strategy]?.[index]?.config || {});
  };

  const handleSave = () => {
    onSave({
      strategyType: strategy,
      symbol,
      config,
      template,
      status: isRunning ? 'running' : 'stopped'
    });
    onClose();
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0, left: 0, right: 0, bottom: 0,
      background: 'rgba(0,0,0,0.8)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000
    }}>
      <div className="card" style={{ width: '90%', maxWidth: '500px', maxHeight: '90vh', overflow: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
          <h3>⚙️ 策略設定</h3>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '1.5rem', cursor: 'pointer' }}>×</button>
        </div>

        {/* Symbol Selection */}
        <div style={{ marginBottom: '1.5rem' }}>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>交易幣種</label>
          <select className="input" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
            <option value="BTCUSDT">BTCUSDT</option>
            <option value="ETHUSDT">ETHUSDT</option>
            <option value="BNBUSDT">BNBUSDT</option>
          </select>
        </div>

        {/* Template Selection */}
        <div style={{ marginBottom: '1.5rem' }}>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>風險模板</label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
            {['保守型', '平衡型', '積極型'].map((name, index) => (
              <button
                key={name}
                onClick={() => handleTemplateChange(index)}
                style={{
                  padding: '0.75rem',
                  background: template === ['conservative', 'balanced', 'aggressive'][index] 
                    ? 'var(--primary)' 
                    : 'var(--bg-tertiary)',
                  color: template === ['conservative', 'balanced', 'aggressive'][index] 
                    ? '#000' 
                    : 'var(--text-primary)',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontWeight: 600
                }}
              >
                {name}
              </button>
            ))}
          </div>
        </div>

        {/* Strategy-specific config display */}
        <div style={{ marginBottom: '1.5rem', padding: '1rem', background: 'var(--bg-tertiary)', borderRadius: '8px' }}>
          <h4 style={{ marginBottom: '1rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>目前參數</h4>
          <pre style={{ fontSize: '0.8rem', color: 'var(--text-primary)', whiteSpace: 'pre-wrap' }}>
            {JSON.stringify(config, null, 2)}
          </pre>
        </div>

        {/* Auto-run toggle */}
        <div style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={isRunning}
              onChange={(e) => setIsRunning(e.target.checked)}
            />
            <span style={{ fontSize: '0.875rem' }}>立即啟動策略</span>
          </label>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <button className="btn" onClick={onClose} style={{ background: 'var(--bg-tertiary)' }}>
            取消
          </button>
          <button className="btn btn-primary" onClick={handleSave}>
            {isRunning ? '🚀 儲存並啟動' : '💾 儲存'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default StrategyConfigModal;
