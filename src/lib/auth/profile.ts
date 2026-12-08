import type { SupabaseClient, User } from '@supabase/supabase-js';
import { isDashboardPublicAuth } from './config';

export function googleAvatar(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 500) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !/^lh[0-9]+\.googleusercontent\.com$/.test(url.hostname) ||
      url.username || url.password || url.port) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function canUseDashboardAccount(user: User | null, pilot = process.env.DASHBOARD_AUTH_TEST_EMAILS) {
  if (!user || !user.email?.trim() || !user.email_confirmed_at) return false;
  if (isDashboardPublicAuth()) {
    // Only trust provider information from Supabase Auth, not editable user metadata.
    const providers: unknown = user.app_metadata.providers;
    return user.app_metadata.provider === 'google' ||
      (Array.isArray(providers) && providers.includes('google'));
  }
  if (!pilot?.trim()) return false;
  const emails = new Set(pilot.split(',').map(email => email.trim().toLowerCase()).filter(Boolean));
  return emails.has(user.email.trim().toLowerCase());
}

export function presentDashboardAccount(user: User) {
  const meta = user.user_metadata;
  const name = meta?.full_name ?? meta?.name;
  return {
    name: typeof name === 'string' ? name.trim().slice(0, 100) : '',
    avatarUrl: googleAvatar(meta?.avatar_url ?? meta?.picture),
  };
}

export async function ensureDashboardProfile(client: SupabaseClient, user: User) {
  const { name, avatarUrl } = presentDashboardAccount(user);
  // Insert only when a profile is missing. This does not touch Auth records or local Dashboard data.
  return client.from('dashboard_user_profiles').upsert(
    { user_id: user.id, display_name: name, avatar_url: avatarUrl },
    { onConflict: 'user_id', ignoreDuplicates: true },
  );
}
