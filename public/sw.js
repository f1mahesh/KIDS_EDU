const scope = self.registration.scope;
const cachePrefix = `playspark:${scope}:`;
const runtimeName = `${cachePrefix}runtime`;
const packPrefix = `${cachePrefix}offline:`;
const indexUrl = new URL('index.html', scope).href;
const appPaths = new Set([new URL(scope).pathname, new URL(indexUrl).pathname]);
const manifestUrl = new URL('offline-assets.json', scope).href;
const pointerUrl = new URL('offline-package-status', scope).href;
let saveInProgress = false;

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function reportMessage(port, payload) {
  port.postMessage(payload);
}

async function readPack(runtime) {
  const response = await runtime.match(pointerUrl);
  return response ? response.json() : null;
}

async function isComplete(pack) {
  if (!pack || !await caches.has(pack.cacheName)) return false;
  const cache = await caches.open(pack.cacheName);
  const keys = new Set((await cache.keys()).map((key) => key.url));
  return pack.assets.every(({ path }) => keys.has(new URL(path, scope).href));
}

function downloadSize(manifest) {
  return manifest.assets.reduce((total, asset) => total + asset.bytes, 0);
}

async function fresh(url, timeout = 30000) {
  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(timeout)
  });
  if (!response.ok) throw new Error(`Server returned ${response.status}.`);
  return response;
}

async function readServerManifest() {
  const response = await fresh(manifestUrl, 12000);
  const manifest = await response.json();
  if (!manifest.version || !Array.isArray(manifest.assets) ||
      !manifest.assets.some(({ path }) => path === 'index.html')) {
    throw new Error('The server did not return a complete game list.');
  }
  return manifest;
}

async function verifiedAsset(asset) {
  const url = new URL(asset.path, scope).href;
  if (!url.startsWith(scope)) throw new Error('Unexpected download location.');
  const response = await fresh(url, 90000);
  const bytes = await response.clone().arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  if (bytes.byteLength !== asset.bytes || hex !== asset.sha256) {
    throw new Error('The server files changed during download. Try again.');
  }
  return response;
}

async function savePack(runtime, manifest, port) {
  const cacheName = `${packPrefix}${crypto.randomUUID()}`;
  const cache = await caches.open(cacheName);
  const total = downloadSize(manifest);
  let received = 0;
  try {
    reportMessage(port, { type: 'progress', received, total });
    for (const asset of manifest.assets) {
      const response = await verifiedAsset(asset);
      await cache.put(new URL(asset.path, scope).href, response);
      received += asset.bytes;
      reportMessage(port, { type: 'progress', received, total });
    }
    const pack = { ...manifest, cacheName };
    if (!await isComplete(pack)) throw new Error('Some game files could not be saved.');
    await runtime.put(pointerUrl, Response.json(pack));
  } catch (error) {
    await caches.delete(cacheName).catch(() => undefined);
    throw error;
  }

  // The previous download remains available until the replacement is complete.
  await Promise.all((await caches.keys()).filter((name) => name.startsWith(packPrefix) && name !== cacheName)
    .map((name) => caches.delete(name))).catch(() => undefined);
}

async function runCommand(type, port) {
  const runtime = await caches.open(runtimeName);
  const pack = await readPack(runtime);
  const ready = await isComplete(pack);

  if (type === 'offline-status') {
    const latest = self.navigator.onLine ? await readServerManifest().catch(() => null) : null;
    return { ready, bytes: latest ? downloadSize(latest) : pack ? downloadSize(pack) : null };
  }

  if (saveInProgress) throw new Error('Another download or update is already running.');
  saveInProgress = true;
  try {
    const manifest = await readServerManifest();
    const index = manifest.assets.find(({ path }) => path === 'index.html');
    if (type === 'offline-download' || pack) {
      if (!ready || pack.version !== manifest.version) {
        await savePack(runtime, manifest, port);
      } else if (type === 'offline-update') {
        // A hard refresh checks the HTML on the server even for the same version.
        await verifiedAsset(index);
      }
      return { ready: true, bytes: downloadSize(manifest) };
    }

    // Confirm that the fresh app entry is actually available before reloading.
    await runtime.put(indexUrl, await verifiedAsset(index));
    return { ready: false, bytes: downloadSize(manifest) };
  } finally {
    saveInProgress = false;
  }
}

self.addEventListener('message', (event) => {
  const type = event.data?.type;
  const port = event.ports[0];
  if (!port || !['offline-status', 'offline-download', 'offline-update'].includes(type)) return;

  event.waitUntil(runCommand(type, port)
    .then((result) => reportMessage(port, { type: 'result', ...result }))
    .catch((error) => reportMessage(port, {
      type: 'error',
      message: error.name === 'QuotaExceededError'
        ? 'There is not enough storage for the download.'
        : error.message || 'The download could not be completed.'
    }))
    .finally(() => port.close()));
});

async function cachedRange(request, response) {
  const range = request.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/i);
  if (!range || !response.ok) return response;
  const data = await response.arrayBuffer();
  const [, first, last] = range;
  const start = first ? Number(first) : Math.max(0, data.byteLength - Number(last));
  const end = Math.min(data.byteLength - 1, first && last ? Number(last) : data.byteLength - 1);
  if (start > end) return new Response(null, {
    status: 416, headers: { 'Content-Range': `bytes */${data.byteLength}` }
  });
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.set('content-range', `bytes ${start}-${end}/${data.byteLength}`);
  headers.set('content-length', String(end - start + 1));
  return new Response(data.slice(start, end + 1), { status: 206, headers });
}

async function serve(request, url) {
  const runtime = await caches.open(runtimeName);
  const navigation = request.mode === 'navigate';
  const key = navigation && appPaths.has(url.pathname) ? indexUrl : url.href;
  const pack = await readPack(runtime);
  const saved = pack && await caches.match(key, { cacheName: pack.cacheName });
  if (saved) return cachedRange(request, saved);

  const cached = await runtime.match(key);
  if (!navigation && url.pathname.startsWith(new URL('assets/', scope).pathname) && cached) {
    return cachedRange(request, cached);
  }

  try {
    const response = await fetch(request, { cache: 'no-store' });
    if (response.ok && response.status === 200) {
      await runtime.put(key, response.clone()).catch(() => undefined);
    }
    return response;
  } catch {
    return cached ? cachedRange(request, cached) : Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(scope) || url.href === manifestUrl) return;
  // Firebase Hosting owns /__/ (including OAuth callbacks and runtime config).
  if (url.pathname.startsWith('/__/')) return;
  event.respondWith(serve(request, url));
});
