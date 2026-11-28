import { beforeEach, describe, expect, it } from 'vitest';
import { createDashboardFromTemplate } from '@/lib/domain/templates';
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
});
