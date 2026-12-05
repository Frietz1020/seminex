import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type SupabaseMode = 'supabase' | 'misconfigured';

function publicConfig(): { url: string; key: string } {
  return {
    url: import.meta.env.VITE_SUPABASE_URL?.trim() ?? '',
    key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '',
  };
}

function isValidSupabaseUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isPrivilegedKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  const parts = key.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1]!.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded)) as { role?: unknown };
    return payload.role === 'service_role';
  } catch {
    return false;
  }
}

export function getSupabaseMode(): SupabaseMode {
  const { url, key } = publicConfig();
  if (!url || !key || !isValidSupabaseUrl(url) || isPrivilegedKey(key)) {
    return 'misconfigured';
  }
  return 'supabase';
}

let client: SupabaseClient | null = null;

/** Creates one browser client from public project values; no privileged key is accepted. */
export function getSupabaseClient(): SupabaseClient | null {
  const { url, key } = publicConfig();
  if (getSupabaseMode() !== 'supabase') return null;
  client ??= createClient(url, key, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      persistSession: true,
    },
  });
  return client;
}

/** Notifies app session state after cross-tab Auth changes and token refreshes. */
export function subscribeAuthState(listener: () => void): () => void {
  const supabase = getSupabaseClient();
  if (!supabase) return () => undefined;
  const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
    if (event === 'INITIAL_SESSION') return;
    window.setTimeout(listener, 0);
  });
  return () => subscription.unsubscribe();
}
