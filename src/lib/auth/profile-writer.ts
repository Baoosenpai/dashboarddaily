import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getAuthConfig } from './config';
import { canUseDashboardAccount, presentDashboardAccount } from './profile';

// Only the OAuth callbacks invoke this writer. Accept a session, never a user ID
// or editable profile payload. The service client must not inherit user cookies.
export async function provisionDashboardProfile(session: SupabaseClient) {
  try {
    const { data: { user }, error } = await session.auth.getUser();
    if (error) return 'failed' as const;
    if (!user || !canUseDashboardAccount(user)) return 'not-allowed' as const;

    const config = getAuthConfig();
    const secret = process.env.SUPABASE_SECRET_KEY?.trim();
    if (!config || !secret) return 'profile-unavailable' as const;
    const writer = createClient(config.url, secret, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { name, avatarUrl } = presentDashboardAccount(user);
    const { error: writeError } = await writer.from('dashboard_user_profiles').upsert(
      { user_id: user.id, display_name: name, avatar_url: avatarUrl },
      { onConflict: 'user_id', ignoreDuplicates: true },
    );
    return writeError ? 'profile-unavailable' as const : 'success' as const;
  } catch {
    // Never return database/credential details or fall back to a user JWT.
    return 'profile-unavailable' as const;
  }
}
