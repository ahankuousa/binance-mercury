function OrderConfirmDialog({ isOpen, order, onConfirm, onCancel }) {
  if (!isOpen || !order) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(0,0,0,0.7)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 2000
    }}>
      <div className="card" style={{ maxWidth: '400px', width: '90%' }}>
        <h3 style={{ marginBottom: '1rem' }}>⚠️ 確認訂單</h3>
        
        <div style={{ marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <span style={{ color: 'var(--text-secondary)' }}>幣種</span>
            <span>{order.symbol}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <span style={{ color: 'var(--text-secondary)' }}>方向</span>
            <span style={{ color: order.side === 'BUY' ? 'var(--success)' : 'var(--danger)' }}>
              {order.side === 'BUY' ? '買入' : '賣出'}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <span style={{ color: 'var(--text-secondary)' }}>數量</span>
            <span>{order.quantity}</span>
          </div>
          {order.price && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)' }}>價格</span>
              <span>{order.price}</span>
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <button 
            className="btn" 
            onClick={onCancel}
            style={{ background: 'var(--bg-tertiary)' }}
          >
            取消
          </button>
          <button 
            className="btn btn-primary" 
            onClick={onConfirm}
          >
            確認
          </button>
        </div>
      </div>
    </div>
  );
}

export default OrderConfirmDialog;
