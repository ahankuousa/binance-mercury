const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // Security: Expose only safe methods
  encryptKeys: (data) => ipcRenderer.invoke('binance:auth:encrypt', data),
  decryptKeys: (data) => ipcRenderer.invoke('binance:auth:decrypt', data),
  
  // Theme
  getTheme: () => ipcRenderer.invoke('app:theme:get'),
  setTheme: (theme) => ipcRenderer.invoke('app:theme:set', theme),
  
  // Binance API (proxied through main process for security)
  placeOrder: (order) => ipcRenderer.invoke('binance:order:place', order),
  cancelOrder: (orderId) => ipcRenderer.invoke('binance:order:cancel', orderId),
  getAccount: () => ipcRenderer.invoke('binance:account:get'),
  getOpenOrders: () => ipcRenderer.invoke('binance:order:getOpen'),
  
  // WebSocket subscriptions
  subscribeWS: (streams) => ipcRenderer.invoke('binance:ws:subscribe', streams),
  unsubscribeWS: (streams) => ipcRenderer.invoke('binance:ws:unsubscribe', streams),
  
  // Emergency
  emergencyStop: () => ipcRenderer.invoke('binance:emergency:stopAll'),
  
  // Platform info
  platform: process.platform
});
