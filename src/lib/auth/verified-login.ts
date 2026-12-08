import type { SupabaseClient } from '@supabase/supabase-js';
import { provisionDashboardProfile } from './profile-writer';

export async function finishDashboardGoogleLogin(client: SupabaseClient, code: string) {
  const { error: oauthError } = await client.auth.exchangeCodeForSession(code);
  if (oauthError) return 'failed' as const;

  const result = await provisionDashboardProfile(client);
  if (result !== 'success') await client.auth.signOut({ scope: 'local' });
  return result;
}
