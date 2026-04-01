import { useState } from 'react';

function Settings() {
  const [apiKey, setApiKey] = useState('');
  const [apiSecret, setApiSecret] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [status, setStatus] = useState({ type: '', message: '' });
  const [isTestnet, setIsTestnet] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const handleSaveKeys = async () => {
    if (!apiKey || !apiSecret || !password) {
      setStatus({ type: 'error', message: '請填寫所有欄位' });
      return;
    }
    
    if (password !== confirmPassword) {
      setStatus({ type: 'error', message: '密碼確認不符' });
      return;
    }
    
    if (password.length < 8) {
      setStatus({ type: 'error', message: '密碼至少需要 8 個字元' });
      return;
    }
    
    setIsSaving(true);
    try {
      await window.electronAPI?.encryptKeys({ apiKey, apiSecret, password });
      setStatus({ type: 'success', message: 'API Key 已安全儲存！' });
      setApiKey('');
      setApiSecret('');
      setPassword('');
      setConfirmPassword('');
    } catch (error) {
      setStatus({ type: 'error', message: '儲存失敗: ' + error.message });
    }
    setIsSaving(false);
  };

  return (
    <div style={{ maxWidth: '600px', margin: '0 auto' }}>
      <h2 style={{ fontSize: '1.5rem', marginBottom: '2rem' }}>帳戶設定</h2>
      
      {/* API Key Section */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <h3 style={{ marginBottom: '1.5rem' }}>🔐 Binance API Key</h3>
        
        <div style={{ marginBottom: '1rem' }}>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
            API Key
          </label>
          <input
            type="text"
            className="input"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="請輸入 Binance API Key"
          />
        </div>
        
        <div style={{ marginBottom: '1rem' }}>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
            API Secret
          </label>
          <input
            type="password"
            className="input"
            value={apiSecret}
            onChange={(e) => setApiSecret(e.target.value)}
            placeholder="請輸入 Binance API Secret"
          />
        </div>
        
        <div style={{ marginBottom: '1rem' }}>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
            💼 錢包密碼（用於加密保護）
          </label>
          <input
            type="password"
            className="input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="請輸入密碼（至少 8 字元）"
          />
        </div>
        
        <div style={{ marginBottom: '1.5rem' }}>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
            確認密碼
          </label>
          <input
            type="password"
            className="input"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="再次輸入密碼"
          />
        </div>
        
        {status.message && (
          <div style={{
            padding: '1rem',
            marginBottom: '1rem',
            borderRadius: '8px',
            background: status.type === 'error' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
            color: status.type === 'error' ? 'var(--danger)' : 'var(--success)',
            fontSize: '0.875rem'
          }}>
            {status.message}
          </div>
        )}
        
        <button
          className="btn btn-primary"
          onClick={handleSaveKeys}
          disabled={isSaving}
          style={{ width: '100%' }}
        >
          {isSaving ? '儲存中...' : '💾 加密儲存'}
        </button>
        
        <div style={{ marginTop: '1rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
          ⚠️ 您的 API Key 將使用 AES-256-GCM 加密後儲存
        </div>
      </div>
      
      {/* Testnet Toggle */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ marginBottom: '0.25rem' }}>🧪 Testnet 模式</h3>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
              在 Testnet 環境中測試，不使用真實資金
            </p>
          </div>
          <label style={{ position: 'relative', display: 'inline-block', width: '50px', height: '26px' }}>
            <input
              type="checkbox"
              checked={isTestnet}
              onChange={(e) => setIsTestnet(e.target.checked)}
              style={{ opacity: 0, width: 0, height: 0 }}
            />
            <span style={{
              position: 'absolute',
              cursor: 'pointer',
              top: 0, left: 0, right: 0, bottom: 0,
              backgroundColor: isTestnet ? 'var(--primary)' : 'var(--bg-tertiary)',
              transition: '0.3s',
              borderRadius: '26px'
            }}>
              <span style={{
                position: 'absolute',
                content: '',
                height: '20px',
                width: '20px',
                left: isTestnet ? '28px' : '3px',
                bottom: '3px',
                backgroundColor: 'white',
                transition: '0.3s',
                borderRadius: '50%'
              }} />
            </span>
          </label>
        </div>
      </div>
      
      {/* Risk Settings */}
      <div className="card">
        <h3 style={{ marginBottom: '1.5rem' }}>⚠️ 風險控制設定</h3>
        
        <div style={{ marginBottom: '1rem' }}>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
            單日最大損失上限
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <input
              type="range"
              min="1"
              max="20"
              defaultValue="10"
              style={{ flex: 1 }}
            />
            <span style={{ minWidth: '50px', textAlign: 'right' }}>10%</span>
          </div>
        </div>
        
        <div style={{ marginBottom: '1rem' }}>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
            單筆訂單二次確認門檻
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <input
              type="range"
              min="100"
              max="10000"
              step="100"
              defaultValue="1000"
              style={{ flex: 1 }}
            />
            <span style={{ minWidth: '80px', textAlign: 'right' }}>$1,000 USDT</span>
          </div>
        </div>
        
        <div>
          <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>
            單幣種最大持倉比例
          </label>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <input
              type="range"
              min="5"
              max="50"
              defaultValue="20"
              style={{ flex: 1 }}
            />
            <span style={{ minWidth: '50px', textAlign: 'right' }}>20%</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Settings;
