import React, { useEffect, useState } from 'react';
import { Session } from '@supabase/supabase-js';
import { supabase } from '@shared/lib/supabase';
import { Auth } from './components/Auth';
import { Queue } from './components/Queue';
import { YouTubeSearch } from './components/YouTubeSearch';
import { Playlists } from './components/Playlists';
import { Settings } from './components/Settings';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'queue' | 'search' | 'playlists' | 'settings'>('queue');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setLoading(false);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 text-white flex items-center justify-center">
        <div className="text-gray-400">Loading session...</div>
      </div>
    );
  }

  if (!session) {
    return <Auth />;
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <header className="border-b border-gray-800 bg-gray-950 px-6 py-4 flex justify-between items-center">
        <div>
          <h1 className="text-xl font-bold">DJAMMS Admin</h1>
          <p className="text-sm text-gray-400">MVP dashboard</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-gray-400">{session.user.email}</span>
          <button
            onClick={() => supabase.auth.signOut()}
            className="px-3 py-1 rounded bg-gray-800 hover:bg-gray-700 text-sm border border-gray-700"
          >
            Sign out
          </button>
        </div>
      </header>
      <main className="p-6 space-y-4">
        <div className="flex gap-2 mb-2">
          {[
            { key: 'queue', label: 'Queue' },
            { key: 'search', label: 'YouTube' },
            { key: 'playlists', label: 'Playlists' },
            { key: 'settings', label: 'Settings' }
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key as typeof tab)}
              className={`px-3 py-2 rounded border ${
                tab === t.key ? 'bg-blue-600 border-blue-500' : 'bg-gray-800 border-gray-700'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'queue' && <Queue />}
        {tab === 'search' && <YouTubeSearch />}
        {tab === 'playlists' && <Playlists />}
        {tab === 'settings' && <Settings />}
      </main>
    </div>
  );
}

