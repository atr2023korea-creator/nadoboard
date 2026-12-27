// 나도보드 라이트 서비스 워커: 폰·PC에 앱으로 설치할 수 있게 하는 최소판 (12-24 대표님 "설치할 수 있게해")
// - 같은 주소(nadotool.com)의 화면 파일만 다룬다. AI 요청·로그인·결제는 다른 주소(나도 서버·구글·결제사)라 손대지 않고 캐시하지도 않는다
// - 늘 새것 먼저, 인터넷이 없을 때만 저장해 둔 화면. 화면 파일을 바꾸면 아래 판 번호를 올린다
const CACHE = 'nadolite-20261227-17';
const SHELL = ['./', 'index.html', 'lite.css', 'i18n.js', 'api.js', 'ndc.js', 'map.js', 'script.js', 'makeup.js', 'archive.js', 'lite.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'fonts/Pretendard-Regular.subset.woff2', 'fonts/Pretendard-Bold.subset.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(f => new Request(new URL(f, self.registration.scope), { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nadolite-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // 다른 주소(서버 API·로그인·결제)와 GET 아닌 요청은 브라우저에 그대로
  if (/\/v1\//.test(u.pathname)) return;
  if (/\/img\/cam\/.*\.webm$/.test(u.pathname)) return; // 무빙 견본 영상: 고를 때만 브라우저가 직접 받음(부분 받기 그대로, 캐시에 쌓지 않음)
  e.respondWith(fetch(e.request).then(r => { if (r.ok && r.type === 'basic') { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
