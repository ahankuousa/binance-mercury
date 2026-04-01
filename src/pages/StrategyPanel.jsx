import { useState } from 'react';
import StrategyConfigModal from '../components/StrategyConfigModal';

function StrategyPanel() {
  const [activeModal, setActiveModal] = useState(null);
  const [strategies, setStrategies] = useState([]);

  const handleSaveStrategy = (strategyConfig) => {
    setStrategies(prev => [...prev, { ...strategyConfig, id: Date.now() }]);
    console.log('Strategy saved:', strategyConfig);
  };

  const strategyTypes = [
    {
      type: 'grid',
      name: '網格交易',
      icon: '📊',
      description: '在設定的價格區間內自動低買高賣'
    },
    {
      type: 'mean_reversion',
      name: 'RSI + 布林帶',
      icon: '📉',
      description: '均值回歸策略'
    },
    {
      type: 'trend_follow',
      name: 'MACD + EMA',
      icon: '📈',
      description: '趨勢追蹤策略'
    },
    {
      type: 'dca',
      name: 'DCA 智能補倉',
      icon: '💰',
      description: '分批買入均攤成本'
    },
  ];

  return (
    <div>
      <h2 style={{ fontSize: '1.5rem', marginBottom: '1.5rem' }}>策略管理</h2>
      
      {/* Active Strategies */}
      {strategies.length > 0 && (
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <h3 style={{ marginBottom: '1rem' }}>🚀 活躍策略</h3>
          {strategies.map((s, i) => (
            <div key={i} style={{
              padding: '1rem',
              background: 'var(--bg-tertiary)',
              borderRadius: '8px',
              marginBottom: '0.5rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <span style={{ fontWeight: 600 }}>{s.name}</span>
                <span style={{ marginLeft: '0.5rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                  {s.symbol} • {s.template}
                </span>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <span style={{
                  padding: '0.25rem 0.75rem',
                  background: s.status === 'running' ? 'var(--success)' : 'var(--text-muted)',
                  borderRadius: '12px',
                  fontSize: '0.75rem',
                  color: '#000'
                }}>
                  {s.status === 'running' ? '運行中' : '已停止'}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
      
      {/* Strategy Templates */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1.5rem' }}>
        {strategyTypes.map((s) => (
          <div key={s.type} className="card">
            <h3 style={{ marginBottom: '1rem' }}>
              {s.icon} {s.name}
            </h3>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem', fontSize: '0.875rem' }}>
              {s.description}
            </p>
            <button 
              className="btn btn-primary" 
              style={{ width: '100%' }}
              onClick={() => setActiveModal(s.type)}
            >
              設定策略
            </button>
          </div>
        ))}
      </div>

      {/* Modal */}
      {activeModal && (
        <StrategyConfigModal
          strategy={activeModal}
          onClose={() => setActiveModal(null)}
          onSave={handleSaveStrategy}
        />
      )}
    </div>
  );
}

export default StrategyPanel;
