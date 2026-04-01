function NetworkBanner({ isConnected, isTestnet }) {
  if (isConnected && !isTestnet) return null;

  if (!isConnected) {
    return (
      <div className="network-banner">
        ⚠️ 連線中斷，請檢查網路...
      </div>
    );
  }

  if (isTestnet) {
    return (
      <div className="network-banner testnet">
        🧪 Testnet 模式
      </div>
    );
  }

  return null;
}

export default NetworkBanner;
