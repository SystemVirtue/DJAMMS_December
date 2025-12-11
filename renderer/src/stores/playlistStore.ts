import { create } from 'zustand';
import { supabase } from '@shared/lib/supabase';
import type { Playlist, PlaylistItemWithMedia } from '../../shared/types/database';

interface PlaylistStore {
  playlists: Playlist[];
  items: PlaylistItemWithMedia[];
  loading: boolean;
  error: string | null;
  fetchPlaylists: () => Promise<void>;
  createPlaylist: (name: string, description?: string) => Promise<void>;
  deletePlaylist: (playlistId: string) => Promise<void>;
  loadItems: (playlistId: string) => Promise<void>;
  addItem: (playlistId: string, mediaId: string) => Promise<void>;
  removeItem: (itemId: string, playlistId: string) => Promise<void>;
  reorderItems: (playlistId: string, from: number, to: number) => Promise<void>;
}

export const usePlaylistStore = create<PlaylistStore>((set, get) => ({
  playlists: [],
  items: [],
  loading: false,
  error: null,

  fetchPlaylists: async () => {
    set({ loading: true, error: null });
    const { data, error } = await supabase.from('playlists').select('*').order('created_at', { ascending: true });
    if (error) {
      set({ error: error.message, loading: false });
      return;
    }
    set({ playlists: data || [], loading: false });
  },

  createPlaylist: async (name: string, description?: string) => {
    const { error } = await supabase.from('playlists').insert({ name, description });
    if (error) {
      set({ error: error.message });
      return;
    }
    await get().fetchPlaylists();
  },

  deletePlaylist: async (playlistId: string) => {
    const { error } = await supabase.from('playlists').delete().eq('id', playlistId);
    if (error) {
      set({ error: error.message });
      return;
    }
    set({ items: [] });
    await get().fetchPlaylists();
  },

  loadItems: async (playlistId: string) => {
    set({ loading: true, error: null });
    const { data, error } = await supabase
      .from('playlist_items')
      .select(
        `
        *,
        media:media_items(*)
      `
      )
      .eq('playlist_id', playlistId)
      .order('position');
    if (error) {
      set({ error: error.message, loading: false });
      return;
    }
    set({ items: (data || []) as PlaylistItemWithMedia[], loading: false });
  },

  addItem: async (playlistId: string, mediaId: string) => {
    const { data: maxPosData, error: maxErr } = await supabase
      .from('playlist_items')
      .select('position')
      .eq('playlist_id', playlistId)
      .order('position', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (maxErr) {
      set({ error: maxErr.message });
      return;
    }
    const nextPos = (maxPosData?.position ?? -1) + 1;
    const { error } = await supabase.from('playlist_items').insert({
      playlist_id: playlistId,
      media_id: mediaId,
      position: nextPos
    });
    if (error) {
      set({ error: error.message });
      return;
    }
    await get().loadItems(playlistId);
  },

  removeItem: async (itemId: string, playlistId: string) => {
    const { error } = await supabase.from('playlist_items').delete().eq('id', itemId);
    if (error) {
      set({ error: error.message });
      return;
    }
    await reindexPlaylist(playlistId);
    await get().loadItems(playlistId);
  },

  reorderItems: async (playlistId: string, from: number, to: number) => {
    const items = [...get().items];
    const reordered = arrayMove(items, from, to);
    const updates = reordered.map((item, index) =>
      supabase.from('playlist_items').update({ position: index }).eq('id', item.id)
    );
    await Promise.all(updates);
    await get().loadItems(playlistId);
  }
}));

async function reindexPlaylist(playlistId: string) {
  const { data, error } = await supabase
    .from('playlist_items')
    .select('id')
    .eq('playlist_id', playlistId)
    .order('position');
  if (error || !data) return;
  await Promise.all(
    data.map((item, idx) => supabase.from('playlist_items').update({ position: idx }).eq('id', item.id))
  );
}

function arrayMove<T>(array: T[], from: number, to: number): T[] {
  const newArray = array.slice();
  const [moved] = newArray.splice(from, 1);
  newArray.splice(to, 0, moved);
  return newArray;
}

