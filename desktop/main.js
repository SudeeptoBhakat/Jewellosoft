/*
 * JewelloSoft Community Edition
 * Copyright (c) 2026 Sudeepta Bhakat
 * Licensed under the JewelloSoft Community License.
 */

const { app, BrowserWindow, ipcMain, dialog, shell, Menu, MenuItem, clipboard } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const { autoUpdater } = require('electron-updater');
const electronLog = require('electron-log');

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit();
}

process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true';

let mainWindow;
let splashWindow;
let djangoProcess;
let djangoPort = 8000;
let isDev = !app.isPackaged;


const userDataPath = path.join(app.getPath('userData'), 'JewelloSoft_Data');
if (!fs.existsSync(userDataPath)) {
  fs.mkdirSync(userDataPath, { recursive: true });
}

const logBasePath = path.join(userDataPath, 'logs');
if (!fs.existsSync(logBasePath)) {
  fs.mkdirSync(logBasePath, { recursive: true });
}


function getDateStamp() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayLogDir() {
  const dir = path.join(logBasePath, getDateStamp());
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

/**
 * Get the full path for a specific log file for today.
 * @param {string} name - e.g. 'electron', 'backend-stdout', 'backend-stderr', 'crash'
 * @returns {string} Full path to the log file
 */
function getLogFile(name) {
  return path.join(getTodayLogDir(), `${name}.log`);
}

/**
 * Append a timestamped message to a specific log file.
 * @param {string} logName - Name of the log category
 * @param {string} msg - Message to log
 */
function logTo(logName, msg) {
  const ts = new Date().toISOString();
  const line = `[${ts}] ${msg}\n`;
  try {
    fs.appendFileSync(getLogFile(logName), line);
  } catch (e) {
    console.error(`Failed to write to ${logName} log:`, e.message);
  }
  console.log(`[${logName}] ${msg}`);
}

/** Shorthand for the main electron process log */
function log(msg) {
  logTo('electron', msg);
}


function writeCrashDiagnostic(reason, error) {
  const diag = [];
  diag.push('═══════════════════════════════════════════════════════');
  diag.push('  JEWELLOSOFT CRASH DIAGNOSTIC REPORT');
  diag.push('═══════════════════════════════════════════════════════');
  diag.push(`  Timestamp     : ${new Date().toISOString()}`);
  diag.push(`  App Version   : ${app.getVersion()}`);
  diag.push(`  Environment   : ${isDev ? 'DEVELOPMENT' : 'PRODUCTION'}`);
  diag.push(`  Platform      : ${process.platform} ${os.release()} (${os.arch()})`);
  diag.push(`  Node Version  : ${process.version}`);
  diag.push(`  Electron      : ${process.versions.electron}`);
  diag.push(`  User Data     : ${userDataPath}`);
  diag.push(`  Resources Path: ${process.resourcesPath || 'N/A'}`);
  diag.push('───────────────────────────────────────────────────────');
  diag.push(`  Failure Reason: ${reason}`);

  if (error) {
    diag.push(`  Error Message : ${error.message || error}`);
    if (error.stack) {
      diag.push(`  Stack Trace   :`);
      error.stack.split('\n').forEach(l => diag.push(`    ${l.trim()}`));
    }
    if (error.code) diag.push(`  Error Code    : ${error.code}`);
    if (error.errno) diag.push(`  Errno         : ${error.errno}`);
    if (error.syscall) diag.push(`  Syscall       : ${error.syscall}`);
    if (error.path) diag.push(`  Path          : ${error.path}`);
  }

  // Check backend exe existence
  const backendExePath = isDev
    ? path.join(__dirname, '../backend/dist/backend/backend.exe')
    : path.join(process.resourcesPath, 'backend', 'backend.exe');
  diag.push('───────────────────────────────────────────────────────');
  diag.push(`  Backend Path  : ${backendExePath}`);
  diag.push(`  Backend Exists: ${fs.existsSync(backendExePath)}`);

  // Check resources directory contents
  try {
    const resDir = isDev ? path.join(__dirname, '..') : process.resourcesPath;
    const contents = fs.readdirSync(resDir);
    diag.push(`  Resources Dir : ${resDir}`);
    diag.push(`  Dir Contents  : ${contents.join(', ')}`);
  } catch (e) {
    diag.push(`  Resources Dir : ERROR reading — ${e.message}`);
  }

  diag.push('───────────────────────────────────────────────────────');
  diag.push(`  Django Port   : ${djangoPort}`);
  diag.push(`  Log Dir       : ${getTodayLogDir()}`);
  diag.push('═══════════════════════════════════════════════════════');

  const text = diag.join('\n');
  logTo('crash', text);
  return text;
}

/**
 * Purge logs older than 14 days to prevent disk bloat.
 */
function purgeOldLogs() {
  try {
    const entries = fs.readdirSync(logBasePath, { withFileTypes: true });
    const cutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      // Only process date-format dirs like 2026-04-02
      if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.name)) continue;
      const dirDate = new Date(entry.name + 'T00:00:00');
      if (isNaN(dirDate.getTime())) continue;
      if (dirDate.getTime() < cutoff) {
        const dirPath = path.join(logBasePath, entry.name);
        fs.rmSync(dirPath, { recursive: true, force: true });
        log(`Purged old log directory: ${entry.name}`);
      }
    }
  } catch (e) {
    log(`Log purge failed (non-critical): ${e.message}`);
  }
}

