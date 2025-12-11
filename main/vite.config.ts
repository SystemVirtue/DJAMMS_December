import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  root: __dirname,
  build: {
    target: 'node18',
    outDir: 'dist',
    sourcemap: true,
    lib: {
      entry: {
        index: path.resolve(__dirname, 'src/index.ts'),
        preload: path.resolve(__dirname, 'src/preload.ts')
      },
      formats: ['cjs'],
      fileName: (format, entryName) => `${entryName}.js`
    },
    rollupOptions: {
      external: [
        // Node/Electron built-ins
        'electron',
        'path',
        'url',
        'fs',
        'fs/promises',
        'child_process',
        'os',
        'crypto',
        'http',
        // Server/runtime deps to avoid browser polyfills
        'express',
        'cors',
        'dotenv',
        '@supabase/supabase-js',
        'electron-log',
        'electron-updater'
      ]
    }
  },
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../shared')
    }
  }
});

