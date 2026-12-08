import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const read = (path: string) => readFileSync(resolve(path), 'utf8');

describe('Opera GX extension package', () => {
  it('uses the Opera sidebar while retaining the shared app and least-privilege host access', () => {
    execFileSync(process.execPath, ['scripts/build-opera-extension.mjs']);
    const source = JSON.parse(read('extension/manifest.json'));
    const dir = 'build/extension-opera';
    const opera = JSON.parse(read(`${dir}/manifest.json`));
    expect(opera.manifest_version).toBe(3);
    expect(opera.sidebar_action.default_panel).toBe(source.side_panel.default_path);
    expect(opera.sidebar_action.default_icon).toBe(source.icons['48']);
    expect(opera).not.toHaveProperty('side_panel');
    expect(opera).not.toHaveProperty('commands');
    expect(opera.permissions).toEqual(['storage']);
    expect(opera.host_permissions).toEqual(source.host_permissions);
    expect(opera.background).toEqual(source.background);
    expect(JSON.parse(read('extension/manifest.json'))).toEqual(source);
    for (const path of ['sidepanel.html', 'background.js', 'account-background.js', 'account-panel.js', 'account-controls.css']) {
      expect(read(`${dir}/${path}`)).toBe(read(`extension/${path}`));
    }
  });

  it.each([false, true])('starts the shared account worker with Chrome Side Panel API available: %s', async (hasChromeSidebar) => {
    const importScripts = vi.fn();
    const addListener = vi.fn();
    const setPanelBehavior = vi.fn().mockResolvedValue(undefined);
    const error = vi.fn();
    runInNewContext(read('extension/background.js'), {
      importScripts,
      console: { error },
      chrome: {
        runtime: { onInstalled: { addListener }, onStartup: { addListener } },
        ...(hasChromeSidebar ? { sidePanel: { setPanelBehavior } } : {}),
      },
    });
    await Promise.resolve();
    expect(importScripts).toHaveBeenCalledWith('account-background.js');
    expect(error).not.toHaveBeenCalled();
    if (hasChromeSidebar) expect(setPanelBehavior).toHaveBeenCalledWith({ openPanelOnActionClick: true });
    else expect(setPanelBehavior).not.toHaveBeenCalled();
  });
});
