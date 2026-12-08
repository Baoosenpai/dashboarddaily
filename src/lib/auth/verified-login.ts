import type { SupabaseClient } from '@supabase/supabase-js';
import { canUseDashboardAccount, ensureDashboardProfile } from './profile';

export async function finishDashboardGoogleLogin(client: SupabaseClient, code: string) {
  const { error: oauthError } = await client.auth.exchangeCodeForSession(code);
  if (oauthError) return 'failed' as const;

  const { data: { user } } = await client.auth.getUser();
  if (!user || !canUseDashboardAccount(user)) {
    await client.auth.signOut({ scope: 'local' });
    return 'not-allowed' as const;
  }

  const { error: profileError } = await ensureDashboardProfile(client, user);
  // An unavailable profile table must not result in a partly provisioned user.
  if (profileError) {
    await client.auth.signOut({ scope: 'local' });
    return 'profile-unavailable' as const;
  }
  return 'success' as const;
}
