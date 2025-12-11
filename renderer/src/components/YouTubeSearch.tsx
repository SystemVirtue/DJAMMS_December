import React, { useEffect, useMemo, useState } from 'react';
import { Search, Download, Plus } from 'lucide-react';
import { supabase } from '@shared/lib/supabase';

interface SearchResult {
  youtube_id: string;
  title: string;
  artist: string;
  thumbnail_url: string;
  duration_sec: number;
}

export function YouTubeSearch() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState<Set<string>>(new Set());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [validating, setValidating] = useState<boolean>(false);
  const apiKeys = useMemo(() => {
    const keys: string[] = [];
    // Gather numbered keys first
    Object.entries(import.meta.env)
      .filter(([k]) => k.startsWith('VITE_YOUTUBE_API_KEY_'))
      .sort(([a], [b]) => a.localeCompare(b))
      .forEach(([, v]) => {
        if (v) keys.push(v as string);
      });
    // Fallback single key
    if (import.meta.env.VITE_YOUTUBE_API_KEY) {
      keys.push(import.meta.env.VITE_YOUTUBE_API_KEY as string);
    }
    return keys;
  }, []);

  useEffect(() => {
    async function validateKeys() {
      if (!apiKeys.length) {
        setErrorMsg('Missing YouTube API key(s). Add VITE_YOUTUBE_API_KEY or VITE_YOUTUBE_API_KEY_1..N in .env.local.');
        return;
      }
      setValidating(true);
      setErrorMsg(null);
      for (const key of apiKeys) {
        try {
          const url =
            `https://www.googleapis.com/youtube/v3/search?` +
            new URLSearchParams({
              part: 'snippet',
              q: 'djammstest',
              type: 'video',
              maxResults: '1',
              key
            });
          const response = await fetch(url);
          if (response.ok) {
            setActiveKey(key);
            setValidating(false);
            return;
          }
        } catch {
          // continue to next key
        }
      }
      setValidating(false);
      setActiveKey(null);
      setErrorMsg('All YouTube API keys failed validation. Update .env.local with a valid key.');
    }
    validateKeys();
  }, [apiKeys]);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    if (!apiKeys.length || !activeKey) {
      setErrorMsg('No valid YouTube API key. Check .env.local.');
      return;
    }
    if (validating) {
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const url =
        `https://www.googleapis.com/youtube/v3/search?` +
        new URLSearchParams({
          part: 'snippet',
          q: query,
          type: 'video',
          maxResults: '20',
          key: activeKey
        });
      const response = await fetch(url);
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`YouTube search failed (${response.status}): ${text || 'bad request'}`);
      }
      const data = await response.json();
      const items = Array.isArray(data.items) ? data.items : [];
      const mapped: SearchResult[] = items.map((item: any) => ({
        youtube_id: item.id?.videoId,
        title: item.snippet?.title ?? 'Untitled',
        artist: item.snippet?.channelTitle ?? 'Unknown',
        thumbnail_url: item.snippet?.thumbnails?.medium?.url ?? '',
        duration_sec: 0
      }));
      setResults(mapped);
      setErrorMsg(null);
    } catch (err) {
      console.error('Search failed:', err);
      setErrorMsg((err as Error).message || 'Search failed. Check API keys and quota.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDownload(youtubeId: string) {
    setDownloading((prev) => new Set(prev).add(youtubeId));
    try {
      await window.electron.youtube.download(youtubeId);
      // ensure latest info in UI
      await supabase
        .from('media_items')
        .update({ is_available: true })
        .eq('youtube_id', youtubeId);
      alert('Download complete');
    } catch (err) {
      console.error('Download failed:', err);
      alert('Download failed. Check logs.');
    } finally {
      setDownloading((prev) => {
        const next = new Set(prev);
        next.delete(youtubeId);
        return next;
      });
    }
  }

  async function handleAddToQueue(youtubeId: string) {
    const { data: existingMedia } = await supabase
      .from('media_items')
      .select('id')
      .eq('youtube_id', youtubeId)
      .eq('is_available', true)
      .single();
    if (existingMedia) {
      await supabase.rpc('queue_add', { p_media_id: existingMedia.id });
    } else {
      alert('Download this video first');
    }
  }

  return (
    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800">
      <h2 className="text-xl font-bold text-white mb-3">YouTube Search</h2>
      {validating && <div className="mb-3 text-sm text-blue-200 bg-blue-900/30 border border-blue-700 rounded p-2">Validating API keys...</div>}
      {errorMsg && <div className="mb-3 text-sm text-red-300 bg-red-900/40 border border-red-700 rounded p-2">{errorMsg}</div>}
      <form onSubmit={handleSearch} className="mb-4">
        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search YouTube..."
            className="flex-1 px-4 py-2 bg-gray-800 text-white rounded border border-gray-700"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded flex items-center gap-2"
          >
            <Search className="w-5 h-5" />
            Search
          </button>
        </div>
      </form>
      {loading && <div className="text-gray-400 mb-2">Searching...</div>}
      <div className="space-y-2">
        {results.map((result) => (
          <div
            key={result.youtube_id}
            className="flex items-center gap-3 p-3 bg-gray-800 rounded hover:bg-gray-700"
          >
            <img src={result.thumbnail_url} alt="" className="w-24 h-16 object-cover rounded" />
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-white truncate">{result.title}</div>
              <div className="text-sm text-gray-400 truncate">{result.artist}</div>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => handleDownload(result.youtube_id)}
                disabled={downloading.has(result.youtube_id)}
                className="p-2 bg-green-600 hover:bg-green-700 text-white rounded disabled:opacity-50"
                title="Download"
              >
                <Download className="w-5 h-5" />
              </button>
              <button
                onClick={() => handleAddToQueue(result.youtube_id)}
                className="p-2 bg-blue-600 hover:bg-blue-700 text-white rounded"
                title="Add to Queue"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

