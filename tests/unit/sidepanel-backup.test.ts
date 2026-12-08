import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseDashboardImport, serializeDashboardExport } from '@/lib/domain/export-import';
import { DashboardSizeError, MAX_DASHBOARD_DOCUMENT_BYTES as LIMIT } from '@/lib/domain/dashboard-size';
import { createDashboardFromTemplate } from '@/lib/domain/templates';
import { validateWidgetConfig } from '@/lib/registry/widget-registry';
import { DashboardDocumentSchema, MAX_WALLPAPER_STORAGE_CHARS } from '@/lib/schemas/dashboard';
import { createExtensionStorageRepository } from '@/lib/storage/extension-storage-adapter';
import { DASHBOARD_STORAGE_KEY as KEY } from '@/lib/storage/local-storage-adapter';

const script = readFileSync('extension/sidepanel.js', 'utf8');
const dashboard = 'https://dashboard.example';
const ext = 'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const pendingKey = 'vn_dashboard_extension_pending_v1';
const bytes = (s: string) => new TextEncoder().encode(s).byteLength;

function profile() {
  const map = new Map<string, string>();
  const storage = {
    get: vi.fn(async (k: string) => ({ [k]: map.get(k) })),
    set: vi.fn(async (values: Record<string, string>) => {
      for (const [k, v] of Object.entries(values)) map.set(k, v);
    }),
  };
  function open(mute = false) {
    let handle!: (e: object) => void;
    const parent = {
      postMessage(data: object) {
        if (!mute) handle({ data, origin: dashboard, source: frame.contentWindow });
      },
    } as unknown as Window;
    const reply = vi.fn((data: object) => {
      window.dispatchEvent(new MessageEvent('message', { origin: ext, source: parent, data }));
    });
    const frame = { contentWindow: { postMessage: reply }, addEventListener: vi.fn() };
    const node = { addEventListener: vi.fn(), dataset: {} };
    // Execute the shipped unbundled listener; only browser I/O is substituted.
    runInNewContext(script, {
      chrome: { storage: { local: storage } }, DASHBOARD_EMBED_URL: dashboard + '/embed',
      URL, TextEncoder, navigator: { onLine: false },
      document: { getElementById: (id: string) => id === 'hud-frame' ? frame : node },
      window: { addEventListener: (type: string, fn: typeof handle) => { if (type === 'message') handle = fn; } },
    });
    return { repo: createExtensionStorageRepository({
      isIframe: () => true, getParentWindow: () => parent, timeoutMs: 100,
    }), handle, reply, frame, parent };
  }
  return { map, storage, open };
}

function small() {
  return DashboardDocumentSchema.parse({
    id: 'd', schemaVersion: 1, name: 'Bảng', hasCompletedOnboarding: true,
    updatedAt: '2026-12-08T00:00:00.000Z', layouts: {}, widgets: {},
  });
}

