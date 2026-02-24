const { app, BrowserWindow, Tray, Menu, shell, ipcMain, nativeImage } = require('electron')
const path = require('path')
const http = require('http')
const { BackendManager } = require('./backend-manager.cjs')
const { getLocalIPs } = require('./network.cjs')

let mainWindow
let setupWindow
let tray
let backendManager

function createAppIcon() {
  // Create a 64x64 blue icon with "C" for tray/window
  const size = 64
  const canvas = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <rect width="${size}" height="${size}" rx="12" fill="#3B82F6"/>
    <text x="32" y="44" font-family="Arial,sans-serif" font-size="40" font-weight="bold" fill="white" text-anchor="middle">C</text>
  </svg>`
  return nativeImage.createFromBuffer(Buffer.from(canvas))
}

function createDashboardWindow() {
  mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    minWidth: 700,
    minHeight: 500,
    resizable: true,
    icon: createAppIcon(),
    title: 'Centronis Server',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs')
    }
  })

  mainWindow.loadFile(path.join(__dirname, 'ui/dashboard.html'))

  mainWindow.on('close', (event) => {
    // Minimize to tray instead of closing
    event.preventDefault()
    mainWindow.hide()
  })
}

function createSetupWindow() {
  setupWindow = new BrowserWindow({
    width: 520,
    height: 680,
    resizable: false,
    icon: createAppIcon(),
    title: 'Centronis - Configuraci\u00f3n Inicial',
    autoHideMenuBar: true,
    center: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.cjs')
    }
  })

  setupWindow.loadFile(path.join(__dirname, 'ui/setup.html'))

  setupWindow.on('closed', () => {
    setupWindow = null
  })
}

function createTray() {
  tray = new Tray(createAppIcon())
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Abrir Panel', click: () => { if (mainWindow) mainWindow.show() } },
    { label: 'Abrir en Navegador', click: () => {
      const port = backendManager ? backendManager.port : 3000
      shell.openExternal(`http://localhost:${port}`)
    }},
    { type: 'separator' },
    { label: 'Salir', click: () => {
      if (backendManager) backendManager.stop()
      app.exit(0)
    }}
  ])
  tray.setToolTip('Centronis Server')
  tray.setContextMenu(contextMenu)
  tray.on('click', () => { if (mainWindow) mainWindow.show() })
}

function checkNeedsSetup(port) {
  return new Promise((resolve) => {
    http.get(`http://localhost:${port}/api/v1/setup/status`, (res) => {
      let body = ''
      res.on('data', (chunk) => { body += chunk })
      res.on('end', () => {
        try {
          const data = JSON.parse(body)
          resolve(data.data?.needsSetup === true)
        } catch {
          resolve(true)
        }
      })
    }).on('error', () => {
      resolve(true) // On error, assume needs setup
    })
  })
}

function showDashboard() {
  if (!mainWindow) createDashboardWindow()
  mainWindow.show()

  const ips = getLocalIPs()
  mainWindow.webContents.send('server-ready', {
    port: backendManager.port,
    ips: ips,
    dbPath: backendManager.dbPath
  })
}

app.whenReady().then(async () => {
  createTray()

  // IPC handlers
  ipcMain.on('open-in-browser', (_, url) => {
    shell.openExternal(url)
  })

  ipcMain.on('open-data-folder', () => {
    shell.openPath(app.getPath('userData'))
  })

  // Handle setup completion from setup window
  ipcMain.on('setup-complete', async (_, data) => {
    console.log('Setup complete:', data)

    // Update config with institution info
    if (backendManager && data) {
      backendManager.updateConfig({
        tenantSlug: data.institutionSlug || 'default',
        institutionName: data.institutionName || '',
        firstRun: false,
      })
    }

    // Close setup window after a brief delay for the success screen,
    // then restart backend with the real tenant slug and show dashboard
    setTimeout(async () => {
      if (setupWindow && !setupWindow.isDestroyed()) {
        setupWindow.destroy()
        setupWindow = null
      }

      try {
        // Restart backend so it picks up the new DEFAULT_TENANT_SLUG
        await backendManager.restart()
        showDashboard()
      } catch (err) {
        console.error('Failed to restart backend:', err)
        showDashboard() // Show dashboard anyway with error state
      }
    }, 3000)
  })

  backendManager = new BackendManager(app)

  // Pass port to preload via env
  process.env.CENTRONIS_PORT = String(backendManager.port)

  // Create dashboard window (hidden initially, used for status updates during boot)
  createDashboardWindow()
  mainWindow.hide()

  // Send status updates to any visible window
  backendManager.on('status', (status) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('backend-status', status)
    }
  })

  try {
    await backendManager.start()

    // Check if initial setup is needed
    const needsSetup = await checkNeedsSetup(backendManager.port)

    if (needsSetup) {
      console.log('First run detected — showing setup wizard')
      createSetupWindow()
    } else {
      showDashboard()
    }
  } catch (err) {
    // Show dashboard with error
    if (!mainWindow) createDashboardWindow()
    mainWindow.show()
    mainWindow.webContents.send('server-error', err.message)
  }
})

app.on('window-all-closed', () => {
  // Don't quit - keep running in tray
})

app.on('before-quit', () => {
  if (backendManager) backendManager.stop()
})
