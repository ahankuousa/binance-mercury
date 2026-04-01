function Dashboard() {
  return (
    <div>
      <h2 style={{ fontSize: '1.5rem', marginBottom: '1.5rem' }}>帳戶總覽</h2>
      
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem', marginBottom: '2rem' }}>
        <div className="card">
          <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>總資產 (USDT)</div>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--primary)' }}>--</div>
        </div>
        <div className="card">
          <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>今日盈虧</div>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--success)' }}>--</div>
        </div>
        <div className="card">
          <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>活躍策略</div>
          <div style={{ fontSize: '2rem', fontWeight: 700 }}>0</div>
        </div>
        <div className="card">
          <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem' }}>掛單數</div>
          <div style={{ fontSize: '2rem', fontWeight: 700 }}>0</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3>持倉狀態</h3>
        </div>
        <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '3rem' }}>
          尚未連接 Binance 帳戶<br/>
          <small>請在設定中輸入 API Key</small>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
