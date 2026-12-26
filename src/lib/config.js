/**
 * Runtime/backend configuration (Vite env at build time).
 * Docker stack: Express API + PostgreSQL only — no cloud Supabase URLs.
 */
export const useLocalPostgresApi = import.meta.env.VITE_USE_LOCAL_POSTGRES === 'true';

export const apiUrl = (import.meta.env.VITE_API_URL?.trim() || '/api').replace(/\/$/, '');

const SUPABASE_REQUIRED = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'];

export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
export const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

export const missingSupabaseEnv = SUPABASE_REQUIRED.filter((name) => !import.meta.env[name]?.trim());

export const isSupabaseConfigured = !useLocalPostgresApi && missingSupabaseEnv.length === 0;

/** App can boot (Netlify/Supabase or Docker postgres+API). */
export const isBackendReady = useLocalPostgresApi ? Boolean(apiUrl) : isSupabaseConfigured;
