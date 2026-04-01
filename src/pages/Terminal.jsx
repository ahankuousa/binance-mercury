function Terminal() {
  return (
    <div>
      <h2 style={{ fontSize: '1.5rem', marginBottom: '1.5rem' }}>交易終端</h2>
      
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
        <div className="card">
          <h3 style={{ marginBottom: '1rem' }}>下單</h3>
          <div style={{ display: 'grid', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>幣種</label>
              <select className="input">
                <option>BTCUSDT</option>
                <option>ETHUSDT</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>數量</label>
              <input type="text" className="input" placeholder="0.00" />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '0.5rem', fontSize: '0.875rem' }}>價格</label>
              <input type="text" className="input" placeholder="0.00" />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
              <button className="btn btn-primary">買入</button>
              <button className="btn btn-danger">賣出</button>
            </div>
          </div>
        </div>

        <div className="card">
          <h3 style={{ marginBottom: '1rem' }}>訂單簿</h3>
          <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '2rem' }}>
            等待市場數據...
          </div>
        </div>
      </div>
    </div>
  );
}

export default Terminal;
