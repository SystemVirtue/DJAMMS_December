import fs from 'fs';
import path from 'path';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@shared/types/database';

function getServerSupabase() {
  const url = process.env.VITE_SUPABASE_URL;
  const serviceRoleKey = process.env.VITE_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error('Supabase service role envs missing (VITE_SUPABASE_URL / VITE_SUPABASE_SERVICE_ROLE_KEY)');
  }
  return createClient<Database>(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
}

function parseFilename(file: string) {
  const base = path.basename(file);
  if (!base.toLowerCase().endsWith('.mp4')) return null;
  const name = base.replace(/\.mp4$/i, '');
  const parts = name.split('--');
  if (parts.length < 2) return null;
  const youtubeId = parts.pop()!.trim();
  const titleArtist = parts.join('--').trim();
  const dashIdx = titleArtist.indexOf(' - ');
  const artist = dashIdx > -1 ? titleArtist.substring(0, dashIdx).trim() : null;
  const title = dashIdx > -1 ? titleArtist.substring(dashIdx + 3).trim() : titleArtist;
  return { youtubeId, title, artist };
}

export async function loadLocalPlaylistOnce(folderPath: string) {
  const supabase = getServerSupabase();

  // Only seed if queue is empty
  const { data: queueCountData, error: queueCountError } = await supabase
    .from('queue_items')
    .select('id', { count: 'exact', head: true });
  if (queueCountError) {
    console.error('Queue count error', queueCountError);
    return;
  }
  if ((queueCountData?.length ?? 0) > 0) {
    console.log('Queue already has items, skipping playlist seed.');
    return;
  }

  if (!fs.existsSync(folderPath) || !fs.statSync(folderPath).isDirectory()) {
    console.error('Playlist folder not found:', folderPath);
    return;
  }

  const entries = fs.readdirSync(folderPath).filter((f) => f.toLowerCase().endsWith('.mp4'));
  entries.sort(); // deterministic order

  const mediaIds: string[] = [];

  for (const file of entries) {
    const parsed = parseFilename(file);
    if (!parsed) continue;
    const fullPath = path.join(folderPath, file);
    const payload = {
      youtube_id: parsed.youtubeId,
      title: parsed.title || parsed.youtubeId,
      artist: parsed.artist,
      duration_sec: 1,
      thumbnail_url: null,
      local_path: fullPath,
      is_available: true
    };

    const { data, error } = await supabase
      .from('media_items')
      .upsert(payload, { onConflict: 'youtube_id' })
      .select('id')
      .single();
    if (error) {
      console.error('Media upsert failed for', file, error);
      continue;
    }
    if (data?.id) mediaIds.push(data.id);
  }

  for (const mediaId of mediaIds) {
    const { error } = await supabase.rpc('queue_add', { p_media_id: mediaId });
    if (error) {
      console.error('Queue add failed for', mediaId, error);
    }
  }

  console.log(`Seeded ${mediaIds.length} items from playlist folder.`);
}

export async function ensureNowPlayingFromQueue() {
  const supabase = getServerSupabase();

  const { data: statusRow, error: statusError } = await supabase
    .from('player_status')
    .select('current_media_id')
    .eq('id', '00000000-0000-0000-0000-000000000000')
    .single();
  if (statusError) {
    console.error('Failed to read player_status', statusError);
    return;
  }
  if (statusRow?.current_media_id) {
    return; // already set, do not override
  }

  const { data: firstQueue, error: queueError } = await supabase
    .from('queue_items')
    .select('media_id')
    .order('position', { ascending: true })
    .limit(1)
    .single();
  if (queueError || !firstQueue?.media_id) {
    return;
  }

  const { error: updateError } = await supabase
    .from('player_status')
    .update({
      current_media_id: firstQueue.media_id,
      is_playing: true,
      position_sec: 0,
      updated_at: new Date().toISOString()
    })
    .eq('id', '00000000-0000-0000-0000-000000000000');

  if (updateError) {
    console.error('Failed to set now playing', updateError);
  }
}

// Normalize queue positions (0,1,2,...) to avoid check constraint issues
export async function normalizeQueuePositions() {
  const supabase = getServerSupabase();
  const { data, error } = await supabase
    .from('queue_items')
    .select('id, position')
    .order('position', { ascending: true });
  if (error || !data) return;
  const updates = data.map((item, idx) =>
    supabase.from('queue_items').update({ position: idx }).eq('id', item.id)
  );
  await Promise.all(updates);
}

