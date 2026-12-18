const prefix = 'sync-util-shell-';
const version = prefix + '1';
const assets = ['./','index.html','app.js','style.css','manifest.webmanifest',
  '180.png','192.png','512.png','pulse.mp3','tide.mp4','shimmer.mp3']
  .map(path => new URL(path,self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache =>
    cache.addAll(assets.map(url => new Request(url,{credentials:'omit',cache:'reload'})))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== version) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

// Only serve exact public shell URLs. Never store runtime responses.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !assets.includes(request.url) || request.headers.has('Authorization')) return;
  event.respondWith((async () => {
    const cached = await (await caches.open(version)).match(request);
    if (!cached) return fetch(request);
    const range = request.headers.get('Range');
    if (!range) return cached;
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || !(match[1] || match[2])) return fetch(request);
    const blob = await cached.blob();
    const start = match[1] ? Number(match[1]) : Math.max(0,blob.size-Number(match[2]));
    const end = match[1] && match[2] ? Math.min(Number(match[2]),blob.size-1) : blob.size-1;
    if (start > end) return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+blob.size}});
    return new Response(blob.slice(start,end+1),{status:206,headers:{
      'Content-Type':blob.type,'Content-Length':end-start+1,'Accept-Ranges':'bytes',
      'Content-Range':'bytes '+start+'-'+end+'/'+blob.size
    }});
  })());
});
