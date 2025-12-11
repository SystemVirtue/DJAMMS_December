import { app } from 'electron';
import path from 'path';
import { spawn } from 'child_process';
import { mkdir, access } from 'fs/promises';
import log from 'electron-log';
import { supabase } from '@shared/lib/supabase';

export interface VideoInfo {
  youtube_id: string;
  title: string;
  artist: string | null;
  duration_sec: number;
  thumbnail_url: string;
  description?: string;
}

export interface DownloadResult {
  path: string; // relative path in library
  thumbnail: string; // relative thumbnail path
  fullPath: string; // absolute
}

export class YtDlpManager {
  private ytdlpPath: string;
  private libraryPath: string;

  constructor() {
    const binPath = app.isPackaged
      ? path.join(process.resourcesPath, 'bin')
      : path.join(__dirname, '../../resources/bin');
    this.ytdlpPath = path.join(binPath, process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp');
    this.libraryPath = path.join(app.getPath('userData'), 'library');
  }

  async init() {
    await mkdir(this.libraryPath, { recursive: true });
    await mkdir(path.join(this.libraryPath, 'thumbs'), { recursive: true });
    try {
      await access(this.ytdlpPath);
      log.info('yt-dlp found at:', this.ytdlpPath);
    } catch {
      throw new Error(`yt-dlp not found at ${this.ytdlpPath}`);
    }
  }

  async getVideoInfo(youtubeId: string): Promise<VideoInfo> {
    return new Promise((resolve, reject) => {
      const args = ['--dump-json', '--no-warnings', `https://www.youtube.com/watch?v=${youtubeId}`];
      const child = spawn(this.ytdlpPath, args);
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (d) => (stdout += d.toString()));
      child.stderr.on('data', (d) => (stderr += d.toString()));
      child.on('close', (code) => {
        if (code === 0) {
          try {
            const info = JSON.parse(stdout);
            resolve({
              youtube_id: youtubeId,
              title: info.title,
              artist: info.artist || info.uploader || null,
              duration_sec: Math.floor(info.duration || 0),
              thumbnail_url: info.thumbnail,
              description: info.description
            });
          } catch (err) {
            reject(err);
          }
        } else {
          reject(new Error(`yt-dlp error: ${stderr}`));
        }
      });
    });
  }

  async downloadVideo(
    youtubeId: string,
    onProgress?: (progress: number) => void
  ): Promise<DownloadResult> {
    const outputTemplate = path.join(this.libraryPath, `${youtubeId}_%(title)s.%(ext)s`);
    return new Promise((resolve, reject) => {
      const args = [
        '--format',
        'bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]/best',
        '--merge-output-format',
        'mp4',
        '--output',
        outputTemplate,
        '--write-thumbnail',
        '--convert-thumbnails',
        'jpg',
        '--embed-metadata',
        '--no-playlist',
        '--no-warnings',
        '--newline',
        `https://www.youtube.com/watch?v=${youtubeId}`
      ];

      const child = spawn(this.ytdlpPath, args);
      let outputPath = '';

      child.stdout.on('data', (data) => {
        const line = data.toString();
        const progressMatch = line.match(/(\\d+\\.?\\d*)%/);
        if (progressMatch && onProgress) {
          onProgress(parseFloat(progressMatch[1]));
        }
        if (line.includes('[download] Destination:')) {
          outputPath = line.split('Destination:')[1].trim();
        }
        log.info('yt-dlp:', line.trim());
      });

      child.stderr.on('data', (data) => {
        log.error('yt-dlp error:', data.toString());
      });

      child.on('close', (code) => {
        if (code === 0 && outputPath) {
          const thumbnailPath = outputPath.replace(/\\.[^.]+$/, '.jpg');
          resolve({
            path: path.relative(this.libraryPath, outputPath),
            thumbnail: path.relative(this.libraryPath, thumbnailPath),
            fullPath: outputPath
          });
        } else {
          reject(new Error(`Download failed with code ${code}`));
        }
      });
    });
  }

  getLibraryPath() {
    return this.libraryPath;
  }

  async ensureMediaRecord(meta: VideoInfo, download: DownloadResult) {
    await supabase.from('media_items').upsert({
      youtube_id: meta.youtube_id,
      title: meta.title,
      artist: meta.artist,
      duration_sec: meta.duration_sec,
      thumbnail_url: meta.thumbnail_url,
      local_path: download.path,
      is_available: true
    });
  }
}

