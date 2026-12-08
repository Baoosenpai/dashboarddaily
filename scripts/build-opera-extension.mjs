import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../extension/', import.meta.url));
const output = fileURLToPath(new URL('../build/extension-opera/', import.meta.url));
const shared = JSON.parse(await readFile(join(source, 'manifest.json'), 'utf8'));
const { permissions, side_panel: sidePanel, action } = shared;
for (const key of ['side_panel', 'commands', 'action']) delete shared[key];

const manifest = {
  ...shared,
  permissions: permissions.filter(permission => permission !== 'sidePanel'),
  sidebar_action: {
    default_title: action.default_title,
    default_icon: shared.icons['48'],
    default_panel: sidePanel.default_path,
  },
};

await mkdir(output, { recursive: true });
for (const entry of await readdir(source)) {
  if (entry === 'manifest.json' || entry === 'README.md' || entry.startsWith('.')) continue;
  await cp(join(source, entry), join(output, entry), { recursive: true });
}
await writeFile(join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Opera GX: ${output}`);
