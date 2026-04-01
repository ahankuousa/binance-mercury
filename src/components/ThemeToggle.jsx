function ThemeToggle({ theme, onToggle }) {
  return (
    <button 
      className="btn" 
      onClick={onToggle}
      style={{ 
        width: '100%', 
        background: 'var(--bg-tertiary)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.5rem'
      }}
    >
      {theme === 'dark' ? (
        <>
          ☀️ <span>淺色</span>
        </>
      ) : (
        <>
          🌙 <span>深色</span>
        </>
      )}
    </button>
  );
}

export default ThemeToggle;
