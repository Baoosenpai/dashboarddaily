// @vitest-environment node
import fs from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const worker = fs.readFileSync('extension/account-background.js', 'utf8');
const origin = 'https://dashboarddaily.vercel.app';
const extensionId = 'a'.repeat(32);
const panel = `chrome-extension://${extensionId}/sidepanel.html`;

function harness() {
  const store: Record<string, unknown> = {};
  let callback: ((tabId: number, event: { url?: string }) => void) | undefined;
  let listener: ((msg: { type: string }, from: { id: string; url: string },
    reply: (data: unknown) => void) => boolean) | undefined;
  const tab = { id: 14, url: origin };
  const open = vi.fn(async ({ url }: { url: string }) => { tab.url = url; return tab; });
  const close = vi.fn(async (_id: number) => {});
  let signedIn = false;
  let unavailable = false;
  vm.runInNewContext(worker, {
    URL, AbortSignal, crypto,
    fetch: vi.fn(async (_url: URL, options: { headers: Record<string, string> }) => {
      if (unavailable) return { ok: false, status: 503 };
      if (options.headers['X-Dashboard-Intent'] === 'sign-out') signedIn = false;
      return { ok: true, json: async () => ({ available: true, account: signedIn ? { name: 'Test User' } : null }) };
    }),
    chrome: {
      storage: { session: {
        get: async () => store,
        set: async (value: Record<string, unknown>) => Object.assign(store, value),
        remove: async (key: string) => { delete store[key]; },
      } },
      runtime: {
        id: extensionId, getURL: () => panel,
        onMessage: { addListener: (fn: typeof listener) => { listener = fn; } },
      },
      tabs: {
        get: async () => tab, create: open, update: vi.fn(), remove: close,
        onUpdated: { addListener: (fn: typeof callback) => { callback = fn; } },
        onRemoved: { addListener: vi.fn() },
      },
    },
  });
  function send(type: string) {
    return new Promise(resolve => {
      expect(listener?.({ type }, { id: extensionId, url: panel }, resolve)).toBe(true);
    });
  }
  function finishUrl(result = 'success') {
    const start = new URL(tab.url);
    const done = new URL('/auth/extension/done', origin);
    done.searchParams.set('attempt', start.searchParams.get('attempt')!);
    done.searchParams.set('result', result);
    return done.href;
  }
  return {
    close, open, send, finishUrl, signedIn: () => { signedIn = true; },
    event: (id: number, url: string) => {
      if (id === tab.id) tab.url = url;
      callback?.(id, { url });
    },
    setUnavailable: (value: boolean) => { unavailable = value; },
  };
}

describe('native login tab lifecycle', () => {
  it('opens a new tab and closes exactly that tab after verified login', async () => {
    const h = harness();
    await expect(h.send('account-login')).resolves.toEqual({ ok: true });
    expect(h.open).toHaveBeenCalledTimes(1);
    const done = h.finishUrl();
    h.signedIn();
    h.event(99, done);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(h.close).not.toHaveBeenCalled();
    h.event(14, done);
    await vi.waitFor(() => expect(h.close).toHaveBeenCalledExactlyOnceWith(14));
  });

  it('keeps the pending login through a transient outage and closes the tab after recovery', async () => {
    const h = harness();
    await h.send('account-login');
    h.signedIn();
    h.setUnavailable(true);
    h.event(14, h.finishUrl());
    await expect(h.send('account-status')).resolves.toMatchObject({
      pending: true, checkFailed: true, account: null,
    });
    expect(h.close).not.toHaveBeenCalled();

    h.setUnavailable(false);
    await expect(h.send('account-status')).resolves.toMatchObject({
      pending: false, account: { name: 'Test User' }, result: 'success',
    });
    expect(h.close).toHaveBeenCalledExactlyOnceWith(14);
  });

  it('keeps the login tab available if the shared session cannot be read', async () => {
    const h = harness();
    await h.send('account-login');
    h.event(14, h.finishUrl());
    await vi.waitFor(async () => {
      await expect(h.send('account-status')).resolves.toMatchObject({
        pending: false, account: null, result: 'session-unavailable',
      });
    });
    expect(h.close).not.toHaveBeenCalled();
  });
});
