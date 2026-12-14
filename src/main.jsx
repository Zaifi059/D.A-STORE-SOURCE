<<<<<<< HEAD
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { isSupabaseConfigured } from './lib/config';
import SetupRequired from './components/SetupRequired';
import './index.css';

const root = createRoot(document.getElementById('root'));
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// Check configuration before loading anything that imports Supabase, so a
// misconfigured build shows a clear message instead of a blank page.
if (!isSupabaseConfigured) {
  root.render(
    <StrictMode>
      <SetupRequired />
    </StrictMode>
  );
} else {
  import('./Root.jsx').then(({ default: Root }) => {
    root.render(
      <StrictMode>
        <Root />
      </StrictMode>
    );
  });
}
=======
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { isSupabaseConfigured } from './lib/config';
import SetupRequired from './components/SetupRequired';
import './index.css';

const root = createRoot(document.getElementById('root'));
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

// Check configuration before loading anything that imports Supabase, so a
// misconfigured build shows a clear message instead of a blank page.
if (!isSupabaseConfigured) {
  root.render(
    <StrictMode>
      <SetupRequired />
    </StrictMode>
  );
} else {
  import('./Root.jsx').then(({ default: Root }) => {
    root.render(
      <StrictMode>
        <Root />
      </StrictMode>
    );
  });
}
>>>>>>> 2d869ceb61d4e977c17f79d51a4d8d81bcba454a
