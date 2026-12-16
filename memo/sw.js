// 나도메모 서비스 워커: 앱 설치 조건 + 인터넷이 없어도 화면 열기 (클라우드 서버 주소는 건드리지 않음)
// 판 번호는 build.js 가 바꾼다
const CACHE = 'nadomemo-99aa42eedb';
const SHELL = ['./', 'index.html', 'ndc-master.js', 'ndc-memo.js', 'client.js', 'manifest.webmanifest', 'icon.svg'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => { })); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nadomemo-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // 늘 새것 먼저, 안 되면 저장해 둔 것
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
