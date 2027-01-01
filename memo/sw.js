// 나도메모 서비스 워커: 앱 설치 조건 + 인터넷이 없어도 화면 열기 (클라우드 서버 주소는 건드리지 않음)
// 판 이름은 index.html 한 곳에만 둔다 (12-25 총괄24: 예전엔 여기 drama42가 index.html의 drama70과 어긋나 설치 검사가 늘 실패했다).
// index.html이 자기 drama.js?v=… 에서 판 이름을 읽어 'sw.js?v=<판>'으로 등록하고, 여기서는 자기 주소의 v를 읽는다.
// 판이 바뀌면 sw.js 주소가 바뀌므로 브라우저가 새 서비스 워커를 받는다. 이 파일은 판마다 고치지 않는다
const VER = new URL(self.location.href).searchParams.get('v') || '';
const CACHE = 'nadomemo-' + (VER || 'none');
const SEG = 'nadoseg-mp-1.4.0'; // mp/ 파일을 바꾸면 이 이름도 바꾼다
const CAPFONT = 'nado-capfonts-1'; // 01-01 자막 글꼴(memo/fonts/*.woff2): 고를 때 한 번 받아 따로 보관. 판이 바뀌어도 남고 라이트와 함께 씀. 글꼴 파일을 바꾸면 이 이름도 바꾼다
const DRAMA = VER ? ['drama.css', 'dubbing.js', 'drama-ui.js', 'caption-fx.js', 'memo-fx.js', 'caption-panel.css', 'caption-panel.js', 'join.js', 'drama.js', 'archive.js'].map(file => file + '?v=' + VER) : []; // index.html에서 ?v=판 을 붙여 부르는 파일
const SHELL = ['./', '../locale.js', 'locale-strings.js', 'index.html', 'ndc-master.js', 'ndc-memo.js', 'client.js', ...DRAMA, ...(VER ? ['../lite/makeup.js?v=' + VER] : []) /* 12-27 메이크업 68종(라이트와 같은 파일) */, 'sheet-ai.js', 'still.js', 'manifest.webmanifest', 'icon.svg', 'memo-brand.svg', 'hero.webp', 'portrait.webp', 'Pretendard-ExtraBold.subset.woff2'];
// 새 파일이 덜 올라온 경우에는 기존 서비스 워커와 캐시를 그대로 둔다.
self.addEventListener('install', e => e.waitUntil((async () => {
  if (!VER) throw new Error('No release name'); // 판 없이 등록된 옛 화면: 지금 서비스 워커를 그대로 둔다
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
  if (/\/memo\/fonts\/[^/]+\.woff2$/.test(u.pathname)) { e.respondWith(caches.open(CAPFONT).then(c => c.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(n => { if (n.ok) c.put(e.request, n.clone()); return n; })))); return; }
  // Only cache language data the reader actually chose. Never return HTML for a dictionary.
  if (u.pathname.startsWith(new URL('locales/', self.registration.scope).pathname) && u.pathname.endsWith('.json')) {
    e.respondWith(dictionary(e.request));
    return;
  }
  // 늘 새것 먼저, 안 되면 저장해 둔 것
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; })
    .catch(async () => { const c = await caches.open(CACHE), any = { ignoreSearch: true }; return await c.match(e.request) || await c.match(e.request, any) || (/\/lite\/makeup\.js$/.test(u.pathname) ? Response.error() : await caches.match(e.request, any) || caches.match('index.html')); })); // 01-01 이 앱의 보관함 먼저, 판 표시까지 같은 것 먼저. makeup.js는 라이트 보관함에 다른 판이 있을 수 있어 여기서만 찾는다
});
