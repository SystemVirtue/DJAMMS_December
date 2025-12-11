import React, { useEffect, useState } from 'react';

export function Settings() {
  const [libraryPath, setLibraryPath] = useState<string>('');

  useEffect(() => {
    window.electron
      .getLibraryPath()
      .then(setLibraryPath)
      .catch(() => setLibraryPath('Unavailable'));
  }, []);

  return (
    <div className="bg-gray-900 rounded-lg p-4 border border-gray-800 space-y-3">
      <h2 className="text-xl font-bold text-white">Settings</h2>
      <div className="text-gray-300">
        <p>
          Supabase URL: <code className="text-sm">{import.meta.env.VITE_SUPABASE_URL || 'not set'}</code>
        </p>
        <p>
          Library Path: <code className="text-sm break-all">{libraryPath}</code>
        </p>
      </div>
      <p className="text-gray-400 text-sm">
        Provide env vars: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_YOUTUBE_API_KEY (for search).
      </p>
    </div>
  );
}