// ─────────────────────────────────────────────────────────────────
// System diagnostics logged once at startup
// ─────────────────────────────────────────────────────────────────

function logSystemInfo() {
  log('──── JewelloSoft Startup ────');
  log(`App Version   : ${app.getVersion()}`);
  log(`Environment   : ${isDev ? 'DEVELOPMENT' : 'PRODUCTION'}`);
  log(`Platform      : ${process.platform} ${os.release()} (${os.arch()})`);
  log(`Node          : ${process.version}`);
  log(`Electron      : ${process.versions.electron}`);
  log(`User Data Path: ${userDataPath}`);
  log(`Resources     : ${process.resourcesPath || 'N/A (dev)'}`);
  log(`Working Dir   : ${process.cwd()}`);
  log(`Exe Path      : ${app.getPath('exe')}`);
  log(`Log Directory : ${getTodayLogDir()}`);
  log('─────────────────────────────');
}

// ─────────────────────────────────────────────────────────────────
// Splash Screen (shown while backend starts)
// ─────────────────────────────────────────────────────────────────

function createSplash() {
  splashWindow = new BrowserWindow({
    width: 480,
    height: 380,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  const splashPath = path.join(__dirname, 'splash.html');
  if (fs.existsSync(splashPath)) {
    splashWindow.loadFile(splashPath, {
      query: { version: app.getVersion() }
    });
  } else {
    // Inline fallback if splash.html not bundled
    splashWindow.loadURL(`data:text/html;charset=utf-8,
      <html>
      <body style="margin:0;display:flex;align-items:center;justify-content:center;height:100vh;
        background:linear-gradient(165deg,#141414 0%,#080808 100%);font-family:Segoe UI,sans-serif;
        border-radius:16px;border:1px solid rgba(201,168,76,0.24);overflow:hidden;-webkit-app-region:drag;">
        <div style="text-align:center;color:#f8f6f0;">
          <div style="font-size:28px;font-weight:700;letter-spacing:1.2px;color:#D4AF37;margin-bottom:8px;">JewelloSoft</div>
          <div style="font-size:12px;color:#9ca3af;margin-bottom:20px;">Starting services...</div>
          <div style="width:36px;height:36px;border:3px solid rgba(201,168,76,0.2);border-top-color:#D4AF37;
            border-radius:50%;animation:spin 0.8s linear infinite;margin:0 auto;"></div>
        </div>
      </body>
      <style>@keyframes spin{to{transform:rotate(360deg)}}</style>
      </html>
    `);
  }

  splashWindow.center();
}

function updateSplashStatus(message, percent) {
  if (!splashWindow || splashWindow.isDestroyed()) return;
  const safeMsg = JSON.stringify(String(message || ''));
  const safePct = typeof percent === 'number' ? Math.max(0, Math.min(100, percent)) : 'null';
  splashWindow.webContents
    .executeJavaScript(`if (window.updateSplashStatus) window.updateSplashStatus(${safeMsg}, ${safePct});`)
    .catch(() => {});
}

function closeSplash() {
  if (splashWindow && !splashWindow.isDestroyed()) {
    splashWindow.close();
    splashWindow = null;
  }
}

// ─────────────────────────────────────────────────────────────────
// Networking Helpers
// ─────────────────────────────────────────────────────────────────

function findOpenPort(startPort) {
  return new Promise((resolve, reject) => {
    const server = require('net').createServer();
    server.listen(startPort, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        resolve(findOpenPort(startPort + 1));
      } else {
        reject(err);
      }
    });
  });
}

