import React from 'react';
import ReactDOM from 'react-dom/client';
import PlayerShell from './player-shell';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <PlayerShell />
  </React.StrictMode>
);

