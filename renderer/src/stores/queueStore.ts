import { create } from 'zustand';
import { supabase } from '@shared/lib/supabase';
import type { QueueItemWithMedia } from '../../shared/types/database';

interface QueueStore {
  items: QueueItemWithMedia[];
  loading: boolean;
  error: string | null;
  fetchQueue: () => Promise<void>;
  addToQueue: (mediaId: string) => Promise<void>;
  removeFromQueue: (itemId: string) => Promise<void>;
  reorderQueue: (oldPosition: number, newPosition: number) => Promise<void>;
  clearQueue: () => Promise<void>;
  skipToNext: () => Promise<void>;
}

export const useQueueStore = create<QueueStore>((set, get) => ({
  items: [],
  loading: false,
  error: null,

  fetchQueue: async () => {
    set({ loading: true, error: null });
    try {
      const { data, error } = await supabase
        .from('queue_items')
        .select(
          `
          *,
          media:media_items(*)
        `
        )
        .order('position');
      if (error) throw error;
      set({ items: (data || []) as QueueItemWithMedia[], loading: false });
    } catch (err) {
      set({ error: (err as Error).message, loading: false });
    }
  },

  addToQueue: async (mediaId: string) => {
    try {
      const { error } = await supabase.rpc('queue_add', { p_media_id: mediaId });
      if (error) throw error;
      await get().fetchQueue();
    } catch (err) {
      set({ error: (err as Error).message });
    }
  },

  removeFromQueue: async (itemId: string) => {
    try {
      const { error } = await supabase.rpc('queue_remove', { p_item_id: itemId });
      if (error) throw error;
      await get().fetchQueue();
    } catch (err) {
      set({ error: (err as Error).message });
    }
  },

  reorderQueue: async (oldPosition: number, newPosition: number) => {
    try {
      if (oldPosition === newPosition || oldPosition < 1 || newPosition < 1) {
        return;
      }
      const { error } = await supabase.rpc('queue_reorder', {
        p_old_position: oldPosition,
        p_new_position: newPosition
      });
      if (error) throw error;
      await get().fetchQueue();
    } catch (err) {
      set({ error: (err as Error).message });
    }
  },

  clearQueue: async () => {
    try {
      const { error } = await supabase.rpc('queue_clear');
      if (error) throw error;
      await get().fetchQueue();
    } catch (err) {
      set({ error: (err as Error).message });
    }
  },

  skipToNext: async () => {
    try {
      const { error } = await supabase.rpc('queue_next');
      if (error) throw error;
      await get().fetchQueue();
    } catch (err) {
      set({ error: (err as Error).message });
    }
  }
}));

