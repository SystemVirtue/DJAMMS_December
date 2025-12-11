import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '@shared/lib/supabase';
import type { MediaItem, PlayerStatus } from '@shared/types/database';

type Slot = 'a' | 'b';

export default function PlayerShell() {
  const videoARef = useRef<HTMLVideoElement>(null);
  const videoBRef = useRef<HTMLVideoElement>(null);
  const fadeTimer = useRef<NodeJS.Timeout | null>(null);
  const [status, setStatus] = useState<PlayerStatus | null>(null);
  const [currentMedia, setCurrentMedia] = useState<MediaItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeSlot, setActiveSlot] = useState<Slot>('a');

  useEffect(() => {
    const channel = supabase
      .channel('player-status')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'player_status' },
        async (payload) => {
          const newStatus = payload.new as PlayerStatus;
          setStatus(newStatus);
          if (newStatus.current_media_id && newStatus.current_media_id !== currentMedia?.id) {
            await loadMedia(newStatus.current_media_id);
          } else {
            syncPlayback(newStatus);
          }
        }
      )
      .subscribe();

    loadInitialStatus().finally(() => setLoading(false));

    return () => {
      channel.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadInitialStatus() {
    const { data } = await supabase.from('player_status').select('*').single();
    if (data) {
      setStatus(data);
      if (data.current_media_id) {
        await loadMedia(data.current_media_id);
      }
      syncPlayback(data as PlayerStatus);
    }
  }

  async function loadMedia(mediaId: string) {
    const { data } = await supabase.from('media_items').select('*').eq('id', mediaId).single();
    if (data && data.is_available && data.local_path) {
      setCurrentMedia(data);
      const libraryPath = await window.electron.getLibraryPath();
      const isAbsolute = data.local_path.startsWith('/') || data.local_path.startsWith('file://');
      const videoPath = isAbsolute
        ? data.local_path.startsWith('file://')
          ? data.local_path
          : `file://${data.local_path}`
        : `file://${libraryPath}/${data.local_path}`;
      await startCrossfade(videoPath);
    }
  }

  function getRefs(): { active: HTMLVideoElement | null; inactive: HTMLVideoElement | null } {
    return activeSlot === 'a'
      ? { active: videoARef.current, inactive: videoBRef.current }
      : { active: videoBRef.current, inactive: videoARef.current };
  }

  async function startCrossfade(src: string) {
    const { active, inactive } = getRefs();
    if (!inactive) return;

    // clear prior fade
    if (fadeTimer.current) {
      clearInterval(fadeTimer.current);
    }

    inactive.src = src;
    inactive.volume = 0;
    await inactive.play().catch(() => {});

    const fadeDurationMs = 4000;
    const stepMs = 100;
    const steps = fadeDurationMs / stepMs;
    let step = 0;

    fadeTimer.current = setInterval(() => {
      step += 1;
      const progress = Math.min(1, step / steps);
      inactive.volume = progress;
      if (active) {
        active.volume = 1 - progress;
      }
      if (progress >= 1) {
        if (fadeTimer.current) clearInterval(fadeTimer.current);
        if (active) {
          active.pause();
          active.currentTime = 0;
        }
        setActiveSlot((prev) => (prev === 'a' ? 'b' : 'a'));
      }
    }, stepMs);
  }

  function syncPlayback(nextStatus: PlayerStatus) {
    const { active, inactive } = getRefs();
    const vol = (nextStatus.volume ?? 70) / 100;
    if (active) active.volume = vol;
    if (inactive) inactive.volume = 0;
    if (nextStatus.is_playing) {
      active?.play().catch(() => {});
    } else {
      active?.pause();
    }
  }

  function handleVideoEnd() {
    supabase
      .rpc('queue_next')
      .catch((err) => console.error('queue_next failed', err?.message || err));
  }

  if (loading) {
    return (
      <div className="w-screen h-screen bg-black flex items-center justify-center text-gray-400">
        Loading player...
      </div>
    );
  }

  return (
    <div className="relative w-screen h-screen bg-black flex items-center justify-center">
      <video
        ref={videoARef}
        className="w-full h-full object-cover absolute inset-0"
        onEnded={handleVideoEnd}
        controls={false}
        autoPlay
      />
      <video
        ref={videoBRef}
        className="w-full h-full object-cover absolute inset-0"
        onEnded={handleVideoEnd}
        controls={false}
        autoPlay
      />
      {currentMedia && (
        <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-6">
          <h2 className="text-white text-2xl font-bold">{currentMedia.title}</h2>
          {currentMedia.artist && <p className="text-gray-300 text-lg">{currentMedia.artist}</p>}
        </div>
      )}
      {!currentMedia && (
        <div className="absolute inset-0 flex items-center justify-center text-gray-500">
          Waiting for track...
        </div>
      )}
    </div>
  );
}

