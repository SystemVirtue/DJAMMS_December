import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('electron', {
  getUserDataPath: () => ipcRenderer.invoke('get-user-data-path'),
  getLibraryPath: () => ipcRenderer.invoke('get-library-path'),
  player: {
    play: (mediaId: string) => ipcRenderer.invoke('player:play', mediaId),
    pause: () => ipcRenderer.invoke('player:pause'),
    resume: () => ipcRenderer.invoke('player:resume'),
    skip: () => ipcRenderer.invoke('player:skip'),
    setVolume: (volume: number) => ipcRenderer.invoke('player:set-volume', volume)
  },
  youtube: {
    getInfo: (youtubeId: string) => ipcRenderer.invoke('yt:get-info', youtubeId),
    download: (youtubeId: string) => ipcRenderer.invoke('yt:download', youtubeId)
  },
  env: {
    supabaseUrl: process.env.VITE_SUPABASE_URL,
    supabaseAnonKey: process.env.VITE_SUPABASE_ANON_KEY,
    supabaseServiceRoleKey: process.env.VITE_SUPABASE_SERVICE_ROLE_KEY,
    youtubeApiKey: process.env.VITE_YOUTUBE_API_KEY
  }
});

export interface ElectronAPI {
  getUserDataPath: () => Promise<string>;
  getLibraryPath: () => Promise<string>;
  player: {
    play: (mediaId: string) => Promise<void>;
    pause: () => Promise<void>;
    resume: () => Promise<void>;
    skip: () => Promise<void>;
    setVolume: (volume: number) => Promise<void>;
  };
  youtube: {
    getInfo: (youtubeId: string) => Promise<any>;
    download: (youtubeId: string) => Promise<any>;
  };
  env: {
    supabaseUrl?: string;
    supabaseAnonKey?: string;
    supabaseServiceRoleKey?: string;
    youtubeApiKey?: string;
  };
}

declare global {
  interface Window {
    electron: ElectronAPI;
  }
}

