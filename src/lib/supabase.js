import { createClient } from '@supabase/supabase-js';
import {
  apiUrl,
  isBackendReady,
  isSupabaseConfigured,
  supabaseAnonKey,
  supabaseUrl,
  useLocalPostgresApi,
} from './config';

if (!isBackendReady) {
  throw new Error('Backend is not configured. See src/components/SetupRequired.jsx.');
}

/** Docker deploy uses same-origin API + PostgreSQL; Netlify uses hosted Supabase. */
function resolveDockerApiUrl() {
  if (/^https?:\/\//i.test(apiUrl)) return apiUrl.replace(/\/$/, '');
  if (typeof window === 'undefined') return apiUrl;
  const path = apiUrl.startsWith('/') ? apiUrl : `/${apiUrl}`;
  return `${window.location.origin}${path}`.replace(/\/$/, '');
}
const clientUrl = useLocalPostgresApi ? resolveDockerApiUrl() : supabaseUrl;
const dockerAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';
const clientKey = useLocalPostgresApi ? dockerAnonKey || supabaseAnonKey : supabaseAnonKey;

if (!useLocalPostgresApi && !isSupabaseConfigured) {
  throw new Error('Supabase is not configured. See src/components/SetupRequired.jsx.');
}

export const supabase = createClient(clientUrl, clientKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: !useLocalPostgresApi,
  },
});
