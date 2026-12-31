/**
 * Raj Passport Studio - Electron Main Process
 * Target: Windows 7 SP1 32-bit (IA-32 / x86), 2 GB RAM, Offline-first
 * Compatible with Electron 22.3.27 (Node 16.17.1 / Chromium 108)
 */

'use strict';

const {
  app,
  BrowserWindow,
  Menu,
  dialog,
  ipcMain,
  session,
  shell,
} = require('electron');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

// Low-RAM optimizations specifically tuned for 2 GB RAM Windows 7 32-bit systems
app.commandLine.appendSwitch('js-flags', '--max-old-space-size=512');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling,MediaRouter,CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('disable-gpu-sandbox');

const ALLOWED_SAVE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.bmp',
  '.pdf',
  '.json',
  '.vbs',
  '.jsx',
  '.txt',
]);

const ALLOWED_IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.bmp',
  '.tif',
  '.tiff',
  '.webp',
]);

const PS7_CANDIDATE_PATHS = [
  'C:\\Program Files\\Adobe\\Photoshop 7.0\\Photoshop.exe',
  'C:\\Program Files (x86)\\Adobe\\Photoshop 7.0\\Photoshop.exe',
  'C:\\Program Files\\Adobe\\Adobe Photoshop 7.0\\Photoshop.exe',
  'C:\\Program Files (x86)\\Adobe\\Adobe Photoshop 7.0\\Photoshop.exe',
];

const CURRENT_SCHEMA_VERSION = 1;
let mainWindow = null;
let cachedDataDir = null;
let cachedIsPortable = false;

function isWritableDir(dirPath) {
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
    const probe = path.join(dirPath, '.write-test');
    fs.writeFileSync(probe, 'ok');
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

function getDataDir() {
  if (cachedDataDir) return cachedDataDir;
  // In portable EXE builds, store data beside the executable when writable (USB-friendly)
  const portableDir = process.env.PORTABLE_EXECUTABLE_DIR;
  if (portableDir) {
    const candidate = path.join(portableDir, 'Raj-Passport-Studio-Data');
    if (isWritableDir(candidate)) {
      cachedDataDir = candidate;
      cachedIsPortable = true;
      return cachedDataDir;
    }
  }
  const userDataDir = path.join(app.getPath('userData'), 'data');
  if (!fs.existsSync(userDataDir)) {
    fs.mkdirSync(userDataDir, { recursive: true });
  }
  cachedDataDir = userDataDir;
  cachedIsPortable = Boolean(portableDir);
  return cachedDataDir;
}

function getProjectsDbPath() {
  return path.join(getDataDir(), 'projects.json');
}

function getProjectsBackupPath() {
  return path.join(getDataDir(), 'projects.backup.json');
}

function getSettingsPath() {
  return path.join(getDataDir(), 'settings.json');
}

function getWindowStatePath() {
  return path.join(getDataDir(), 'window-state.json');
}

function getHandoffDir() {
  const dir = path.join(getDataDir(), 'ps7-handoff');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function readSettings() {
  const defaults = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    ps7Path: '',
    recentFiles: [],
  };
  try {
    const raw = fs.readFileSync(getSettingsPath(), 'utf8');
    const parsed = JSON.parse(raw);
    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      ps7Path: typeof parsed.ps7Path === 'string' ? parsed.ps7Path : '',
      recentFiles: Array.isArray(parsed.recentFiles)
        ? parsed.recentFiles.filter((x) => typeof x === 'string').slice(0, 20)
        : [],
    };
  } catch {
    return defaults;
  }
}

function writeSettings(patch) {
  const current = readSettings();
  const next = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    ps7Path: typeof patch.ps7Path === 'string' ? patch.ps7Path : current.ps7Path,
    recentFiles: Array.isArray(patch.recentFiles)
      ? patch.recentFiles.filter((x) => typeof x === 'string').slice(0, 20)
      : current.recentFiles,
  };
  atomicWriteFile(getSettingsPath(), JSON.stringify(next, null, 2));
  return next;
}

