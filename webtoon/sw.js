// 나도웹툰 서비스 워커: 앱 틀은 미리 저장, 작품·그림은 한 번 본 것을 저장해 끊겨도 다시 읽기
const SHELL = 'nadowebtoon-shell-v2', DATA = 'nadowebtoon-data-v1';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg', 'icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SHELL && k !== DATA).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // 앱 틀·목록·화(.js)는 새것 먼저(작가가 고치면 바로 반영), 안 되면 저장본. 그림은 저장본 먼저
  // 성공한 응답만 저장한다 (배포 중 잠깐 난 404·500을 저장하면 끊겼을 때 오류 화면이 나옴). 저장본도 없는 쪽 이동은 웹툰관 첫 화면으로
  const fresh = /\.(js|html|webmanifest)$|\/$/.test(u.pathname);
  e.respondWith(fresh
    ? fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(SHELL).then(s => s.put(e.request, c)); } return r; })
      .catch(() => caches.match(e.request).then(hit => hit || (e.request.mode === 'navigate' ? caches.match('./') : Response.error())))
    : caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(DATA).then(s => s.put(e.request, c)); } return r; })));
});
