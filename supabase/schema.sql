-- DJAMMS MVP Database Schema - Supabase PostgreSQL 15
-- Single-room jukebox with essential features

create extension if not exists "uuid-ossp";

-- Media Items
create table if not exists media_items (
  id uuid primary key default uuid_generate_v4(),
  youtube_id text unique not null,
  title text not null,
  artist text,
  duration_sec integer not null check (duration_sec > 0),
  thumbnail_url text,
  local_path text,
  added_at timestamptz default now(),
  is_available boolean default false,
  play_count integer default 0,
  last_played_at timestamptz
);
create index if not exists idx_media_youtube_id on media_items (youtube_id);
create index if not exists idx_media_available on media_items (is_available) where is_available = true;
create index if not exists idx_media_title on media_items using gin (to_tsvector('english', title));
create index if not exists idx_media_artist on media_items using gin (to_tsvector('english', coalesce(artist, '')));

-- Queue
create table if not exists queue_items (
  id uuid primary key default uuid_generate_v4(),
  media_id uuid references media_items(id) on delete cascade,
  position integer not null unique check (position >= 0),
  added_at timestamptz default now()
);
create index if not exists idx_queue_position on queue_items (position);
create index if not exists idx_queue_media on queue_items (media_id);

-- Playlists
create table if not exists playlists (
  id uuid primary key default uuid_generate_v4(),
  name text not null,
  description text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Playlist Items
create table if not exists playlist_items (
  id uuid primary key default uuid_generate_v4(),
  playlist_id uuid references playlists(id) on delete cascade,
  media_id uuid references media_items(id) on delete cascade,
  position integer not null,
  added_at timestamptz default now(),
  unique (playlist_id, position)
);
create index if not exists idx_playlist_items_playlist on playlist_items (playlist_id, position);

-- Player Status (singleton row)
create table if not exists player_status (
  id uuid primary key default uuid_generate_v4(),
  current_media_id uuid references media_items(id) on delete set null,
  position_sec double precision default 0,
  is_playing boolean default false,
  volume integer default 70 check (volume >= 0 and volume <= 100),
  updated_at timestamptz default now()
);

-- System Logs
create table if not exists system_logs (
  id uuid primary key default uuid_generate_v4(),
  level text check (level in ('debug', 'info', 'warn', 'error')) default 'info',
  category text,
  message text not null,
  metadata jsonb,
  created_at timestamptz default now()
);
create index if not exists idx_logs_level on system_logs (level);
create index if not exists idx_logs_created_at on system_logs (created_at desc);
create index if not exists idx_logs_category on system_logs (category);

-- Functions
create or replace function queue_add(p_media_id uuid)
returns uuid
language plpgsql
security definer
as $$
declare
  v_new_id uuid;
  v_max_position integer;
begin
  perform pg_advisory_xact_lock(1);
  select coalesce(max(position), -1) into v_max_position from queue_items;
  insert into queue_items (media_id, position)
  values (p_media_id, v_max_position + 1)
  returning id into v_new_id;
  insert into system_logs (level, category, message, metadata)
  values ('info', 'queue', 'Added item to queue', jsonb_build_object('media_id', p_media_id, 'position', v_max_position + 1));
  return v_new_id;
end;
$$;

create or replace function queue_remove(p_item_id uuid)
returns boolean
language plpgsql
security definer
as $$
declare
  v_removed_position integer;
begin
  perform pg_advisory_xact_lock(1);
  delete from queue_items
  where id = p_item_id
  returning position into v_removed_position;
  if v_removed_position is null then
    return false;
  end if;
  update queue_items
  set position = position - 1
  where position > v_removed_position;
  insert into system_logs (level, category, message, metadata)
  values ('info', 'queue', 'Removed item from queue', jsonb_build_object('position', v_removed_position));
  return true;
end;
$$;

create or replace function queue_reorder(p_old_position integer, p_new_position integer)
returns boolean
language plpgsql
security definer
as $$
declare
  v_item_id uuid;
begin
  perform pg_advisory_xact_lock(1);
  if p_old_position = 0 or p_new_position = 0 then
    return false;
  end if;
  select id into v_item_id from queue_items where position = p_old_position;
  if v_item_id is null then
    return false;
  end if;
  update queue_items set position = -1 where id = v_item_id;
  if p_new_position < p_old_position then
    update queue_items
    set position = position + 1
    where position >= p_new_position
      and position < p_old_position;
  else
    update queue_items
    set position = position - 1
    where position > p_old_position
      and position <= p_new_position;
  end if;
  update queue_items set position = p_new_position where id = v_item_id;
  return true;
end;
$$;

create or replace function queue_next()
returns uuid
language plpgsql
security definer
as $$
declare
  v_last_pos integer;
  v_next_media_id uuid;
begin
  perform pg_advisory_xact_lock(1);
  select coalesce(max(position), -1) into v_last_pos from queue_items;
  if v_last_pos <= 0 then
    return null;
  end if;
  update queue_items set position = v_last_pos + 1 where position = 0;
  update queue_items set position = position - 1 where position > 0;
  select media_id into v_next_media_id from queue_items where position = 0;
  update player_status
  set current_media_id = v_next_media_id,
      position_sec = 0,
      is_playing = true,
      updated_at = now()
  where id = '00000000-0000-0000-0000-000000000000';
  update media_items
  set play_count = play_count + 1,
      last_played_at = now()
  where id = v_next_media_id;
  insert into system_logs (level, category, message, metadata)
  values ('info', 'queue', 'Advanced to next track', jsonb_build_object('media_id', v_next_media_id));
  return v_next_media_id;
end;
$$;

create or replace function queue_clear()
returns integer
language plpgsql
security definer
as $$
declare
  v_deleted_count integer;
begin
  perform pg_advisory_xact_lock(1);
  delete from queue_items where position > 0;
  get diagnostics v_deleted_count = row_count;
  insert into system_logs (level, category, message, metadata)
  values ('info', 'queue', 'Cleared queue', jsonb_build_object('count', v_deleted_count));
  return v_deleted_count;
end;
$$;

create or replace function search_media(p_query text, p_limit integer default 50)
returns table (
  id uuid,
  youtube_id text,
  title text,
  artist text,
  duration_sec integer,
  thumbnail_url text,
  is_available boolean,
  play_count integer
)
language plpgsql
security definer
as $$
begin
  return query
  select
    mi.id,
    mi.youtube_id,
    mi.title,
    mi.artist,
    mi.duration_sec,
    mi.thumbnail_url,
    mi.is_available,
    mi.play_count
  from media_items mi
  where to_tsvector('english', mi.title || ' ' || coalesce(mi.artist, ''))
        @@ websearch_to_tsquery('english', p_query)
     or mi.youtube_id = p_query
  order by
    ts_rank_cd(
      to_tsvector('english', mi.title || ' ' || coalesce(mi.artist, '')),
      websearch_to_tsquery('english', p_query)
    ) desc,
    mi.play_count desc
  limit p_limit;
end;
$$;

-- RLS (MVP simplified)
alter table media_items enable row level security;
alter table queue_items enable row level security;
alter table playlists enable row level security;
alter table playlist_items enable row level security;
alter table player_status enable row level security;
alter table system_logs enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where policyname = 'authenticated_all_media'
      and schemaname = 'public'
      and tablename = 'media_items'
  ) then
    create policy authenticated_all_media on media_items
      for all using (auth.role() = 'authenticated');
  end if;
  if not exists (
    select 1 from pg_policies
    where policyname = 'authenticated_all_queue'
      and schemaname = 'public'
      and tablename = 'queue_items'
  ) then
    create policy authenticated_all_queue on queue_items
      for all using (auth.role() = 'authenticated');
  end if;
  if not exists (
    select 1 from pg_policies
    where policyname = 'authenticated_all_playlists'
      and schemaname = 'public'
      and tablename = 'playlists'
  ) then
    create policy authenticated_all_playlists on playlists
      for all using (auth.role() = 'authenticated');
  end if;
  if not exists (
    select 1 from pg_policies
    where policyname = 'authenticated_all_playlist_items'
      and schemaname = 'public'
      and tablename = 'playlist_items'
  ) then
    create policy authenticated_all_playlist_items on playlist_items
      for all using (auth.role() = 'authenticated');
  end if;
  if not exists (
    select 1 from pg_policies
    where policyname = 'authenticated_all_player_status'
      and schemaname = 'public'
      and tablename = 'player_status'
  ) then
    create policy authenticated_all_player_status on player_status
      for all using (auth.role() = 'authenticated');
  end if;
  if not exists (
    select 1 from pg_policies
    where policyname = 'authenticated_all_system_logs'
      and schemaname = 'public'
      and tablename = 'system_logs'
  ) then
    create policy authenticated_all_system_logs on system_logs
      for all using (auth.role() = 'authenticated');
  end if;
end;
$$;

-- Trigger to update playlist.updated_at
create or replace function update_playlist_timestamp()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists update_playlist_timestamp on playlists;
create trigger update_playlist_timestamp
before update on playlists
for each row
execute procedure update_playlist_timestamp();

-- Seed singleton rows
insert into player_status (id)
values ('00000000-0000-0000-0000-000000000000')
on conflict (id) do nothing;

insert into playlists (id, name, description)
values ('00000000-0000-0000-0000-000000000001', 'Default Playlist', 'System default playlist')
on conflict (id) do nothing;

comment on table media_items is 'YouTube video metadata and local file references';
comment on table queue_items is 'Playback queue with position-based ordering';
comment on table playlists is 'User-created collections of media items';
comment on table player_status is 'Current playback state (singleton table)';
comment on table system_logs is 'Application event audit trail';
comment on function queue_add is 'Atomically add item to end of queue';
comment on function queue_next is 'Advance queue: move current to end, update player';
comment on function search_media is 'Full-text search across media metadata';