describe('backup → parser → Side Panel handler → chrome.storage.local → reopen', () => {
  beforeEach(() => window.localStorage.clear());

  it('imports a small backup and one with both maximum images and a full year of Focus history', async () => {
    const orig = createDashboardFromTemplate('it-life');
    const widget = Object.values(orig.widgets).find(w => w.type === 'personal-metrics')!;
    const prefix = 'data:image/png;base64,';
    const image = prefix + 'A'.repeat(MAX_WALLPAPER_STORAGE_CHARS - prefix.length);
    widget.config.dailyHistory = Object.fromEntries(Array.from({ length: 365 }, (_, i) => {
      const date = new Date(Date.UTC(2025, 0, i + 1)).toISOString();
      const sessions = Array.from({ length: 8 }, (_, j) => ({
        id: 'focus-' + j, label: 'Ôn tập lập trình '.repeat(3), minutes: 25, completedAt: date,
      }));
      return [date.slice(0, 10), { sessions, deepWorkMinutes: 200 }];
    }));
    const large = DashboardDocumentSchema.parse({
      ...orig, appearance: { customWallpaperDataUrl: image, customFrameDataUrl: image },
      hasCompletedOnboarding: true,
    });
    expect(JSON.stringify(large).length).toBeGreaterThan(1_048_576);
    for (const doc of [small(), large]) {
      const { map, open } = profile();
      const result = parseDashboardImport(serializeDashboardExport(doc), validateWidgetConfig);
      if (!result.ok) throw new Error(result.error);
      await open().repo.saveDocument(result.document);
      expect(JSON.parse(map.get(KEY)!)).toEqual(doc);
      expect(window.localStorage.getItem(pendingKey)).toBeNull();
      expect((await open().repo.loadDocument()).document).toEqual(doc);
    }
  });

  it('counts UTF-8 bytes, accepts exactly the cap, refuses one extra byte and leaves the last good write intact', async () => {
    const { map, open } = profile();
    const { repo, parent, reply } = open();
    const doc = small();
    const room = LIMIT - bytes(JSON.stringify(doc));
    doc.id += '界'.repeat(Math.floor(room / 3)) + 'x'.repeat(room % 3);
    const raw = JSON.stringify(doc);
    expect(bytes(raw)).toBe(LIMIT);
    expect(serializeDashboardExport(doc)).toBe(raw); // Even the envelope would exceed the import cap.
    const parsed = parseDashboardImport(raw, validateWidgetConfig);
    if (!parsed.ok) throw new Error(parsed.error);
    await repo.saveDocument(parsed.document);
    expect(map.get(KEY)).toBe(raw);
    const tooLarge = { ...doc, id: doc.id + 'x' };
    expect(parseDashboardImport(JSON.stringify(tooLarge), validateWidgetConfig).ok).toBe(false);
    await expect(repo.saveDocument(tooLarge)).rejects.toThrow(DashboardSizeError);
    // Independent boundary check at the actual extension's receiver.
    parent.postMessage({ type: 'HUD_STORAGE_SET', requestId: 'over', key: KEY, value: JSON.stringify(tooLarge) }, '*');
    expect(reply).toHaveBeenLastCalledWith(expect.objectContaining({ error: 'PAYLOAD_TOO_LARGE' }), dashboard);
    expect(map.get(KEY)).toBe(raw);
    expect(window.localStorage.getItem(pendingKey)).toBeNull();
  });

  it('rejects an under-limit input when defaults make its normalized document exceed the cap', () => {
    const doc = { ...small(), appearance: {}, layouts: {}, updatedAt: '' };
    const room = LIMIT - bytes(JSON.stringify(doc));
    doc.id += 'x'.repeat(room);
    expect(parseDashboardImport(JSON.stringify(doc), validateWidgetConfig)).toMatchObject({ ok: false, error: expect.stringContaining('chuẩn hóa') });
  });

  it('keeps a timeout pending and replays it into the real handler on reopen', async () => {
    const { map, open } = profile();
    const doc = small();
    await expect(open(true).repo.saveDocument(doc)).resolves.toBe('pending');
    expect(map.has(KEY)).toBe(false);
    expect(window.localStorage.getItem(pendingKey)).toBe(JSON.stringify(doc));
    expect((await open().repo.loadDocument()).document).toEqual(doc);
    expect(window.localStorage.getItem(pendingKey)).toBeNull();
    expect(map.get(KEY)).toBe(JSON.stringify(doc));
  });

  it('surfaces a permanent refusal from an older panel and stops replay until the next edit', async () => {
    const { map, open } = profile();
    const { repo, parent } = open();
    vi.spyOn(parent, 'postMessage').mockImplementation((data: { requestId: string }) => {
      window.dispatchEvent(new MessageEvent('message', {
        source: parent, origin: ext, data: {
          type: 'HUD_STORAGE_RESULT', requestId: data.requestId, ok: false, error: 'INVALID_PAYLOAD',
        },
      }));
    });
    const doc = small();
    await expect(repo.saveDocument(doc)).rejects.toThrow('cập nhật extension');
    const reopened = open();
    const sent = vi.spyOn(reopened.parent, 'postMessage');
    expect(await reopened.repo.loadDocument()).toMatchObject({ document: doc, notice: expect.stringContaining('cập nhật extension') });
    expect(sent).not.toHaveBeenCalled();
    const edited = { ...doc, name: 'Đã sửa' };
    await reopened.repo.saveDocument(edited);
    expect(JSON.parse(map.get(KEY)!)).toEqual(edited);
    expect(window.localStorage.getItem(pendingKey)).toBeNull();
  });

  it('preserves a legacy oversize pending copy for editing without endlessly retrying it', async () => {
    const { storage, open } = profile();
    const doc = { ...small(), id: 'à'.repeat(LIMIT / 2) };
    window.localStorage.setItem(pendingKey, JSON.stringify(doc));
    for (let i = 0; i < 2; i++) {
      const loaded = await open().repo.loadDocument();
      expect(loaded.document.id).toBe(doc.id);
      expect(loaded.notice).toContain('2 MiB');
    }
    expect(storage.set).not.toHaveBeenCalled();
    expect(window.localStorage.getItem(pendingKey)).not.toBeNull();
    await open().repo.saveDocument(small());
    expect(window.localStorage.getItem(pendingKey)).toBeNull();
  });
});
