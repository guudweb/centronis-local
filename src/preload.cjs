const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('centronis', {
  onBackendStatus: (callback) => ipcRenderer.on('backend-status', (_, data) => callback(data)),
  onServerReady: (callback) => ipcRenderer.on('server-ready', (_, data) => callback(data)),
  onServerError: (callback) => ipcRenderer.on('server-error', (_, msg) => callback(msg)),
  openInBrowser: (url) => ipcRenderer.send('open-in-browser', url),
  openDataFolder: () => ipcRenderer.send('open-data-folder'),
  getVersion: () => process.env.npm_package_version || '1.0.0',
  getPort: () => parseInt(process.env.CENTRONIS_PORT || '3000', 10),
  setupComplete: (data) => ipcRenderer.send('setup-complete', data),
})
