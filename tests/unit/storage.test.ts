import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDashboardFromTemplate } from '@/lib/domain/templates';
import { resolveDashboardAppearance } from '@/lib/hud/appearance';
import {
  EXTENSION_BRIDGE_TIMEOUT_MS,
  createExtensionStorageRepository,
  isTrustedExtensionParentOrigin,
} from '@/lib/storage/extension-storage-adapter';
import {
  DASHBOARD_CORRUPTED_BACKUP_KEY,
  DASHBOARD_STORAGE_KEY,
  localDashboardRepository,
} from '@/lib/storage/local-storage-adapter';

describe('localDashboardRepository (localStorage persistence & corruption recovery)', () => {
  beforeEach(async () => {
    window.localStorage.clear();
  });

  it('seeds default template with hasCompletedOnboarding=false on first load and excludes pc-price-tracker', async () => {
    const loaded = await localDashboardRepository.loadDocument();
    expect(loaded.recoveredFromCorruption).toBeUndefined();
    expect(loaded.document.id).toBe('tpl-it-life');
    expect(loaded.document.hasCompletedOnboarding).toBe(false);
    expect(
      Object.values(loaded.document.widgets).some(
        (w) => w.type === 'pc-price-tracker',
      ),
    ).toBe(false);
    expect(window.localStorage.getItem(DASHBOARD_STORAGE_KEY)).not.toBeNull();
  });

  it('treats legacy stored documents without hasCompletedOnboarding as onboarded (true)', async () => {
    const legacyDoc = createDashboardFromTemplate('student-study');
    expect(legacyDoc.hasCompletedOnboarding).toBeUndefined();
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(legacyDoc));

    const loaded = await localDashboardRepository.loadDocument();
    expect(loaded.recoveredFromCorruption).toBeUndefined();
    expect(loaded.document.hasCompletedOnboarding).toBe(true);
  });

  it('saves and loads updated dashboard documents', async () => {
    const studentDoc = createDashboardFromTemplate('student-study');
    studentDoc.name = 'Lịch học HK1';
    await localDashboardRepository.saveDocument(studentDoc);

    const loaded = await localDashboardRepository.loadDocument();
    expect(loaded.recoveredFromCorruption).toBeUndefined();
    expect(loaded.document.name).toBe('Lịch học HK1');
    expect(loaded.document.id).toBe('tpl-student-study');
  });

  it('backs up corrupted JSON to vn_dashboard_corrupted_backup and recovers default template', async () => {
    const brokenRaw = '{"schemaVersion":1, broken-json';
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, brokenRaw);

    const loaded = await localDashboardRepository.loadDocument();
    expect(loaded.recoveredFromCorruption).toBe(true);
    expect(loaded.notice).toBeTruthy();
    expect(loaded.document.id).toBe('tpl-it-life');
    expect(window.localStorage.getItem(DASHBOARD_CORRUPTED_BACKUP_KEY)).toBe(
      brokenRaw,
    );
  });

  it('backs up schema-invalid dashboard JSON and recovers cleanly', async () => {
    const invalidSchemaRaw = JSON.stringify({
      schemaVersion: 99,
      id: 'bad',
      name: 'Invalid',
    });
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, invalidSchemaRaw);

    const loaded = await localDashboardRepository.loadDocument();
    expect(loaded.recoveredFromCorruption).toBe(true);
    expect(window.localStorage.getItem(DASHBOARD_CORRUPTED_BACKUP_KEY)).toBe(
      invalidSchemaRaw,
    );
  });

  it('resets to requested template and clears all stored keys', async () => {
    const resetDoc = await localDashboardRepository.resetToTemplate('student-study');
    expect(resetDoc.id).toBe('tpl-student-study');

    await localDashboardRepository.clearAll();
    expect(window.localStorage.getItem(DASHBOARD_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(DASHBOARD_CORRUPTED_BACKUP_KEY)).toBeNull();
  });

  it('migrates early v1 localStorage schema cleanly without re-triggering Onboarding and fills new glass defaults', async () => {
    const legacyV1Doc = {
      schemaVersion: 1,
      id: 'tpl-student-study',
      name: 'Bản v1 cũ',
      updatedAt: '2026-10-01T00:00:00.000Z',
      // Không có appearance, hasCompletedOnboarding, frameId, ambientEffect, cupVolumeMl
      layouts: { lg: [], md: [], sm: [], xs: [], xxs: [] },
      widgets: {
        'w-exam-1': {
          instanceId: 'w-exam-1',
          type: 'exam-countdown',
          title: 'Lịch thi THPT',
          config: {
            exams: [
              {
                id: 'legacy-exam-1',
                title: 'Kỳ thi Đánh giá năng lực',
                targetIso: '2027-03-15T08:00:00+07:00',
              },
            ],
          },
        },
        'w-metrics-1': {
          instanceId: 'w-metrics-1',
          type: 'personal-metrics',
          title: 'Chỉ số cá nhân',
          config: {
            metrics: [
              {
                id: 'water-ml',
                name: 'Uống nước',
                value: 750,
                target: 2000,
                unit: 'ml',
                step: 250,
                history: [],
              },
            ],
          },
        },
      },
    };

    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(legacyV1Doc));
    const loaded = await localDashboardRepository.loadDocument();

    expect(loaded.recoveredFromCorruption).toBeUndefined();
    expect(loaded.document.hasCompletedOnboarding).toBe(true);
    expect(loaded.document.widgets['w-exam-1']).toEqual(legacyV1Doc.widgets['w-exam-1']);
    expect(loaded.document.widgets['w-metrics-1']).toEqual(
      legacyV1Doc.widgets['w-metrics-1'],
    );

    const appearance = resolveDashboardAppearance(loaded.document);
    expect(appearance.glassAlpha).toBe(0.45);
    expect(appearance.glassBlur).toBe(8);
    expect(appearance.wallpaperScrim).toBe(0.2);
    expect(appearance.frameId).toBe('none');
    expect(appearance.ambientEffect).toBe('none');
  });

  it('safely quarantines type-corrupted fields (glassAlpha: "abc", > 3 stock symbols) and __proto__ keys without crashing', async () => {
    const base = createDashboardFromTemplate('it-life');

    // 1. Sai kiểu glassAlpha: "abc"
    window.localStorage.setItem(
      DASHBOARD_STORAGE_KEY,
      JSON.stringify({
        ...base,
        hasCompletedOnboarding: true,
        appearance: { glassAlpha: 'abc' },
      }),
    );
    const badAlphaRes = await localDashboardRepository.loadDocument();
    expect(badAlphaRes.recoveredFromCorruption).toBe(true);
    expect(
      window.localStorage.getItem(DASHBOARD_CORRUPTED_BACKUP_KEY),
    ).toContain('"abc"');

    // 2. Vượt quá 3 mã chứng khoán (4 mã)
    window.localStorage.setItem(
      DASHBOARD_STORAGE_KEY,
      JSON.stringify({
        ...base,
        hasCompletedOnboarding: true,
        widgets: {
          ...base.widgets,
          'w-stocks-1': {
            ...base.widgets['w-stocks-1']!,
            config: { symbols: ['^VNINDEX', 'FPT', 'VCB', 'HPG'] },
          },
        },
      }),
    );
    const badStocksRes = await localDashboardRepository.loadDocument();
    expect(badStocksRes.recoveredFromCorruption).toBe(true);

    // 3. Chứa khóa __proto__ nguy hiểm
    const protoPayload = JSON.stringify(base).slice(0, -1) + ',"__proto__":{"polluted":true}}';
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, protoPayload);
    const protoRes = await localDashboardRepository.loadDocument();
    expect(protoRes.recoveredFromCorruption).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('ExtensionStorageAdapter (chrome.storage.local postMessage bridge & fallback)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('validates parent origin strictly (chấp nhận chrome-extension://* & same-origin, chặn origin lạ)', () => {
    expect(
      isTrustedExtensionParentOrigin('chrome-extension://abcdefghijklmnopabcdefghijklmnop'),
    ).toBe(true);
    expect(isTrustedExtensionParentOrigin(window.location.origin)).toBe(true);
    expect(isTrustedExtensionParentOrigin('https://evil.attacker.example')).toBe(false);
    expect(isTrustedExtensionParentOrigin('null')).toBe(false);
    expect(isTrustedExtensionParentOrigin('')).toBe(false);
  });

  it('reads, saves, resets, clears via verified chrome-extension parent postMessage bridge and ignores spoofed origins', async () => {
    const extensionStore = new Map<string, string>();
    const extensionOrigin = 'chrome-extension://testextensionid1234567890abcdef';
    const spoofedSource = {} as Window;

    const fakeParentWindow = {
      postMessage: vi.fn((message: Record<string, unknown>) => {
        const requestId = message.requestId as string;
        const type = message.type as string;

        // First simulate an attacker window sending a spoofed reply -> must be ignored!
        window.dispatchEvent(
          new MessageEvent('message', {
            origin: 'https://evil.example',
            source: spoofedSource,
            data: {
              type: 'HUD_STORAGE_RESULT',
              requestId,
              ok: true,
              value: JSON.stringify({
                ...createDashboardFromTemplate('student-study'),
                name: 'Tampered From Evil Origin',
              }),
            },
          }),
        );

        queueMicrotask(() => {
          if (type === 'HUD_STORAGE_GET') {
            const key = String(message.key ?? DASHBOARD_STORAGE_KEY);
            window.dispatchEvent(
              new MessageEvent('message', {
                origin: extensionOrigin,
                source: fakeParentWindow as unknown as Window,
                data: {
                  type: 'HUD_STORAGE_RESULT',
                  requestId,
                  ok: true,
                  value: extensionStore.get(key) ?? null,
                },
              }),
            );
            return;
          }

          if (type === 'HUD_STORAGE_SET') {
            const key = String(message.key);
            extensionStore.set(key, String(message.value));
            window.dispatchEvent(
              new MessageEvent('message', {
                origin: extensionOrigin,
                source: fakeParentWindow as unknown as Window,
                data: { type: 'HUD_STORAGE_RESULT', requestId, ok: true },
              }),
            );
            return;
          }

          if (type === 'HUD_STORAGE_REMOVE') {
            const keys = Array.isArray(message.keys) ? message.keys : [];
            for (const k of keys) {
              extensionStore.delete(String(k));
            }
            window.dispatchEvent(
              new MessageEvent('message', {
                origin: extensionOrigin,
                source: fakeParentWindow as unknown as Window,
                data: { type: 'HUD_STORAGE_RESULT', requestId, ok: true },
              }),
            );
          }
        });
      }),
    } as unknown as Window;

    const repo = createExtensionStorageRepository({
      timeoutMs: EXTENSION_BRIDGE_TIMEOUT_MS,
      isIframe: () => true,
      getParentWindow: () => fakeParentWindow,
    });

    // Seed stored document inside simulated chrome.storage.local
    const studentDoc = {
      ...createDashboardFromTemplate('student-study'),
      name: 'Saved In Chrome Storage',
      hasCompletedOnboarding: true,
    };
    extensionStore.set(DASHBOARD_STORAGE_KEY, JSON.stringify(studentDoc));

    const loaded = await repo.loadDocument();
    expect(loaded.document.name).toBe('Saved In Chrome Storage');
    expect(loaded.document.id).toBe('tpl-student-study');

    // Save via bridge -> updates extensionStore cleanly
    await repo.saveDocument({
      ...loaded.document,
      name: 'Updated Side Panel Doc',
    });
    expect(
      JSON.parse(extensionStore.get(DASHBOARD_STORAGE_KEY)!).name,
    ).toBe('Updated Side Panel Doc');

    // Rejects prototype pollution stored in bridge and recovers cleanly
    extensionStore.set(
      DASHBOARD_STORAGE_KEY,
      '{"schemaVersion":1,"id":"evil","name":"evil","updatedAt":"2026-11-29T00:00:00Z","layouts":{"lg":[],"md":[],"sm":[],"xs":[],"xxs":[]},"widgets":{},"__proto__":{"polluted":true}}',
    );
    const recovered = await repo.loadDocument();
    expect(recovered.recoveredFromCorruption).toBe(true);
    expect(extensionStore.get(DASHBOARD_CORRUPTED_BACKUP_KEY)).toContain('__proto__');

    // Clear via bridge
    await repo.clearAll();
    expect(extensionStore.has(DASHBOARD_STORAGE_KEY)).toBe(false);
  });

  it('falls back to localDashboardRepository after 1500ms timeout in iframe or immediately outside iframe', async () => {
    const savedLocal = {
      ...createDashboardFromTemplate('student-study'),
      name: 'Local Fallback Study',
      hasCompletedOnboarding: true,
    };
    window.localStorage.setItem(DASHBOARD_STORAGE_KEY, JSON.stringify(savedLocal));

    // 1. Outside iframe -> immediate fallback to localStorage without calling parent
    const topLevelRepo = createExtensionStorageRepository({
      isIframe: () => false,
    });
    const topLoaded = await topLevelRepo.loadDocument();
    expect(topLoaded.document.name).toBe('Local Fallback Study');

    // 2. Inside non-extension iframe with silent parent -> falls back after 1500ms timeout
    vi.useFakeTimers();
    const silentParent = {
      postMessage: vi.fn(),
    } as unknown as Window;

    const iframeRepo = createExtensionStorageRepository({
      timeoutMs: EXTENSION_BRIDGE_TIMEOUT_MS,
      isIframe: () => true,
      getParentWindow: () => silentParent,
    });

    const loadPromise = iframeRepo.loadDocument();
    await vi.advanceTimersByTimeAsync(EXTENSION_BRIDGE_TIMEOUT_MS);
    const iframeLoaded = await loadPromise;
    expect(silentParent.postMessage).toHaveBeenCalledTimes(1);
    expect(iframeLoaded.document.name).toBe('Local Fallback Study');

    // Subsequent saves and reads use the pending iframe document without another timeout.
    await iframeRepo.saveDocument({
      ...iframeLoaded.document,
      name: 'Persisted Locally After Fallback',
    });
    expect((await iframeRepo.loadDocument()).document.name).toBe('Persisted Locally After Fallback');
    expect(silentParent.postMessage).toHaveBeenCalledTimes(1);
    expect((await topLevelRepo.loadDocument()).document.name).toBe('Local Fallback Study');
  });

  it('restores a pending save on reopen and retries until extension storage acknowledges it', async () => {
    const old = { ...createDashboardFromTemplate('student-study'), name: 'Old extension copy' };
    let extensionValue = JSON.stringify(old);
    let failWrites = true;
    const parent = {
      postMessage(message: { type: string; requestId: string; value?: string }) {
        const isWrite = message.type === 'HUD_STORAGE_SET';
        if (isWrite && !failWrites) extensionValue = message.value!;
        window.dispatchEvent(new MessageEvent('message', {
          origin: 'chrome-extension://testextensionid1234567890abcdef',
          source: parent,
          data: {
            type: 'HUD_STORAGE_RESULT',
            requestId: message.requestId,
            ok: !isWrite || !failWrites,
            value: isWrite ? null : extensionValue,
          },
        }));
      },
    } as unknown as Window;
    const reopen = () => createExtensionStorageRepository({
      isIframe: () => true,
      getParentWindow: () => parent,
    });
    const repo = reopen();
    const loaded = await repo.loadDocument();
    expect(loaded.document.name).toBe(old.name);

    await repo.saveDocument({ ...loaded.document, name: 'New pending copy' });
    expect(JSON.parse(extensionValue).name).toBe(old.name);
    expect((await reopen().loadDocument()).document.name).toBe('New pending copy');

    failWrites = false;
    expect((await reopen().loadDocument()).document.name).toBe('New pending copy');
    expect(JSON.parse(extensionValue).name).toBe('New pending copy');

    extensionValue = JSON.stringify({ ...old, name: 'Later extension copy' });
    expect((await reopen().loadDocument()).document.name).toBe('Later extension copy');
  });
});
