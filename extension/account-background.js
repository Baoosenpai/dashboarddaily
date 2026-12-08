/* global chrome */
(() => {
  const origin = 'https://dashboarddaily.vercel.app';
  const key = 'dashboardAccountLoginAttempt';
  const panel = chrome.runtime.getURL('sidepanel.html');
  const maxAge = 10 * 60 * 1000;
  let opening = false;
  let checking = false;
  let lastResult = null;

  function request(intent) {
    return fetch(new URL('/api/extension/session', origin), {
      method: 'POST', credentials: 'include', cache: 'no-store',
      headers: { 'X-Dashboard-Intent': intent },
      signal: AbortSignal.timeout(8000),
    });
  }

  async function readSession() {
    try {
      const response = await request('session');
      if (!response.ok) return {
        available: false, account: null,
        checkFailed: response.status === 429 || response.status >= 500,
      };
      const data = await response.json();
      if (data?.available !== true || !(data.account === null || typeof data.account?.name === 'string')) {
        return { available: false, account: null, checkFailed: true };
      }
      const account = data.account;
      return { available: true, account: account
        ? { name: account.name.slice(0, 100), avatarUrl: account.avatarUrl } : null };
    } catch {
      return { available: false, account: null, checkFailed: true };
    }
  }

  async function readPending() {
    const pending = (await chrome.storage.session.get(key))[key];
    if (!pending || Date.now() - pending.startedAt > maxAge) return null;
    return pending;
  }

  async function startLogin() {
    if (opening) return { ok: false, reason: 'pending' };
    opening = true;
    try {
      const previous = await readPending();
      if (previous) {
        try { await chrome.tabs.update(previous.tabId, { active: true }); return { ok: true }; }
        catch { /* A closed tab does not prevent restart. */ }
      }
      const session = await readSession();
      if (!session.available) return { ok: false, reason: session.checkFailed ? 'network' : 'not-configured' };
      if (session.account) return { ok: true, alreadySignedIn: true };
      const attempt = crypto.randomUUID();
      const destination = new URL('/auth/extension/start', origin);
      destination.searchParams.set('attempt', attempt);
      const tab = await chrome.tabs.create({ url: destination.href, active: true });
      if (typeof tab.id !== 'number') return { ok: false, reason: 'network' };
      lastResult = null;
      await chrome.storage.session.set({ [key]: { tabId: tab.id, attempt, startedAt: Date.now() } });
      return { ok: true };
    } catch {
      return { ok: false, reason: 'network' };
    } finally { opening = false; }
  }

  function parseFinish(value, attempt) {
    if (!value) return null;
    try {
      const url = new URL(value);
      if (url.origin !== origin || url.pathname !== '/auth/extension/done' ||
          url.searchParams.get('attempt') !== attempt) return null;
      const result = url.searchParams.get('result');
      return ['success', 'not-allowed', 'profile-unavailable', 'failed'].includes(result) ? result : null;
    } catch { return null; }
  }

  async function finishTab(tabId, value) {
    if (checking) return;
    checking = true;
    try {
      const pending = await readPending();
      if (!pending || pending.tabId !== tabId) return;
      const result = parseFinish(value, pending.attempt);
      if (!result) return;
      if (result !== 'success') {
        lastResult = result;
        await chrome.storage.session.remove(key);
        return;
      }
      const session = await readSession();
      const current = await readPending();
      if (!current || current.attempt !== pending.attempt) return;
      if (session.checkFailed) return; // Keep the attempt so a later status refresh can finish it.
      await chrome.storage.session.remove(key);
      if (!session.account) {
        lastResult = 'session-unavailable';
        return; // Keep the successful web tab available to the user.
      }
      lastResult = 'success';
      try { await chrome.tabs.remove(tabId); } catch { /* User already closed the exact tab. */ }
    } catch { lastResult = 'network'; }
    finally { checking = false; }
  }

  chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (change.url) void finishTab(tabId, change.url);
  });

  chrome.tabs.onRemoved.addListener(tabId => {
    void (async () => {
      const pending = await readPending();
      if (pending?.tabId === tabId) {
        await chrome.storage.session.remove(key);
        lastResult = 'cancelled';
      }
    })().catch(() => {});
  });

  async function handle(type) {
    if (type === 'account-login') return startLogin();
    if (type === 'account-logout') {
      try {
        const response = await request('sign-out');
        if (response.ok) lastResult = null;
        return { ok: response.ok };
      } catch { return { ok: false }; }
    }
    const pending = await readPending();
    if (pending) {
      try {
        const tab = await chrome.tabs.get(pending.tabId);
        await finishTab(pending.tabId, tab.url);
      } catch {
        await chrome.storage.session.remove(key);
        lastResult = 'cancelled';
      }
    }
    return { ...await readSession(), pending: Boolean(await readPending()), result: lastResult };
  }

  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id || sender.url !== panel ||
        !['account-status', 'account-login', 'account-logout'].includes(message?.type)) return false;
    void handle(message.type).then(reply, () => reply({ ok: false, unavailable: true, checkFailed: true }));
    return true;
  });
})();
