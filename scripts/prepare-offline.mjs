import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const vision = new URL('node_modules/@mediapipe/tasks-vision/', root);
const destination = new URL('public/vision/', root);
const coachRuntime = 'litert-lm';
const hash = (data) => createHash('sha256').update(data).digest('hex');
const manifestName = 'offline-assets.json';

async function collectFiles(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const assets = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name.startsWith('.') || entry.name === manifestName || (!prefix && entry.name === coachRuntime)) continue;
    const path = `${prefix}${encodeURIComponent(entry.name)}`;
    const url = new URL(path, new URL('dist/', root));
    if (entry.isDirectory()) {
      assets.push(...await collectFiles(new URL(`${url.href}/`), `${path}/`));
    } else if (entry.isFile()) {
      const bytes = await readFile(url);
      assets.push({ path, bytes: bytes.length, sha256: hash(bytes) });
    }
  }
  return assets;
}

if (process.argv[2] === 'vision') {
  await mkdir(destination, { recursive: true });
  await cp(new URL('vision_bundle.mjs', vision), new URL('vision_bundle.mjs', destination));
  await cp(new URL('wasm/', vision), new URL('wasm/', destination), { recursive: true });
  await mkdir(new URL('public/rooftop/', root), { recursive: true });
  await cp(new URL('node_modules/@mediapipe/tasks-audio/wasm/', root), new URL('public/rooftop/audio-wasm/', root), { recursive: true });
  // The coach loads one compatible runtime on demand. The game pack needs none of these binaries.
  await cp(new URL('node_modules/@litert-lm/core/wasm/', root), new URL(`public/${coachRuntime}/`, root), { recursive: true });
  await cp(new URL('LICENSE.txt', destination), new URL(`public/${coachRuntime}/LICENSE.txt`, root));
} else if (process.argv[2] === 'manifest') {
  const dist = new URL('dist/', root);
  const assets = await collectFiles(dist);
  const manifest = { version: hash(JSON.stringify(assets)), assets };
  await writeFile(new URL(manifestName, dist), JSON.stringify(manifest));
} else {
  throw new Error('Expected vision or manifest.');
}
