import { StrictMode } from 'react';
import { DefaultLoadingManager } from 'three';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

// The models are asked for as /assets/…; on GitHub Pages the game lives in a subfolder.
DefaultLoadingManager.setURLModifier((url) => (url.startsWith('/assets/') ? import.meta.env.BASE_URL + url.slice(1) : url));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
