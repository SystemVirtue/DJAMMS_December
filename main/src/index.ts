import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import log from 'electron-log';
import { setupPlayerHandlers } from './player-handlers';
import { YtDlpManager } from './ytdlp-manager';
import { createExpressServer } from './express-server';

const isDev = process.env.NODE_ENV === 'development';
let mainWindow: BrowserWindow | null = null;
let playerWindow: BrowserWindow | null = null;
let ytManager: YtDlpManager | null = null;

function resolveRendererHtml() {
  if (isDev) {
    return 'http://localhost:5173';
  }
  return path.join(__dirname, '../../renderer/dist/index.html');
}

function resolvePlayerHtml() {
  if (isDev) {
    return 'http://localhost:5174';
  }
  return path.join(__dirname, '../../player/dist/index.html');
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const target = resolveRendererHtml();
  if (target.startsWith('http')) {
    mainWindow.loadURL(target);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(target);
  }
}

function createPlayerWindow() {
  playerWindow = new BrowserWindow({
    fullscreen: true,
    frame: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const target = resolvePlayerHtml();
  if (target.startsWith('http')) {
    playerWindow.loadURL(target);
  } else {
    playerWindow.loadFile(target);
  }
}

function registerIpc() {
  ipcMain.handle('get-user-data-path', () => app.getPath('userData'));
  ipcMain.handle('get-library-path', () =>
    path.join(app.getPath('userData'), 'library')
  );
}

async function registerYtHandlers() {
  if (!ytManager) {
    ytManager = new YtDlpManager();
    await ytManager.init();
  }

  ipcMain.handle('yt:get-info', async (_event, youtubeId: string) => {
    return ytManager!.getVideoInfo(youtubeId);
  });

  ipcMain.handle('yt:download', async (_event, youtubeId: string) => {
    const meta = await ytManager!.getVideoInfo(youtubeId);
    const download = await ytManager!.downloadVideo(youtubeId);
    await ytManager!.ensureMediaRecord(meta, download);
    return { meta, download };
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.whenReady().then(() => {
  log.initialize();
  createMainWindow();
  createPlayerWindow();
  registerIpc();
  setupPlayerHandlers();
  createExpressServer();
  registerYtHandlers().catch((err) => log.error('yt-dlp init failed', err));

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
      createPlayerWindow();
    }
  });
});