function waitForBackend(port, retries = 30) {
  return new Promise((resolve, reject) => {
    let attempt = 0;
    const check = () => {
      attempt++;
      const progress = Math.min(78, 35 + attempt * 4);
      updateSplashStatus('Connecting to local services…', progress);
      log(`Health check attempt ${attempt}/${retries + attempt - 1} → http://127.0.0.1:${port}/api/health/`);
      http.get(`http://127.0.0.1:${port}/api/health/`, (res) => {
        if (res.statusCode === 200) {
          log(`Backend health check PASSED (status 200)`);
          updateSplashStatus('Services ready. Loading workspace…', 85);
          resolve();
        } else {
          log(`Backend health check returned status ${res.statusCode}`);
          retry();
        }
      }).on('error', (err) => {
        log(`Health check error: ${err.message}`);
        retry();
      });
    };

    const retry = () => {
      if (retries <= 0) {
        const msg = `Backend did not respond after ${attempt} health check attempts (30s timeout)`;
        log(msg);
        reject(new Error(msg));
        return;
      }
      retries--;
      setTimeout(check, 1000);
    };

    check();
  });
}

// Natural Context Menu (Production & Development)

function setupContextMenu(contents) {
  if (!contents || contents._hasJewelloContextMenu) return;
  contents._hasJewelloContextMenu = true;

  contents.on('context-menu', (event, params) => {
    if (!contents || contents.isDestroyed()) return;

    const win = BrowserWindow.fromWebContents(contents);
    if (!win || !win.isVisible() || win === splashWindow) return;

    const menuTemplate = [];

    if (params.misspelledWord && params.dictionarySuggestions && params.dictionarySuggestions.length > 0) {
      for (const suggestion of params.dictionarySuggestions) {
        menuTemplate.push({
          label: suggestion,
          click: () => contents.replaceMisspelling(suggestion)
        });
      }
      menuTemplate.push({ type: 'separator' });
    }

    if (params.linkURL && params.linkURL.trim().length > 0) {
      menuTemplate.push({
        label: 'Open Link in Browser',
        click: () => {
          shell.openExternal(params.linkURL);
        }
      });
      menuTemplate.push({
        label: 'Copy Link Address',
        click: () => {
          clipboard.writeText(params.linkURL);
        }
      });
      menuTemplate.push({ type: 'separator' });
    }

    if (params.mediaType === 'image') {
      menuTemplate.push({
        label: 'Copy Image',
        click: () => {
          contents.copyImageAt(params.x, params.y);
        }
      });
      menuTemplate.push({ type: 'separator' });
    }

    const hasSelection = Boolean(params.selectionText && params.selectionText.trim().length > 0);

    if (params.isEditable) {
      menuTemplate.push(
        { role: 'undo', label: 'Undo', accelerator: 'CmdOrCtrl+Z', enabled: params.editFlags ? params.editFlags.canUndo : true },
        { role: 'redo', label: 'Redo', accelerator: 'CmdOrCtrl+Y', enabled: params.editFlags ? params.editFlags.canRedo : true },
        { type: 'separator' },
        { role: 'cut', label: 'Cut', accelerator: 'CmdOrCtrl+X', enabled: params.editFlags ? params.editFlags.canCut : true },
        { role: 'copy', label: 'Copy', accelerator: 'CmdOrCtrl+C', enabled: params.editFlags ? (params.editFlags.canCopy || hasSelection) : true },
        { role: 'paste', label: 'Paste', accelerator: 'CmdOrCtrl+V', enabled: params.editFlags ? params.editFlags.canPaste : true },
        { type: 'separator' },
        { role: 'selectAll', label: 'Select All', accelerator: 'CmdOrCtrl+A', enabled: params.editFlags ? params.editFlags.canSelectAll : true }
      );
    } else if (hasSelection) {
      menuTemplate.push(
        { role: 'copy', label: 'Copy', accelerator: 'CmdOrCtrl+C' },
        { role: 'selectAll', label: 'Select All', accelerator: 'CmdOrCtrl+A' }
      );
    } else {
      menuTemplate.push(
        { role: 'selectAll', label: 'Select All', accelerator: 'CmdOrCtrl+A' }
      );
    }

    menuTemplate.push({ type: 'separator' });
    menuTemplate.push({
      label: 'Refresh',
      accelerator: 'CmdOrCtrl+R',
      click: () => {
        contents.reload();
      }
    });

    if (isDev) {
      menuTemplate.push({ type: 'separator' });
      menuTemplate.push({
        label: 'Inspect Element',
        click: () => {
          contents.inspectElement(params.x, params.y);
        }
      });
    }

    const cleanedTemplate = [];
    for (let i = 0; i < menuTemplate.length; i++) {
      const item = menuTemplate[i];
      if (item.type === 'separator') {
        if (cleanedTemplate.length === 0) continue;
        if (cleanedTemplate[cleanedTemplate.length - 1].type === 'separator') continue;
      }
      cleanedTemplate.push(item);
    }
    while (cleanedTemplate.length > 0 && cleanedTemplate[cleanedTemplate.length - 1].type === 'separator') {
      cleanedTemplate.pop();
    }

    if (cleanedTemplate.length > 0) {
      const menu = Menu.buildFromTemplate(cleanedTemplate);
      menu.popup({
        window: win,
        x: params.x,
        y: params.y
      });
    }
  });
}

