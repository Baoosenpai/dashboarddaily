import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getAuthConfig, hasSessionCookie } from './config';

export async function createDashboardAuth(writable: boolean) {
  const config = getAuthConfig();
  if (!config) return null;

  const jar = await cookies();
  const client = createServerClient(config.url, config.key, {
    cookieOptions: config.cookieOptions,
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (updates) => {
        // The proxy refreshes cookies before rendering the homepage.
        if (writable) {
          for (const { name, value, options } of updates) jar.set(name, value, options);
        }
      },
    },
  });

  return { client, config };
}

export async function hasDashboardSession() {
  return hasSessionCookie((await cookies()).getAll());
}
