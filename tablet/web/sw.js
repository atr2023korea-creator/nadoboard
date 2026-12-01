// 설치형 웹앱(PWA)용 서비스 워커: 인터넷이 없어도 편집기가 켜지게 앱 파일을 보관한다.
// 편집기 파일은 "인터넷 먼저, 안 되면 보관본"이라 새 판이 올라가면 바로 바뀐다. __VERSION__·__FILES__ 는 tools/prepare.js가 채운다.
const CACHE = 'nadoboard-__VERSION__';
const FILES = __FILES__;
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nadoboard-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // 나도 AI 서버 등 바깥 주소는 건드리지 않는다
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