// Window Creation
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1024,
    minHeight: 768,
    show: false,
    icon: isDev
      ? path.join(__dirname, '../frontend/src/assets/icons/b503ee48-1ece-4256-8ef5-72c1d9f0a8de.png')
      : path.join(__dirname, 'build/icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  mainWindow.removeMenu();
  setupContextMenu(mainWindow.webContents);

  const indexPath = isDev
    ? path.join(__dirname, '../frontend/dist/index.html')
    : path.join(process.resourcesPath, 'frontend/index.html');

  log(`Loading frontend from: ${indexPath}`);
  log(`Frontend exists: ${fs.existsSync(indexPath)}`);

  mainWindow.loadFile(indexPath);

  mainWindow.once('ready-to-show', () => {
    updateSplashStatus('Ready', 100);
    closeSplash();
    mainWindow.maximize();
    mainWindow.show();
    if (isDev) {
      mainWindow.webContents.openDevTools();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Backend (Django) Lifecycle
let backendRetries = 0;
const MAX_BACKEND_RETRIES = 2;

function startDjango() {
  log(`Starting backend. Environment: ${isDev ? 'DEV' : 'PROD'}`);
  return findOpenPort(8000).then(port => {
    djangoPort = port;
    log(`Selected Django Port: ${djangoPort}`);

    let spawnCmd;
    let spawnArgs;
    let spawnCwd;

    const devVenvPython = path.join(__dirname, '../backend/.venv/Scripts/python.exe');
    const devRunScript = path.join(__dirname, '../backend/run_waitress.py');
    const exeBackendPath = isDev
      ? path.join(__dirname, '../backend/dist/backend/backend.exe')
      : path.join(process.resourcesPath, 'backend', 'backend.exe');

    if (isDev && fs.existsSync(devVenvPython) && fs.existsSync(devRunScript)) {
      spawnCmd = devVenvPython;
      spawnArgs = [devRunScript, djangoPort.toString()];
      spawnCwd = path.join(__dirname, '../backend');
      log(`Using DEV Python interpreter: "${spawnCmd}" "${devRunScript}" ${djangoPort}`);
    } else {
      // FAIL-SAFE: Startup validation for binary
      if (!fs.existsSync(exeBackendPath)) {
        const msg = `Backend executable NOT FOUND at: ${exeBackendPath}`;
        log(msg);
        writeCrashDiagnostic('Backend executable missing', new Error(msg));
        dialog.showErrorBox(
          "Startup Error",
          `Backend service missing at:\n${exeBackendPath}\n\nPlease reinstall the application.\n\nCheck logs at:\n${getTodayLogDir()}`
        );
        app.quit();
        return Promise.reject(new Error(msg));
      }

      spawnCmd = exeBackendPath;
      spawnArgs = [djangoPort.toString()];
      spawnCwd = path.dirname(exeBackendPath);
      log(`Using backend executable: "${spawnCmd}" ${djangoPort}`);
    }

    // Environment variables for Django
    const env = {
      ...process.env,
      'JEWELLOSOFT_DESKTOP': '1',
      'JEWELLOSOFT_DATA_PATH': userDataPath,
      'PYTHONIOENCODING': 'utf-8'
    };

    log(`Starting backend process: "${spawnCmd}" ${spawnArgs.join(' ')}`);
    log(`Backend CWD: ${spawnCwd}`);
    log(`JEWELLOSOFT_DATA_PATH: ${userDataPath}`);

    // Create separate write streams for backend stdout and stderr
    const stdoutStream = fs.createWriteStream(getLogFile('backend-stdout'), { flags: 'a' });
    const stderrStream = fs.createWriteStream(getLogFile('backend-stderr'), { flags: 'a' });

    const header = `\n${'='.repeat(60)}\n  Backend started at ${new Date().toISOString()}\n  Port: ${djangoPort}\n${'='.repeat(60)}\n`;
    stdoutStream.write(header);
    stderrStream.write(header);

    djangoProcess = spawn(spawnCmd, spawnArgs, {
      cwd: spawnCwd,
      windowsHide: true,
      env: env
    });

    log(`Backend process spawned with PID: ${djangoProcess.pid}`);

    // Pipe to both log files and capture in electron log
    djangoProcess.stdout.on('data', (data) => {
      const text = data.toString().trim();
      if (text) {
        logTo('electron', `[backend:stdout] ${text}`);
        stdoutStream.write(`[${new Date().toISOString()}] ${text}\n`);
      }
    });

    djangoProcess.stderr.on('data', (data) => {
      const text = data.toString().trim();
      if (text) {
        logTo('electron', `[backend:stderr] ${text}`);
        stderrStream.write(`[${new Date().toISOString()}] ${text}\n`);
      }
    });

    djangoProcess.on('error', (err) => {
      const msg = `Backend spawn error: ${err.message} (code: ${err.code || 'N/A'})`;
      log(msg);
      writeCrashDiagnostic('Backend spawn failed', err);
    });

    djangoProcess.on('close', (code, signal) => {
      log(`Backend process exited — code: ${code}, signal: ${signal}`);
      stdoutStream.end();
      stderrStream.end();

      if (code !== 0 && code !== null) {
        writeCrashDiagnostic(
          `Backend crashed with exit code ${code}`,
          new Error(`Process terminated unexpectedly. Exit code: ${code}, Signal: ${signal}`)
        );

        // Auto-retry logic
        if (backendRetries < MAX_BACKEND_RETRIES) {
          backendRetries++;
          log(`Auto-retrying backend start (attempt ${backendRetries}/${MAX_BACKEND_RETRIES})...`);
          startDjango()
            .then(() => {
              log(`Backend recovered on retry ${backendRetries}`);
            })
            .catch((retryErr) => {
              log(`Backend retry ${backendRetries} failed: ${retryErr.message}`);
              showCrashWindow(`Backend failed after ${backendRetries} retries`);
            });
          return;
        }

        showCrashWindow(`Backend crashed with exit code ${code}`);
      }
    });

    return waitForBackend(djangoPort);
  });
}

/**
 * Show crash.html with diagnostic info embedded.
 */
function showCrashWindow(reason) {
  const todayDir = getTodayLogDir();
  const crashLogPath = getLogFile('crash');
  const electronLogPath = getLogFile('electron');
  const stderrLogPath = getLogFile('backend-stderr');

  // Read the last few lines of logs for display
  let recentErrors = '';
  try {
    if (fs.existsSync(stderrLogPath)) {
      const content = fs.readFileSync(stderrLogPath, 'utf-8');
      const lines = content.split('\n').filter(l => l.trim());
      recentErrors = lines.slice(-30).join('\n');
    }
  } catch (e) { /* ignore */ }

  let recentElectronLog = '';
  try {
    if (fs.existsSync(electronLogPath)) {
      const content = fs.readFileSync(electronLogPath, 'utf-8');
      const lines = content.split('\n').filter(l => l.trim());
      recentElectronLog = lines.slice(-30).join('\n');
    }
  } catch (e) { /* ignore */ }

  // If mainWindow exists, navigate it. Otherwise create a new one.
  const targetWindow = mainWindow || new BrowserWindow({
    width: 800,
    height: 650,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    }
  });

  if (!mainWindow) mainWindow = targetWindow;

  targetWindow.loadFile(path.join(__dirname, 'crash.html'));
  targetWindow.show();
  targetWindow.center();

  // Send diagnostic data to crash page once it loads
  targetWindow.webContents.on('did-finish-load', () => {
    targetWindow.webContents.executeJavaScript(`
      try {
        document.getElementById('crash-reason').textContent = ${JSON.stringify(reason)};
        document.getElementById('log-dir').textContent = ${JSON.stringify(todayDir)};
        document.getElementById('stderr-log').textContent = ${JSON.stringify(recentErrors || 'No stderr output captured')};
        document.getElementById('electron-log').textContent = ${JSON.stringify(recentElectronLog || 'No electron log captured')};
        document.getElementById('diagnostics').style.display = 'block';
      } catch(e) { console.error('Crash page injection error', e); }
    `);
  });
}

// App Lifecycle
app.on('web-contents-created', (event, contents) => {
  setupContextMenu(contents);
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.on('ready', async () => {
  logSystemInfo();
  purgeOldLogs();

  createSplash();
  updateSplashStatus('Starting local database & server…', 25);

  try {
    await startDjango();
    updateSplashStatus('Preparing application window…', 92);
    createWindow();

    // Configure About Panel details
    app.setAboutPanelOptions({
      applicationName: 'JewelloSoft',
      applicationVersion: `v${app.getVersion()}`,
      copyright: 'Copyright © 2026 Sudeepta Bhakat\n\nCommunity Edition\nCommercial rights reserved.',
      version: app.getVersion(),
      credits: 'For commercial licensing: sudeeptabhakat84645@gmail.com',
      website: 'https://github.com/SudeeptoBhakat/Jewellosoft',
      iconPath: isDev
        ? path.join(__dirname, '../frontend/src/assets/icons/b503ee48-1ece-4256-8ef5-72c1d9f0a8de.png')
        : path.join(__dirname, 'build/icon.ico')
    });

    // ─── Electron-level CSP override (production-safe) ───────────
    const { session } = require('electron');
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      const csp = [
        "default-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://fonts.gstatic.com https://cdnjs.cloudflare.com",
        "script-src 'self' 'unsafe-inline'",
        "connect-src 'self' http://127.0.0.1:* http://localhost:* ws://127.0.0.1:* ws://localhost:* https://*.supabase.co",
        "img-src 'self' data: https: http://127.0.0.1:* http://localhost:*",
        "font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com"
      ].join('; ');

      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [csp]
        }
      });
    });

    // ─── Auto-Updater: check once after a short delay ────────────
    // Delay ensures the window is fully loaded before we send IPC events.
    if (!isDev) {
      setTimeout(() => {
        log('[AutoUpdater] Checking for updates...');
        autoUpdater.checkForUpdates().catch((err) => {
          log(`[AutoUpdater] Check failed: ${err.message}`);
        });
      }, 5000);
    }

    log('Application started successfully');
  } catch (err) {
    log(`Fatal Error starting app: ${err.message}`);
    if (err.stack) log(`Stack: ${err.stack}`);
    writeCrashDiagnostic('Fatal startup error', err);
    closeSplash();
    showCrashWindow(err.message);
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  log('Application shutting down...');
  if (djangoProcess) {
    log(`Killing backend process tree (PID: ${djangoProcess.pid})`);
    killProcessTree(djangoProcess.pid);
  }
  log('Shutdown complete');
});

// Catch uncaught exceptions and unhandled rejections
process.on('uncaughtException', (err) => {
  logTo('crash', `UNCAUGHT EXCEPTION: ${err.message}\n${err.stack}`);
  writeCrashDiagnostic('Uncaught Exception', err);
});

process.on('unhandledRejection', (reason) => {
  const errMsg = reason instanceof Error ? `${reason.message}\n${reason.stack}` : String(reason);
  logTo('crash', `UNHANDLED REJECTION: ${errMsg}`);
  writeCrashDiagnostic('Unhandled Promise Rejection', reason instanceof Error ? reason : new Error(String(reason)));
});

// Windows specific tree killer for child processes
function killProcessTree(pid) {
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', pid, '/f', '/t']);
  } else {
    process.kill(-pid, 'SIGKILL');
  }
}

