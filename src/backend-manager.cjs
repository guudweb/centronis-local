const { spawn } = require('child_process')
const path = require('path')
const fs = require('fs')
const http = require('http')
const crypto = require('crypto')
const EventEmitter = require('events')

class BackendManager extends EventEmitter {
  constructor(electronApp) {
    super()
    this.electronApp = electronApp
    this.process = null
    this.port = 3000
    this.configPath = path.join(electronApp.getPath('userData'), 'centronis-config.json')
    this.dbPath = path.join(electronApp.getPath('userData'), 'centronis.db')
  }

  getConfig() {
    if (fs.existsSync(this.configPath)) {
      return JSON.parse(fs.readFileSync(this.configPath, 'utf-8'))
    }
    const config = {
      betterAuthSecret: crypto.randomBytes(32).toString('hex'),
      port: this.port,
      institutionName: '',
      tenantSlug: 'default',
      firstRun: true,
      createdAt: new Date().toISOString()
    }
    fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2))
    return config
  }

  updateConfig(updates) {
    const config = this.getConfig()
    Object.assign(config, updates, { updatedAt: new Date().toISOString() })
    fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2))
    return config
  }

  getBackendPath() {
    // Production: bundled in resources
    const resourcePath = path.join(process.resourcesPath || '', 'backend')
    if (fs.existsSync(resourcePath)) return resourcePath
    // Development: relative path
    return path.resolve(__dirname, '../../school-api')
  }

  getFrontendPath() {
    const resourcePath = path.join(process.resourcesPath || '', 'frontend')
    if (fs.existsSync(resourcePath)) return resourcePath
    return path.resolve(__dirname, '../../school-frontend-v2/dist')
  }

  async start() {
    const config = this.getConfig()
    const backendPath = this.getBackendPath()
    const frontendPath = this.getFrontendPath()

    this.emit('status', { state: 'starting', message: 'Iniciando servidor...' })

    if (!fs.existsSync(backendPath)) {
      throw new Error(`Backend no encontrado en: ${backendPath}`)
    }

    // Run migrations on first run or if DB file is missing/empty
    const dbExists = fs.existsSync(this.dbPath) && fs.statSync(this.dbPath).size > 0
    if (config.firstRun || !dbExists) {
      this.emit('status', { state: 'migrating', message: 'Configurando base de datos...' })
      await this.runMigrations(backendPath)
      this.updateConfig({ firstRun: false })
    }

    // Create an empty .env so dotenv doesn't load the cloud school-api/.env
    const localEnvPath = path.join(this.electronApp.getPath('userData'), '.env.local')
    if (!fs.existsSync(localEnvPath)) {
      fs.writeFileSync(localEnvPath, '# Centronis on-premise - env managed by Electron\n')
    }

    const env = {
      ...process.env,
      PORT: String(this.port),
      TURSO_DATABASE_URL: `file:${this.dbPath}`,
      TURSO_AUTH_TOKEN: '',
      BETTER_AUTH_SECRET: config.betterAuthSecret,
      BETTER_AUTH_URL: `http://localhost:${this.port}`,
      NODE_ENV: 'production',
      CORS_ORIGIN: '*',
      API_PREFIX: '/api/v1',
      SERVE_FRONTEND: 'true',
      FRONTEND_PATH: frontendPath,
      DEFAULT_TENANT_SLUG: config.tenantSlug || 'default',
      REDIS_URL: '',
      SENTRY_DSN: '',
      RESEND_API_KEY: '',
      DOTENV_CONFIG_PATH: localEnvPath,
    }

    this.process = spawn('node', ['src/app.js'], {
      cwd: backendPath,
      env,
      stdio: ['pipe', 'pipe', 'pipe']
    })

    this.process.stdout.on('data', (data) => {
      const msg = data.toString().trim()
      console.log(`[Backend] ${msg}`)
      this.emit('status', { state: 'running', message: msg })
    })

    this.process.stderr.on('data', (data) => {
      const msg = data.toString().trim()
      console.error(`[Backend Error] ${msg}`)
      this.emit('status', { state: 'error', message: msg })
    })

    this.process.on('exit', (code) => {
      console.log(`Backend exited with code ${code}`)
      this.process = null
      this.emit('status', { state: 'stopped', message: `Proceso terminado (código ${code})` })
    })

    await this.waitForReady()
    this.emit('status', { state: 'ready', message: 'Servidor listo' })
  }

  async runMigrations(backendPath) {
    // Ensure the empty .env.local exists so dotenv doesn't load cloud .env
    const localEnvPath = path.join(this.electronApp.getPath('userData'), '.env.local')
    if (!fs.existsSync(localEnvPath)) {
      fs.writeFileSync(localEnvPath, '# Centronis on-premise - env managed by Electron\n')
    }

    return new Promise((resolve, reject) => {
      const drizzleKitPath = path.join(backendPath, 'node_modules', '.bin', 'drizzle-kit')
      let stdoutOutput = ''
      let stderrOutput = ''

      // Use 'push --force' instead of 'migrate' because migration files
      // don't include the initial schema (created via push in dev).
      // push reads all schema files and creates/syncs all tables.
      console.log(`[Migrations] Running: node ${drizzleKitPath} push --force`)
      console.log(`[Migrations] DB: file:${this.dbPath}`)
      console.log(`[Migrations] CWD: ${backendPath}`)

      const migrate = spawn('node', [drizzleKitPath, 'push', '--force'], {
        cwd: backendPath,
        env: {
          ...process.env,
          TURSO_DATABASE_URL: `file:${this.dbPath}`,
          TURSO_AUTH_TOKEN: '',
          DOTENV_CONFIG_PATH: localEnvPath,
        },
        stdio: ['pipe', 'pipe', 'pipe']
      })
      migrate.stdout.on('data', (data) => {
        const msg = data.toString().trim()
        stdoutOutput += msg
        console.log(`[Migrations] ${msg}`)
      })
      migrate.stderr.on('data', (data) => {
        const msg = data.toString().trim()
        stderrOutput += msg
        console.log(`[Migrations stderr] ${msg}`)
      })
      migrate.on('exit', (code) => {
        console.log(`[Migrations] Exited with code ${code}`)
        if (code === 0) {
          resolve()
        } else if (stderrOutput.includes('already exists')) {
          console.log('[Migrations] Tables already exist, skipping.')
          resolve()
        } else {
          console.error(`[Migrations] FAILED:\nstdout: ${stdoutOutput}\nstderr: ${stderrOutput}`)
          reject(new Error(`Migración falló con código ${code}: ${stderrOutput}`))
        }
      })
      migrate.on('error', (err) => {
        console.error(`[Migrations] Spawn error:`, err)
        reject(err)
      })
    })
  }

  waitForReady(maxRetries = 30, interval = 1000) {
    return new Promise((resolve, reject) => {
      let retries = 0
      const check = () => {
        http.get(`http://localhost:${this.port}/health`, (res) => {
          if (res.statusCode === 200) resolve()
          else retry()
        }).on('error', retry)

        function retry() {
          if (++retries >= maxRetries) reject(new Error('Servidor no respondió después de 30 segundos'))
          else setTimeout(check, interval)
        }
      }
      check()
    })
  }

  stop() {
    if (this.process) {
      this.process.kill('SIGTERM')
      this.process = null
      this.emit('status', { state: 'stopped', message: 'Servidor detenido' })
    }
  }

  async restart() {
    this.emit('status', { state: 'restarting', message: 'Reiniciando servidor...' })
    this.stop()
    // Small delay for port release
    await new Promise((resolve) => setTimeout(resolve, 1000))
    await this.start()
  }
}

module.exports = { BackendManager }
