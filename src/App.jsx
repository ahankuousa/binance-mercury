import { useState, useEffect } from 'react';
import './index.css';

// Pages
import Dashboard from './pages/Dashboard';
import Terminal from './pages/Terminal';
import Market from './pages/Market';
import StrategyPanel from './pages/StrategyPanel';
import Settings from './pages/Settings';

function App() {
  const [currentPage, setCurrentPage] = useState('dashboard');
  const [theme, setTheme] = useState('dark');
  const [isTestnet, setIsTestnet] = useState(false);
  const [isConnected, setIsConnected] = useState(true);

  useEffect(() => {
    // Load saved theme
    window.electronAPI?.getTheme?.().then(savedTheme => {
      if (savedTheme) setTheme(savedTheme);
    });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    window.electronAPI?.setTheme?.(theme);
  }, [theme]);

  const handleEmergencyStop = async () => {
    if (window.confirm('🔴 確認緊急停止？\n\n將取消所有掛單並賣出所有持倉！')) {
      try {
        await window.electronAPI?.emergencyStop?.();
        alert('緊急停止已執行');
      } catch (error) {
        alert('執行失敗: ' + error.message);
      }
    }
  };

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard': return <Dashboard />;
      case 'terminal': return <Terminal />;
      case 'market': return <Market />;
      case 'strategy': return <StrategyPanel />;
      case 'settings': return <Settings />;
      default: return <Dashboard />;
    }
  };

  const navItems = [
    { id: 'dashboard', label: '📊 總覽' },
    { id: 'terminal', label: '💱 交易' },
    { id: 'market', label: '📈 行情' },
    { id: 'strategy', label: '⚡ 策略' },
    { id: 'settings', label: '⚙️ 設定' },
  ];

  return (
    <>
      {/* Emergency Stop Button */}
      <button 
        className="emergency-stop" 
        onClick={handleEmergencyStop}
        title="Ctrl+Shift+Q"
      >
        🔴 緊急停止
      </button>

      {/* Network Banner */}
      {!isConnected && (
        <div className="network-banner">
          ⚠️ 連線中斷，請檢查網路...
        </div>
      )}
      {isTestnet && isConnected && (
        <div className="network-banner testnet">
          🧪 Testnet 模式
        </div>
      )}

      <div className="app-container">
        {/* Sidebar */}
        <nav className="sidebar">
          <div style={{ padding: '1.5rem', borderBottom: '1px solid var(--border-color)' }}>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--primary)' }}>
              Binance Mercury
            </h1>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
              專業量化交易終端
            </div>
          </div>
          
          <div style={{ flex: 1, paddingTop: '0.5rem' }}>
            {navItems.map(item => (
              <div
                key={item.id}
                className={`nav-item ${currentPage === item.id ? 'active' : ''}`}
                onClick={() => setCurrentPage(item.id)}
              >
                {item.label}
              </div>
            ))}
          </div>
          
          <div style={{ padding: '1rem', borderTop: '1px solid var(--border-color)' }}>
            <button 
              className="btn" 
              onClick={toggleTheme}
              style={{ width: '100%', background: 'var(--bg-tertiary)', marginBottom: '0.5rem' }}
            >
              {theme === 'dark' ? '☀️ 淺色' : '🌙 深色'}
            </button>
            <div style={{ 
              fontSize: '0.75rem', 
              color: 'var(--text-muted)', 
              textAlign: 'center',
              marginTop: '0.5rem'
            }}>
              v1.0.0
            </div>
          </div>
        </nav>

        {/* Main Content */}
        <main className="main-content">
          {renderPage()}
        </main>
      </div>
    </>
  );
}

export default App;
