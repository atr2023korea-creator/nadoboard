// 나도메모 서비스 워커: 앱 설치 조건 + 인터넷이 없어도 화면 열기 (클라우드 서버 주소는 건드리지 않음)
// 판 번호는 build.js 가 바꾼다
const CACHE = 'nadomemo-20261221-memo-home-13';
const SEG = 'nadoseg-mp-1.4.0'; // mp/ 파일을 바꾸면 이 이름도 바꾼다
const SHELL = ['./', 'index.html', 'ndc-master.js', 'ndc-memo.js', 'client.js', 'dubbing.js', 'drama.js', 'sheet-ai.js', 'still.js', 'manifest.webmanifest', 'icon.svg', 'memo-brand.svg', 'hero.webp', 'portrait.webp', 'Pretendard-ExtraBold.subset.woff2'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => { })); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nadomemo-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // 12-18 사진 시트의 사람 분리 실행 파일·모델(mp/): 처음 한 번 받아 따로 보관(판이 바뀌어도 안 지움), 그 뒤엔 보관한 것
  if (/\/mp\/[^/]+$/.test(u.pathname)) { e.respondWith(caches.open(SEG).then(c => c.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(n => { if (n.ok) c.put(e.request, n.clone()); return n; })))); return; }
  // 늘 새것 먼저, 안 되면 저장해 둔 것
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