// ─────────────────────────────────────────────────────────────────
// Auto Updater — Production-Grade Permission-Based Flow
// ─────────────────────────────────────────────────────────────────
//
// Flow:
//   1. App boots → checks for updates (once, after 5s delay)
//   2. update-available → sends info to renderer (NO auto-download)
//   3. Renderer shows "Update Available v{X}" card → user clicks "Download"
//   4. User approves → renderer sends 'start-download' IPC
//   5. Main process calls autoUpdater.downloadUpdate()
//   6. download-progress events stream to renderer (live %)
//   7. update-downloaded → renderer shows "Restart & Install" button
//   8. User clicks → main calls autoUpdater.quitAndInstall()
//
// Error handling:
//   - Network failures → renderer shows retry-able error state
//   - update-not-available → renderer stays idle (nothing shown)
//   - All events logged to electron-updater.log
// ─────────────────────────────────────────────────────────────────

electronLog.transports.file.resolvePathFn = () => path.join(getTodayLogDir(), 'electron-updater.log');
autoUpdater.logger = electronLog;
autoUpdater.logger.transports.file.level = 'info';

// ▶ CRITICAL: Do NOT auto-download. Wait for user permission.
autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = false;

autoUpdater.on('checking-for-update', () => {
  log('[AutoUpdater] Checking for update...');
});

