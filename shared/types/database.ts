export interface MediaItem {
  id: string;
  youtube_id: string;
  title: string;
  artist: string | null;
  duration_sec: number;
  thumbnail_url: string | null;
  local_path: string | null;
  added_at: string;
  is_available: boolean;
  play_count: number;
  last_played_at: string | null;
}

export interface QueueItem {
  id: string;
  media_id: string;
  position: number;
  added_at: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlaylistItem {
  id: string;
  playlist_id: string;
  media_id: string;
  position: number;
  added_at: string;
}

export interface PlayerStatus {
  id: string;
  current_media_id: string | null;
  position_sec: number;
  is_playing: boolean;
  volume: number;
  updated_at: string;
}

export interface SystemLog {
  id: string;
  level: 'debug' | 'info' | 'warn' | 'error';
  category: string | null;
  message: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export interface QueueItemWithMedia extends QueueItem {
  media: MediaItem;
}

export interface PlaylistItemWithMedia extends PlaylistItem {
  media: MediaItem;
}

export interface Database {
  public: {
    Tables: {
      media_items: {
        Row: MediaItem;
        Insert: Omit<MediaItem, 'id' | 'added_at' | 'play_count'>;
        Update: Partial<MediaItem>;
      };
      queue_items: {
        Row: QueueItem;
        Insert: Omit<QueueItem, 'id' | 'added_at'>;
        Update: Partial<QueueItem>;
      };
      playlists: {
        Row: Playlist;
        Insert: Omit<Playlist, 'id' | 'created_at' | 'updated_at'>;
        Update: Partial<Playlist>;
      };
      playlist_items: {
        Row: PlaylistItem;
        Insert: Omit<PlaylistItem, 'id' | 'added_at'>;
        Update: Partial<PlaylistItem>;
      };
      player_status: {
        Row: PlayerStatus;
        Insert: Partial<PlayerStatus>;
        Update: Partial<PlayerStatus>;
      };
      system_logs: {
        Row: SystemLog;
        Insert: Omit<SystemLog, 'id' | 'created_at'>;
        Update: never;
      };
    };
    Functions: {
      queue_add: {
        Args: { p_media_id: string };
        Returns: string;
      };
      queue_remove: {
        Args: { p_item_id: string };
        Returns: boolean;
      };
      queue_reorder: {
        Args: { p_old_position: number; p_new_position: number };
        Returns: boolean;
      };
      queue_next: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      queue_clear: {
        Args: Record<string, never>;
        Returns: number;
      };
      search_media: {
        Args: { p_query: string; p_limit?: number };
        Returns: MediaItem[];
      };
    };
  };
}

