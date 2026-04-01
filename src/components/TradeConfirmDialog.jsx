function TradeConfirmDialog({ order, onConfirm, onCancel }) {
  if (!order) return null;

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
      <div className="card" style={{ width: '90%', maxWidth: '400px' }}>
        <h3 style={{ marginBottom: '1.5rem', color: order.side === 'BUY' ? 'var(--success)' : 'var(--danger)' }}>
          {order.side === 'BUY' ? '📈 確認買入' : '📉 確認賣出'}
        </h3>
        
        <div style={{ marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <span style={{ color: 'var(--text-secondary)' }}>幣種</span>
            <span style={{ fontWeight: 600 }}>{order.symbol}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <span style={{ color: 'var(--text-secondary)' }}>數量</span>
            <span style={{ fontWeight: 600 }}>{order.quantity}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <span style={{ color: 'var(--text-secondary)' }}>價格</span>
            <span style={{ fontWeight: 600 }}>{order.price || '市價'}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '1rem', background: 'var(--bg-tertiary)', borderRadius: '8px' }}>
            <span style={{ color: 'var(--text-secondary)' }}>總金額</span>
            <span style={{ fontWeight: 700, color: order.side === 'BUY' ? 'var(--success)' : 'var(--danger)' }}>
              ≈ ${order.quoteQuantity?.toFixed(2) || '--'} USDT
            </span>
          </div>
        </div>

        {order.requiresConfirmation && (
          <div style={{
            padding: '1rem',
            marginBottom: '1.5rem',
            background: 'rgba(245, 158, 11, 0.1)',
            border: '1px solid var(--warning)',
            borderRadius: '8px',
            fontSize: '0.875rem',
            color: 'var(--warning)'
          }}>
            ⚠️ 這筆訂單超過您的二次確認門檻
          </div>
        )}
        
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <button className="btn" onClick={onCancel} style={{ background: 'var(--bg-tertiary)' }}>
            取消
          </button>
          <button 
            className={`btn ${order.side === 'BUY' ? 'btn-primary' : 'btn-danger'}`}
            onClick={onConfirm}
          >
            確認{order.side === 'BUY' ? '買入' : '賣出'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default TradeConfirmDialog;
