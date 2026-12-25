// 나도메모 서비스 워커: 앱 설치 조건 + 인터넷이 없어도 화면 열기 (클라우드 서버 주소는 건드리지 않음)
// 판 번호는 build.js 가 바꾼다
const CACHE = 'nadomemo-20261222-drama-70';
const SEG = 'nadoseg-mp-1.4.0'; // mp/ 파일을 바꾸면 이 이름도 바꾼다
const DRAMA = ['drama.css', 'dubbing.js', 'drama-ui.js', 'drama.js'].map(file => file + '?v=drama42');
const SHELL = ['./', '../locale.js', 'locale-strings.js', 'index.html', 'ndc-master.js', 'ndc-memo.js', 'client.js', ...DRAMA, 'sheet-ai.js', 'still.js', 'archive.js?v=drama70', 'manifest.webmanifest', 'icon.svg', 'memo-brand.svg', 'hero.webp', 'portrait.webp', 'Pretendard-ExtraBold.subset.woff2'];
// 새 파일이 덜 올라온 경우에는 기존 서비스 워커와 캐시를 그대로 둔다.
self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL.map(file => new Request(new URL(file, self.registration.scope), { cache: 'reload' })));
  for (const file of ['./', 'index.html']) {
    const html = await (await cache.match(file)).text();
    if (!DRAMA.every(asset => html.includes(asset))) throw new Error('Incomplete drama release');
  }
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nadomemo-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
async function dictionary(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res.ok && /application\/json/.test(res.headers.get('content-type') || '')) {
    try { await cache.put(request, res.clone()); } catch {}
  }
  return res;
}
self.addEventListener('message', e => {
  if (e.data?.type !== 'memo-locale' || !/^[a-z]{2,3}(-[A-Z]{2})?$/.test(e.data.code)) return;
  const url = new URL('locales/' + e.data.code + '.json', self.registration.scope);
  e.waitUntil(dictionary(new Request(url, {credentials:'omit',cache:'force-cache'})).catch(() => {}));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (DRAMA.some(file => new URL(file, self.registration.scope).href === u.href)) {
    e.respondWith(caches.open(CACHE).then(async cache => (await cache.match(e.request)) || fetch(e.request)));
    return;
  }
  // 12-18 사진 시트의 사람 분리 실행 파일·모델(mp/): 처음 한 번 받아 따로 보관(판이 바뀌어도 안 지움), 그 뒤엔 보관한 것
  if (/\/mp\/[^/]+$/.test(u.pathname)) { e.respondWith(caches.open(SEG).then(c => c.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(n => { if (n.ok) c.put(e.request, n.clone()); return n; })))); return; }
  // Only cache language data the reader actually chose. Never return HTML for a dictionary.
  if (u.pathname.startsWith(new URL('locales/', self.registration.scope).pathname) && u.pathname.endsWith('.json')) {
    e.respondWith(dictionary(e.request));
    return;
  }
  // 늘 새것 먼저, 안 되면 저장해 둔 것
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