function validateExeFile(filePath) {
  try {
    if (!filePath || typeof filePath !== 'string') return false;
    const resolved = path.resolve(filePath);
    if (path.extname(resolved).toLowerCase() !== '.exe') return false;
    const stat = fs.statSync(resolved);
    return stat.isFile();
  } catch {
    return false;
  }
}

function atomicWriteFile(filePath, bufferOrString) {
  const tmpPath = filePath + '.tmp';
  fs.writeFileSync(tmpPath, bufferOrString);
  fs.renameSync(tmpPath, filePath);
}

function readWindowState() {
  const fallback = { width: 1200, height: 740, alwaysOnTop: false, maximized: false };
  try {
    const raw = fs.readFileSync(getWindowStatePath(), 'utf8');
    const parsed = JSON.parse(raw);
    return {
      width: typeof parsed.width === 'number' && parsed.width >= 600 ? parsed.width : fallback.width,
      height: typeof parsed.height === 'number' && parsed.height >= 450 ? parsed.height : fallback.height,
      x: typeof parsed.x === 'number' ? parsed.x : undefined,
      y: typeof parsed.y === 'number' ? parsed.y : undefined,
      alwaysOnTop: Boolean(parsed.alwaysOnTop),
      maximized: Boolean(parsed.maximized),
    };
  } catch {
    return fallback;
  }
}

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const maximized = win.isMaximized();
    const bounds = maximized ? win.getNormalBounds() : win.getBounds();
    const state = {
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      maximized,
      alwaysOnTop: win.isAlwaysOnTop(),
    };
    atomicWriteFile(getWindowStatePath(), JSON.stringify(state, null, 2));
  } catch {
    // non-fatal
  }
}

function detectPhotoshop7Exe() {
  const settings = readSettings();
  if (settings.ps7Path && validateExeFile(settings.ps7Path)) {
    return path.resolve(settings.ps7Path);
  }
  for (let i = 0; i < PS7_CANDIDATE_PATHS.length; i++) {
    const candidate = PS7_CANDIDATE_PATHS[i];
    if (validateExeFile(candidate)) {
      return candidate;
    }
  }
  return null;
}

function sanitizeFileName(name, fallbackName) {
  const cleaned = String(name || fallbackName || 'output.png')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .trim();
  return cleaned || fallbackName || 'output.png';
}

function getExtLower(filePath) {
  return path.extname(String(filePath || '')).toLowerCase();
}

function decodeBase64Payload(base64OrDataUrl) {
  const str = String(base64OrDataUrl || '');
  const commaIdx = str.indexOf(',');
  const raw = str.startsWith('data:') && commaIdx !== -1 ? str.slice(commaIdx + 1) : str;
  return Buffer.from(raw, 'base64');
}

function mimeFromExt(ext) {
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.bmp':
      return 'image/bmp';
    case '.webp':
      return 'image/webp';
    case '.tif':
    case '.tiff':
      return 'image/tiff';
    default:
      return 'application/octet-stream';
  }
}

function buildMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Backup Customer Database...',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('menu:action', 'backup-db');
            }
          },
        },
        {
          label: 'Restore Customer Database...',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('menu:action', 'restore-db');
            }
          },
        },
        {
          label: 'Open Local Data Folder',
          click: () => {
            shell.openPath(getDataDir());
          },
        },
        { type: 'separator' },
        { role: 'quit', label: 'Exit' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Always on Top (for Photoshop 7.0)',
          type: 'checkbox',
          checked: mainWindow ? mainWindow.isAlwaysOnTop() : false,
          click: (menuItem) => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.setAlwaysOnTop(menuItem.checked);
              saveWindowState(mainWindow);
            }
          },
        },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Check Photoshop 7.0',
          click: () => {
            const ps = detectPhotoshop7Exe();
            dialog.showMessageBox(mainWindow, {
              type: ps ? 'info' : 'warning',
              title: 'Photoshop 7.0 Integration',
              message: ps
                ? 'Photoshop 7.0 detected.'
                : 'Photoshop 7.0 was not found in default install folders.',
              detail: ps
                ? `Path: ${ps}\n\nYou can export JPG, PNG, or BMP files and open them straight into Photoshop 7.0.`
                : 'Raj Passport Studio still works completely standalone offline. You can export JPG, PNG, or BMP files and open them manually inside Photoshop 7.0.',
            });
          },
        },
        {
          label: 'About Raj Passport Studio',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'About Raj Passport Studio',
              message: 'Raj Passport Studio v' + app.getVersion(),
              detail:
                'Offline-first photo studio toolkit optimized for Windows 7 32-bit (IA-32) and 2 GB RAM.\n\nLocal data directory:\n' +
                getDataDir(),
            });
          },
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createMainWindow() {
  const winState = readWindowState();
  const iconPath = path.join(__dirname, '..', 'build', 'icon.ico');
  const iconFallback = path.join(__dirname, '..', 'build', 'icon.png');
  const chosenIcon = fs.existsSync(iconPath)
    ? iconPath
    : fs.existsSync(iconFallback)
    ? iconFallback
    : undefined;

  mainWindow = new BrowserWindow({
    title: 'Raj Passport Studio',
    width: winState.width,
    height: winState.height,
    x: winState.x,
    y: winState.y,
    minWidth: 780,
    minHeight: 540,
    backgroundColor: '#141416',
    icon: chosenIcon,
    alwaysOnTop: winState.alwaysOnTop,
    autoHideMenuBar: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  if (winState.maximized) {
    mainWindow.maximize();
  }

  // Block external navigation to keep the app strictly offline & sandboxed
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!targetUrl.startsWith('file://')) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(() => {
    return { action: 'deny' };
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  mainWindow.on('close', () => {
    saveWindowState(mainWindow);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const indexHtml = path.join(__dirname, '..', 'dist', 'index.html');
  mainWindow.loadFile(indexHtml);

  buildMenu();
}

function isValidProjectRecord(rec) {
  return Boolean(rec && typeof rec === 'object' && typeof rec.id === 'string' && rec.payload && typeof rec.payload === 'object');
}

function parseProjectsBackup(rawText) {
  const parsed = JSON.parse(rawText);
  if (Array.isArray(parsed)) {
    return parsed.filter(isValidProjectRecord);
  }
  if (parsed && typeof parsed === 'object' && Array.isArray(parsed.projects)) {
    return parsed.projects.filter(isValidProjectRecord);
  }
  return null;
}

function registerIpcHandlers() {
  ipcMain.handle('app:getInfo', () => {
    const settings = readSettings();
    const detected = detectPhotoshop7Exe();
    return {
      isElectron: true,
      isPortable: cachedIsPortable || Boolean(process.env.PORTABLE_EXECUTABLE_DIR),
      version: app.getVersion(),
      schemaVersion: CURRENT_SCHEMA_VERSION,
      platform: process.platform,
      arch: process.arch,
      dataDir: getDataDir(),
      ps7Detected: Boolean(detected),
      ps7Path: detected,
      ps7CustomPath: settings.ps7Path || '',
    };
  });

  ipcMain.handle('settings:get', () => readSettings());

  ipcMain.handle('settings:set', (_evt, patch) => {
    try {
      const safePatch = {};
      if (patch && typeof patch.ps7Path === 'string') {
        if (patch.ps7Path === '' || validateExeFile(patch.ps7Path)) {
          safePatch.ps7Path = patch.ps7Path ? path.resolve(patch.ps7Path) : '';
        }
      }
      return { ok: true, settings: writeSettings(safePatch) };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Failed to update settings.' };
    }
  });

  ipcMain.handle('win:setAlwaysOnTop', (_evt, enabled) => {
    if (!mainWindow || mainWindow.isDestroyed()) return false;
    const flag = Boolean(enabled);
    mainWindow.setAlwaysOnTop(flag);
    saveWindowState(mainWindow);
    buildMenu();
    return flag;
  });

  ipcMain.handle('win:getAlwaysOnTop', () => {
    return mainWindow && !mainWindow.isDestroyed() ? mainWindow.isAlwaysOnTop() : false;
  });

  ipcMain.handle('win:openDataDir', async () => {
    const err = await shell.openPath(getDataDir());
    return { ok: !err, error: err || '' };
  });

  // Native Open Image Dialog
  ipcMain.handle('dialog:openImages', async (_evt, opts) => {
    const allowMultiple = Boolean(opts && opts.multiple);
    const res = await dialog.showOpenDialog(mainWindow, {
      title: allowMultiple ? 'Import Photos' : 'Open Photo',
      properties: allowMultiple ? ['openFile', 'multiSelections'] : ['openFile'],
      filters: [
        { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'bmp', 'webp', 'tif', 'tiff'] },
      ],
    });
    if (res.canceled || !res.filePaths.length) return [];
    const results = [];
    for (let i = 0; i < res.filePaths.length; i++) {
      const fp = res.filePaths[i];
      const ext = getExtLower(fp);
      if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) continue;
      const stat = fs.statSync(fp);
      // Guard against accidentally loading huge raw files on 2 GB RAM Win7
      if (stat.size > 25 * 1024 * 1024) continue;
      const buf = fs.readFileSync(fp);
      results.push({
        name: path.basename(fp),
        dataUrl: `data:${mimeFromExt(ext)};base64,${buf.toString('base64')}`,
      });
    }
    return results;
  });

  // Native Save File Dialog (images, PDF, project JSON, scripts)
  ipcMain.handle('dialog:saveFile', async (_evt, payload) => {
    const safeName = sanitizeFileName(payload && payload.filename, 'raj_studio_export.png');
    const ext = getExtLower(safeName);
    if (!ALLOWED_SAVE_EXTENSIONS.has(ext)) {
      return { ok: false, error: 'Unsupported file extension.' };
    }
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Save File',
      defaultPath: path.join(app.getPath('pictures'), safeName),
      filters: [{ name: ext.replace('.', '').toUpperCase() + ' File', extensions: [ext.slice(1)] }],
    });
    if (res.canceled || !res.filePath) {
      return { ok: false, canceled: true };
    }
    const targetPath = path.resolve(res.filePath);
    const targetExt = getExtLower(targetPath);
    if (!ALLOWED_SAVE_EXTENSIONS.has(targetExt)) {
      return { ok: false, error: 'Blocked unsupported extension.' };
    }
    const dataBuf =
      payload.encoding === 'utf8'
        ? Buffer.from(String(payload.content || ''), 'utf8')
        : decodeBase64Payload(payload.content);
    atomicWriteFile(targetPath, dataBuf);
    return { ok: true, filePath: targetPath };
  });

  // Offline local database load / save (survives app updates in userData or portable data dir)
  ipcMain.handle('db:loadProjects', () => {
    try {
      const dbPath = getProjectsDbPath();
      if (!fs.existsSync(dbPath)) return [];
      const raw = fs.readFileSync(dbPath, 'utf8');
      const projects = parseProjectsBackup(raw);
      return projects || [];
    } catch {
      return [];
    }
  });

  ipcMain.handle('db:saveProjects', (_evt, projects) => {
    try {
      if (!Array.isArray(projects)) return { ok: false, error: 'Invalid project array.' };
      const cleaned = projects.filter(isValidProjectRecord);
      atomicWriteFile(getProjectsDbPath(), JSON.stringify(cleaned, null, 2));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Failed to save database.' };
    }
  });

  ipcMain.handle('db:backup', async () => {
    const dbPath = getProjectsDbPath();
    let projects = [];
    if (fs.existsSync(dbPath)) {
      try {
        projects = parseProjectsBackup(fs.readFileSync(dbPath, 'utf8')) || [];
      } catch {
        projects = [];
      }
    }
    const stamp = new Date().toISOString().slice(0, 10);
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Backup Raj Passport Studio Database',
      defaultPath: path.join(app.getPath('documents'), `raj-passport-backup-${stamp}.json`),
      filters: [{ name: 'JSON Backup', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    const payload = JSON.stringify(
      {
        app: 'Raj Passport Studio',
        schemaVersion: CURRENT_SCHEMA_VERSION,
        appVersion: app.getVersion(),
        exportedAt: new Date().toISOString(),
        projects,
      },
      null,
      2
    );
    atomicWriteFile(path.resolve(res.filePath), payload);
    return { ok: true, filePath: res.filePath };
  });

  ipcMain.handle('db:restore', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Restore Raj Passport Studio Backup',
      properties: ['openFile'],
      filters: [{ name: 'JSON Backup', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePaths.length) return { ok: false, canceled: true };
    try {
      const raw = fs.readFileSync(res.filePaths[0], 'utf8');
      const projects = parseProjectsBackup(raw);
      if (!projects) {
        return { ok: false, error: 'Backup file format is invalid.' };
      }
      // Keep a rolling safety backup of the current database before replacing
      const dbPath = getProjectsDbPath();
      if (fs.existsSync(dbPath)) {
        try {
          fs.copyFileSync(dbPath, getProjectsBackupPath());
        } catch {
          // non-fatal
        }
      }
      atomicWriteFile(dbPath, JSON.stringify(projects, null, 2));
      return { ok: true, projects };
    } catch {
      return { ok: false, error: 'Could not read or parse backup JSON file.' };
    }
  });

  // Safe Photoshop 7.0 image handoff (NO shell execution)
  ipcMain.handle('ps7:detect', () => {
    const exe = detectPhotoshop7Exe();
    const settings = readSettings();
    return { installed: Boolean(exe), path: exe, customPath: settings.ps7Path || '' };
  });

  ipcMain.handle('ps7:selectExe', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: 'Select Photoshop.exe (Adobe Photoshop 7.0)',
      properties: ['openFile'],
      filters: [{ name: 'Executable Files', extensions: ['exe'] }],
    });
    if (res.canceled || !res.filePaths.length) {
      return { ok: false, canceled: true };
    }
    const chosen = path.resolve(res.filePaths[0]);
    if (!validateExeFile(chosen)) {
      return { ok: false, error: 'Selected file is not a valid Windows executable (.exe).' };
    }
    writeSettings({ ps7Path: chosen });
    return { ok: true, installed: true, path: chosen, customPath: chosen };
  });

  ipcMain.handle('ps7:clearExe', () => {
    writeSettings({ ps7Path: '' });
    const detected = detectPhotoshop7Exe();
    return { ok: true, installed: Boolean(detected), path: detected, customPath: '' };
  });

  ipcMain.handle('ps7:openImage', async (_evt, payload) => {
    const psExe = detectPhotoshop7Exe();
    const safeName = sanitizeFileName(payload && payload.filename, 'studio_passport.bmp');
    const ext = getExtLower(safeName);
    if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
      return { ok: false, error: 'Unsupported image format for Photoshop 7.0.' };
    }

    const handoffDir = path.resolve(getHandoffDir());
    const targetPath = path.resolve(handoffDir, safeName);
    if (!targetPath.startsWith(handoffDir + path.sep)) {
      return { ok: false, error: 'Invalid handoff path.' };
    }

    try {
      const buf = decodeBase64Payload(payload && payload.dataUrl);
      atomicWriteFile(targetPath, buf);
    } catch {
      return { ok: false, error: 'Failed to write image file for Photoshop 7.0.' };
    }

    if (!psExe) {
      return {
        ok: false,
        savedPath: targetPath,
        error:
          'Photoshop 7.0 was not found in the default folder. Image saved to: ' + targetPath,
      };
    }

    return new Promise((resolve) => {
      execFile(psExe, [targetPath], { shell: false, windowsHide: false }, (err) => {
        if (err) {
          resolve({
            ok: false,
            savedPath: targetPath,
            error: 'Saved image, but Photoshop 7.0 could not be launched automatically.',
          });
        } else {
          resolve({ ok: true, savedPath: targetPath, psExe });
        }
      });
    });
  });
}

// Single-instance lock keeps 2 GB RAM Windows 7 systems snappy
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    // Enforce offline-only runtime by blocking outbound HTTP/HTTPS requests from the renderer
    session.defaultSession.webRequest.onBeforeRequest(
      { urls: ['http://*/*', 'https://*/*'] },
      (_details, callback) => {
        callback({ cancel: true });
      }
    );
    registerIpcHandlers();
    createMainWindow();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
}