autoUpdater.on('update-available', (info) => {
  log(`[AutoUpdater] Update available: v${info.version} (released: ${info.releaseDate})`);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-available', {
      version: info.version,
      releaseDate: info.releaseDate,
      releaseNotes: info.releaseNotes || '',
      currentVersion: app.getVersion(),
    });
  }
});

autoUpdater.on('update-not-available', (info) => {
  log(`[AutoUpdater] No update available. Current: v${app.getVersion()}, Latest: v${info.version}`);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-not-available');
  }
});

autoUpdater.on('download-progress', (progressObj) => {
  const msg = `Download speed: ${(progressObj.bytesPerSecond / 1024).toFixed(1)} KB/s — ` +
              `${progressObj.percent.toFixed(1)}% ` +
              `(${(progressObj.transferred / 1024 / 1024).toFixed(2)} / ${(progressObj.total / 1024 / 1024).toFixed(2)} MB)`;
  log(`[AutoUpdater] ${msg}`);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('download-progress', {
      percent: progressObj.percent,
      bytesPerSecond: progressObj.bytesPerSecond,
      transferred: progressObj.transferred,
      total: progressObj.total,
    });
  }
});

autoUpdater.on('update-downloaded', (info) => {
  log(`[AutoUpdater] Update downloaded: v${info.version}. Ready to install.`);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-downloaded', {
      version: info.version,
    });
  }
});

