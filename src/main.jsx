import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { isBackendReady } from './lib/config';
import SetupRequired from './components/SetupRequired';
import './index.css';

const root = createRoot(document.getElementById('root'));
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// Check configuration before loading anything that imports Supabase, so a
// misconfigured build shows a clear message instead of a blank page.
if (!isBackendReady) {
  root.render(
    <StrictMode>
      <SetupRequired />
    </StrictMode>
  );
} else {
  import('./Root.jsx')
    .then(({ default: Root }) => {
      root.render(
        <StrictMode>
          <Root />
        </StrictMode>
      );
    })
    .catch((err) => {
      console.error('Failed to boot storefront:', err);
      root.render(
        <StrictMode>
          <SetupRequired />
        </StrictMode>
      );
    });
}
