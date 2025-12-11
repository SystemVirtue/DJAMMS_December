import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Load environment variables for the main process (development/local) before other imports.
// We try both cwd and the project root relative to the built dist folder.
const envPaths = [
  path.resolve(process.cwd(), '.env.local'),
  path.resolve(__dirname, '../../.env.local'),
  path.resolve(process.cwd(), '.env'),
  path.resolve(__dirname, '../../.env')
];
for (const p of envPaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p, override: false });
  }
}

import { app, BrowserWindow, ipcMain, screen } from 'electron';
import log from 'electron-log';
import { setupPlayerHandlers } from './player-handlers';
import { YtDlpManager } from './ytdlp-manager';
import { createExpressServer } from './express-server';
import { loadLocalPlaylistOnce, ensureNowPlayingFromQueue, normalizeQueuePositions } from './playlist-loader';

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
  const displays = screen.getAllDisplays();
  const secondary = displays.find((d) => d.id !== screen.getPrimaryDisplay().id) || displays[0];

  playerWindow = new BrowserWindow({
    x: secondary.bounds.x,
    y: secondary.bounds.y,
    width: secondary.bounds.width,
    height: secondary.bounds.height,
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

app.whenReady().then(async () => {
  log.initialize();
  createMainWindow();
  createPlayerWindow();
  registerIpc();
  setupPlayerHandlers();
  try {
    await registerYtHandlers();
  } catch (err) {
    log.error('yt-dlp init failed', err);
  }
  createExpressServer().catch((err) => log.error('express failed', err));
  const playlistPath =
    process.env.DJAMMS_PLAYLIST_PATH ||
    '/Users/mikeclarkin/Music/DJAMMS/PLAYLISTS/PLJ7vMjpVbhBWLWJpweVDki43Wlcqzsqdu.DJAMMS_Default';
  try {
    await loadLocalPlaylistOnce(playlistPath);
    await normalizeQueuePositions();
    await ensureNowPlayingFromQueue();
  } catch (err) {
    log.error('playlist seed/auto-play failed', err);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
      createPlayerWindow();
    }
  });
});