autoUpdater.on('error', (err) => {
  const message = err ? (err.stack || err.message || err).toString() : 'Unknown updater error';
  log(`[AutoUpdater] ERROR: ${message}`);
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('update-error', {
      message: err.message || 'Update check failed. Please try again later.',
    });
  }
});

// ─── IPC: User-triggered update actions ─────────────────────────

ipcMain.on('start-download', () => {
  log('[AutoUpdater] User approved download. Starting...');
  autoUpdater.downloadUpdate().catch((err) => {
    log(`[AutoUpdater] Download failed: ${err.message}`);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update-error', {
        message: err.message || 'Download failed. Check your internet connection.',
      });
    }
  });
});

ipcMain.on('install-update', () => {
  log('[AutoUpdater] User requested install. Quitting and installing...');
  // Give a brief moment for the renderer to show its "Restarting..." state
  setTimeout(() => {
    autoUpdater.quitAndInstall(false, true);
  }, 500);
});

ipcMain.on('check-for-updates', () => {
  log('[AutoUpdater] Manual update check requested by user.');
  autoUpdater.checkForUpdates().catch((err) => {
    log(`[AutoUpdater] Manual check failed: ${err.message}`);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('update-error', {
        message: err.message || 'Update check failed.',
      });
    }
  });
});

// ─────────────────────────────────────────────────────────────────
// IPC API Handlers
// ─────────────────────────────────────────────────────────────────

ipcMain.handle('get-api-url', () => {
  return `http://127.0.0.1:${djangoPort}/api`;
});

ipcMain.handle('get-app-version', () => {
  return app.getVersion();
});

ipcMain.handle('get-log-path', () => {
  return getTodayLogDir();
});

ipcMain.handle('open-log-folder', () => {
  const dir = getTodayLogDir();
  shell.openPath(dir);
  return dir;
});

// PDF Generation using native electron webContents
ipcMain.handle('print-to-pdf', async (event, filename, options = {}) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  try {
    const pageSize = (options && options.pageSize) ? options.pageSize : 'A4';
    const pdfData = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: pageSize,
      margins: { top: 0, bottom: 0, left: 0, right: 0 }
    });

    // Repaint immediately so the window doesn't stay on a black frame
    // while the save dialog is open. (See note in finally block.)
    if (win && !win.isDestroyed()) {
      win.webContents.invalidate();
    }

    const defaultPath = path.join(app.getPath('documents'), filename || 'Invoice.pdf');
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: 'Save PDF',
      defaultPath: defaultPath,
      filters: [{ name: 'PDF Documents', extensions: ['pdf'] }]
    });

    if (!canceled && filePath) {
      fs.writeFileSync(filePath, pdfData);
      shell.openPath(filePath);
      return { success: true, path: filePath };
    }
    return { success: false, reason: 'canceled' };
  } catch (error) {
    log(`PDF Print Error: ${error.message}`);
    return { success: false, error: error.message };
  } finally {

    if (win && !win.isDestroyed()) {
      win.webContents.invalidate();
    }
  }
});

// Document / Bill Direct Printing
ipcMain.handle('print-document', async (event, options = {}) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (!win || win.isDestroyed()) return { success: false, error: 'Window not found' };

  try {
    const printOptions = {
      silent: options.silent !== false,
      printBackground: true,
      deviceName: options.deviceName || '',
      copies: Math.max(1, parseInt(options.copies) || 1),
      pageSize: options.pageSize || 'A4',
    };

    if (options.margins) {
      printOptions.margins = options.margins;
    }

    if (options.html) {
      let docWindow = new BrowserWindow({
        show: false,
        frame: false,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
        },
      });

      const tempPath = path.join(userDataPath, 'document_print_temp.html');
      fs.writeFileSync(tempPath, options.html, 'utf-8');
      await docWindow.loadFile(tempPath);

      await new Promise(r => setTimeout(r, 400));

      const result = await new Promise((resolve) => {
        docWindow.webContents.print(printOptions, (success, failureReason) => {
          resolve({ success, failureReason });
        });
      });

      setTimeout(() => {
        try {
          if (!docWindow.isDestroyed()) docWindow.destroy();
        } catch (_) {}
      }, 2000);

      if (!result.success) {
        const reason = result.failureReason || 'unknown';
        log(`Document print failed: ${reason}`);
        return { success: false, error: `Print failed: ${reason}` };
      }

      log(`Document spooled successfully to ${options.deviceName || 'default'}`);
      return { success: true };
    }

    const result = await new Promise((resolve) => {
      win.webContents.print(printOptions, (success, failureReason) => {
        resolve({ success, failureReason });
      });
    });

    if (!result.success) {
      const reason = result.failureReason || 'unknown';
      log(`Document print failed: ${reason}`);
      return { success: false, error: `Print failed: ${reason}` };
    }

    log(`Document spooled successfully to ${options.deviceName || 'default'}`);
    return { success: true };
  } catch (error) {
    log(`Document Print Error: ${error.message}`);
    return { success: false, error: error.message };
  }
});

