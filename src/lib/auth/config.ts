interface AuthEnvironment {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  DASHBOARD_AUTH_ORIGIN?: string;
}

function parseOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw.trim());
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) return null;
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function getAuthConfig(env: AuthEnvironment = process.env as AuthEnvironment) {
  const url = parseOrigin(env.NEXT_PUBLIC_SUPABASE_URL);
  const siteOrigin = parseOrigin(env.DASHBOARD_AUTH_ORIGIN);
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !siteOrigin || !key) return null;
  return { url, key, siteOrigin, cookieOptions: {
    httpOnly: true,
    secure: siteOrigin.startsWith('https:'),
    sameSite: 'lax' as const,
    path: '/',
  } };
}

export function hasSessionCookie(cookies: ReadonlyArray<{ name: string }>) {
  return cookies.some(({ name }) => /^sb-.+-auth-token(?:\.\d+)?$/.test(name));
}

export function isDashboardPublicAuth(mode = process.env.DASHBOARD_AUTH_MODE) {
  return mode?.trim() === 'public';
}

export function isDashboardGoogleSignInEnabled() {
  return isDashboardPublicAuth() ||
    Boolean(process.env.DASHBOARD_AUTH_TEST_EMAILS?.split(',').some(email => email.trim()));
}
