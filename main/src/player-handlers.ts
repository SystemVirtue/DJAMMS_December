import { ipcMain } from 'electron';
import { supabase } from '@shared/lib/supabase';

export function setupPlayerHandlers() {
  ipcMain.handle('player:play', async (_event, mediaId: string) => {
    await supabase
      .from('player_status')
      .update({
        current_media_id: mediaId,
        is_playing: true,
        position_sec: 0,
        updated_at: new Date().toISOString()
      })
      .eq('id', '00000000-0000-0000-0000-000000000000');
  });

  ipcMain.handle('player:pause', async () => {
    await supabase.from('player_status').update({ is_playing: false }).eq('id', '00000000-0000-0000-0000-000000000000');
  });

  ipcMain.handle('player:resume', async () => {
    await supabase.from('player_status').update({ is_playing: true }).eq('id', '00000000-0000-0000-0000-000000000000');
  });

  ipcMain.handle('player:skip', async () => {
    await supabase.rpc('queue_next');
  });

  ipcMain.handle('player:set-volume', async (_event, volume: number) => {
    await supabase.from('player_status').update({ volume }).eq('id', '00000000-0000-0000-0000-000000000000');
  });
}