// ─────────────────────────────────────────────────────────────────
// Barcode Label Printing
// ─────────────────────────────────────────────────────────────────

ipcMain.handle('list-printers', async (event) => {
  try {
    const win = BrowserWindow.fromWebContents(event.sender);
    const printers = await win.webContents.getPrintersAsync();
    return printers.map(p => ({
      name: p.name,
      displayName: p.displayName || p.name,
      isDefault: !!p.isDefault,
      status: p.status,
    }));
  } catch (error) {
    log(`List Printers Error: ${error.message}`);
    return [];
  }
});


ipcMain.handle('print-barcode-label', async (event, { html, printerName, widthMicrons, heightMicrons, copies }) => {
  let labelWindow = null;

  try {
    log(`Barcode print request: ${printerName || 'default'} (${widthMicrons}x${heightMicrons} µm)`);

    labelWindow = new BrowserWindow({
      show: false,
      width: Math.round(((widthMicrons || 70000) / 1000 + 3) * 3.7795),
      height: Math.round((heightMicrons || 11000) / 1000 * 3.7795),
      frame: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
      },
    });

    const tempHtmlPath = path.join(userDataPath, 'barcode_label_print_temp.html');
    fs.writeFileSync(tempHtmlPath, html, 'utf-8');
    await labelWindow.loadFile(tempHtmlPath);

    await new Promise(r => setTimeout(r, 350));

    try {
      await labelWindow.webContents.capturePage();
    } catch (_) {}

    const printOptions = {
      silent: true,
      printBackground: true,
      deviceName: printerName || '',
      copies: Math.max(1, parseInt(copies) || 1),
      margins: { marginType: 'none' },
      scaleFactor: 100,
      color: false,
    };

    if (widthMicrons && heightMicrons) {
      printOptions.pageSize = { width: widthMicrons, height: heightMicrons };
    }

    const result = await new Promise((resolve) => {
      labelWindow.webContents.print(printOptions, (success, failureReason) => {
        resolve({ success, failureReason });
      });
    });

    if (!result.success) {
      const reason = result.failureReason || 'unknown';
      log(`Barcode print failed: ${reason}`);
      return { success: false, error: `Print failed: ${reason}. Check printer connection and paper.` };
    }

    log(`Barcode label spooled successfully to ${printerName || 'default'}`);
    return { success: true };

  } catch (error) {
    log(`Barcode Label Print Error: ${error.message}`);
    return { success: false, error: error.message };

  } finally {
    if (labelWindow) {
      const winRef = labelWindow;
      setTimeout(() => {
        try {
          if (!winRef.isDestroyed()) winRef.destroy();
        } catch (_) {}
      }, 2000);
    }
  }
});


// Backup System Setup (Offline-Friendly Feature)
ipcMain.handle('backup-db', async (event) => {
  try {
    const sourcePath = path.join(userDataPath, 'db.sqlite3');
    const defaultPath = path.join(app.getPath('downloads'), `JewelloSoft_Backup_${Date.now()}.sqlite3`);

    const win = BrowserWindow.fromWebContents(event.sender);
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: 'Export Database Backup',
      defaultPath: defaultPath,
      filters: [{ name: 'SQLite Database', extensions: ['sqlite3'] }]
    });

    if (!canceled && filePath) {
      fs.copyFileSync(sourcePath, filePath);
      return { success: true, path: filePath };
    }
    return { success: false, reason: 'canceled' };
  } catch (error) {
    log(`Backup Error: ${error.message}`);
    return { success: false, error: error.message };
  }
});

// IPC Handler to show native About Dialog
ipcMain.on('show-about-dialog', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  const version = app.getVersion();
  dialog.showMessageBox(win, {
    type: 'info',
    title: 'About JewelloSoft',
    message: `JewelloSoft v${version}`,
    detail: 'Copyright © 2026 Sudeepta Bhakat\n\nCommunity Edition\nCommercial rights reserved.',
    buttons: ['OK'],
    icon: isDev
      ? path.join(__dirname, '../frontend/src/assets/icons/b503ee48-1ece-4256-8ef5-72c1d9f0a8de.png')
      : path.join(__dirname, 'build/icon.ico')
  });
});
