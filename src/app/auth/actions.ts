'use server';

import { redirect } from 'next/navigation';
import { isDashboardGoogleSignInEnabled } from '@/lib/auth/config';
import { createDashboardAuth } from '@/lib/auth/server';

export async function signInWithGoogle() {
  const auth = await createDashboardAuth(true);
  if (!auth || !isDashboardGoogleSignInEnabled()) redirect('/?auth=unavailable');

  const { data, error } = await auth.client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: new URL('/auth/callback', auth.config.siteOrigin).href },
  });
  if (error || !data.url) redirect('/?auth=failed');
  redirect(data.url);
}

export async function signOutDashboard() {
  const auth = await createDashboardAuth(true);
  if (!auth) redirect('/');
  const { error } = await auth.client.auth.signOut({ scope: 'local' });
  redirect(error ? '/?auth=signout-failed' : '/');
}
