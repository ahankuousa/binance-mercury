function Market() {
  return (
    <div>
      <h2 style={{ fontSize: '1.5rem', marginBottom: '1.5rem' }}>市場行情</h2>
      
      <div className="card">
        <div className="card-header">
          <h3>熱門幣種</h3>
        </div>
        <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '3rem' }}>
          等待市場數據...
        </div>
      </div>
    </div>
  );
}

export default Market;
