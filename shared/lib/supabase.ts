import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';

function loadEnvFromFiles() {
  if (typeof window !== 'undefined') return;
  try {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const candidates = [
      path.resolve(process.cwd(), '.env.local'),
      path.resolve(__dirname, '../../.env.local'),
      path.resolve(process.cwd(), '.env'),
      path.resolve(__dirname, '../../.env')
    ];
    for (const file of candidates) {
      if (fs.existsSync(file)) {
        const lines = fs.readFileSync(file, 'utf-8').split('\n');
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
          const [k, ...rest] = trimmed.split('=');
          const v = rest.join('=');
          if (!process.env[k]) {
            process.env[k] = v;
          }
        }
      }
    }
  } catch {
    // ignore
  }
}

loadEnvFromFiles();

// Prefer runtime env (works in Electron main/renderer) with bracket access to avoid Vite compile-time replacement
const runtimeEnv = typeof process !== 'undefined' && (process as any)?.env ? (process as any).env : {};
const windowEnv =
  typeof window !== 'undefined' && (window as any)?.electron?.env
    ? (window as any).electron.env
    : {};

let supabaseUrl =
  runtimeEnv['VITE_SUPABASE_URL'] ||
  windowEnv.supabaseUrl ||
  import.meta.env?.VITE_SUPABASE_URL ||
  '';
let supabaseAnonKey =
  runtimeEnv['VITE_SUPABASE_ANON_KEY'] ||
  windowEnv.supabaseAnonKey ||
  import.meta.env?.VITE_SUPABASE_ANON_KEY ||
  '';

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true
  }
});

export async function checkSupabaseConnection(): Promise<boolean> {
  try {
    const { error } = await supabase.from('media_items').select('count').single();
    return !error;
  } catch {
    return false;
  }
}

