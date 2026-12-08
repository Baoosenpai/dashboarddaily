import { getAuthConfig, isDashboardGoogleSignInEnabled } from './config';

export const EXTENSION_ATTEMPT_COOKIE = 'dashboard-extension-attempt';

export function isExtensionAttempt(id: unknown): id is string {
  return typeof id === 'string' &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id);
}

export function extensionOrigin(id = process.env.DASHBOARD_EXTENSION_ID) {
  const clean = id?.trim();
  return clean && /^[a-p]{32}$/.test(clean) ? `chrome-extension://${clean}` : null;
}

export function getExtensionAuthConfig() {
  const auth = getAuthConfig();
  const configured = process.env.DASHBOARD_EXTENSION_IDS ?? process.env.DASHBOARD_EXTENSION_ID;
  const origins = (configured ?? '').split(',').map(id => extensionOrigin(id)).filter((origin): origin is string => origin !== null);
  return auth && origins.length && isDashboardGoogleSignInEnabled() ? { ...auth, origins } : null;
}
