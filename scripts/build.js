import { cp, mkdir, access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const assets = ['index.html', 'favicon.svg', 'src', 'media'];
for (const file of ['tracker.js', 'match.js', 'detector.js', 'render.js', 'main.js']) {
  const result = spawnSync(process.execPath, ['--check', path.join(root, 'src', file)], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
await mkdir(path.join(root, 'dist'), { recursive: true });
for (const asset of assets) {
  await access(path.join(root, asset));
  await cp(path.join(root, asset), path.join(root, 'dist', asset), { recursive: true });
}
console.log('Static build available in dist/');
