// 나도컷 첫 화면 서비스 워커: 앱 설치 조건 + 끊겼을 때 마지막으로 본 첫 화면 보여 주기
// (웹툰관 /webtoon/은 자기 서비스 워커 webtoon/sw.js가 맡는다)
const CACHE = 'nadocut-home-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/webtoon/')) return;
  // 늘 새것 먼저, 안 되면 저장해 둔 것
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('./'))));
});
