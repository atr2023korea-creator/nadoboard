// 나도컷 올리기 끝까지 (서버 전체 core + pub): 로그인(scopes에 pub) → blobs/missing → PUT blobs → POST works → PUT episodes(images) → GET catalog·작품·화·그림
// 두 저장소로 같은 흐름: ① 메모리(pub/store.js, node server/index.js와 같음) ② 실제 서버판(pub/store-kv.js: DO SQLite kv 흉내 + 비동기 R2 흉내)
// 그리고 node server/index.js(실제 HTTP)로 한 번 더. CORS(nadocut.com·데스크톱 nado://app), pub 권한 없는 토큰 403, 공개 목록 기억(memo)이 바뀔 때 지워지는지
'use strict';
const crypto = require('crypto');
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { memKv } = require('../server/store-kv');
const { createPub } = require('../pub/server');
const { createPubStore } = require('../pub/store');
const { createKvPubStore } = require('../pub/store-kv');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

const MB = 1024 ** 2, DAY = 86400000;
const webp = s => Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.from(s)]);
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const tick = () => new Promise(r => setTimeout(r, 1));
// R2 흉내: 모든 호출이 비동기(한 박자 늦게)
function fakeR2() {
  const m = new Map();
  return { m, put: async (k, b) => { await tick(); m.set(k, Buffer.from(b)); }, get: async k => { await tick(); return m.has(k) ? m.get(k) : null; }, delete: async k => { await tick(); m.delete(k); } };
}
const kvFor = () => { const kv = memKv(); return { ...kv, list: p => kv.list(p).sort((a, b) => (a[0] < b[0] ? -1 : 1)) }; }; // SQLite처럼 키 순서

async function flow(name, pstore, extra = () => {}) {
  let clock = 1_800_000_000_000;
  const now = () => clock;
  const pub = createPub({ store: pstore, now });
  const handle = createApp({ store: createStore(), providers: { text: mock, image: { mock } }, now, dev: true, origins: ['https://nadocut.com', 'https://nadotool.com', 'nado://app'], pub });
  const call = async (method, p, { token, body, raw, origin } = {}) => {
    const headers = {};
    if (token) headers.authorization = 'Bearer ' + token;
    if (origin) headers.origin = origin;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const r = await handle(new Request('http://x' + p, { method, headers, body: raw || (body !== undefined ? JSON.stringify(body) : undefined) }));
    const ct = r.headers.get('content-type') || '';
    return { status: r.status, h: r.headers, j: ct.includes('json') ? await r.json() : null, buf: ct.includes('json') ? null : Buffer.from(await r.arrayBuffer()) };
  };
  const login = async (email, scopes) => {
    const code = (await call('POST', '/v1/auth/start', { body: { email } })).j.devCode;
    return (await call('POST', '/v1/auth/verify', { body: { email, code, device: '나도보드', scopes } })).j.token;
  };
  const T = m => `[${name}] ${m}`;

  const token = await login('nadori@example.com', ['ai', 'cloud', 'pub']);
  ok(!!token, T('로그인 scopes에 pub'));
  const old = await login('old@example.com', ['ai', 'cloud']);
  let r = await call('GET', '/v1/pub/mine', { token: old });
  ok(r.status === 403 && r.j.error === 'forbidden' && r.j.message, T('pub 권한 없는 토큰 → 403 (나도보드: 다시 로그인 안내)'));
  ok((await call('GET', '/v1/pub/mine')).status === 401, T('로그인 없이 작가 주소 → 401'));

  // CORS: 나도컷·데스크톱판에서 PUT·POST + Authorization
  for (const origin of ['https://nadocut.com', 'nado://app', 'https://nadotool.com']) {
    r = await call('OPTIONS', '/v1/pub/blobs/' + 'a'.repeat(64), { origin });
    ok(r.status === 204 && r.h.get('access-control-allow-origin') === origin && /PUT/.test(r.h.get('access-control-allow-methods')) && /authorization/.test(r.h.get('access-control-allow-headers')), T(`CORS ${origin}: PUT·POST·Authorization`));
  }

  // 구운 조각 3개 (같은 그림 하나는 두 번)
  const s = [webp('나도리 조각 1'), webp('나도리 조각 2'), webp('나도리 조각 3')], hs = s.map(hash);
  r = await call('POST', '/v1/pub/blobs/missing', { token, body: { hashes: [...hs, hs[0]] } });
  ok(r.status === 200 && r.j.missing.length === 4 && r.j.missing.every(h => hs.includes(h)), T('blobs/missing: 아직 없는 그림'));
  for (let i = 0; i < 3; i++) {
    r = await call('PUT', '/v1/pub/blobs/' + hs[i], { token, raw: s[i], origin: 'nado://app' });
    ok(r.status === 200 && r.j.path === `assets/${hs[i]}.webp` && r.h.get('access-control-allow-origin') === 'nado://app', T(`PUT blobs ${i + 1} → assets/<해시>.webp`));
  }
  ok((await call('POST', '/v1/pub/blobs/missing', { token, body: { hashes: hs } })).j.missing.length === 0, T('올린 뒤 missing 없음'));
  r = await call('PUT', '/v1/pub/blobs/' + hash(webp('x'.repeat(3 * MB))), { token, raw: webp('x'.repeat(3 * MB)) });
  ok(r.status === 400 && r.j.error === 'bad_image', T('3MB 넘는 그림 → bad_image'));
  r = await call('PUT', '/v1/pub/blobs/' + hs[0], { token, raw: s[1] });
  ok(r.j.error === 'hash_mismatch', T('내용과 이름(해시)이 다르면 거절'));

  r = await call('POST', '/v1/pub/works', { token, body: { title: '나도리의 첫 원고', pen: '잉크펜', synopsis: '24살 신입 드라마 작가 나도리', genres: ['일상'], rating: 'all', days: ['월'], ai: true, medium: 'webtoon', cover: `assets/${hs[0]}.webp` } });
  ok(r.status === 400 && r.j.error === 'rights_needed', T('권리 확인 없이 작품 못 만듦'));
  r = await call('POST', '/v1/pub/works', { token, body: { rights: true, title: '나도리의 첫 원고', pen: '잉크펜', synopsis: '24살 신입 드라마 작가 나도리', genres: ['일상'], rating: 'all', days: ['월'], ai: true, medium: 'webtoon', cover: `assets/${hs[0]}.webp` } });
  ok(r.status === 201 && r.j.id, T('POST works → 201 id'));
  const id = r.j.id;

  const missingOne = hash(webp('아직 안 올린 조각'));
  r = await call('PUT', `/v1/pub/works/${id}/episodes/1`, { token, body: { images: [`assets/${hs[0]}.webp`, `assets/${missingOne}.webp`], title: '첫 출근', text: '나도리: 오늘부터 작가다!' } });
  ok(r.status === 409 && r.j.error === 'missing_images' && r.j.missing[0] === missingOne, T('빠진 그림 → 409 missing_images'));
  r = await call('PUT', `/v1/pub/works/${id}/episodes/1`, { token, body: { images: Array(301).fill(`assets/${hs[0]}.webp`), title: '너무 많음' } });
  ok(r.status === 400, T('조각 300개 넘으면 거절'));
  r = await call('PUT', `/v1/pub/works/${id}/episodes/1`, { token, body: { images: hs.map(h => `assets/${h}.webp`), title: '첫 출근', text: '나도리: 오늘부터 작가다!' } });
  ok(r.status === 200 && r.j.status === 'live' && r.j.rev === 1, T('PUT episodes(images) → live'));

  r = await call('GET', '/v1/pub/catalog', { origin: 'https://nadocut.com' });
  ok(r.status === 200 && r.j.works.length === 1 && r.j.works[0].author === '잉크펜' && r.h.get('cache-control') === 'public, max-age=60' && r.h.get('access-control-allow-origin') === 'https://nadocut.com', T('GET catalog (로그인 없음, 60초 캐시, 나도컷 CORS)'));
  ok(!JSON.stringify(r.j).includes('@'), T('공개 목록에 이메일 없음'));
  r = await call('GET', `/v1/pub/works/${id}`);
  ok(r.status === 200 && r.j.episodes.length === 1 && r.j.episodes[0].title === '첫 출근', T('GET 작품'));
  r = await call('GET', `/v1/pub/works/${id}/1`);
  const text = r.buf.toString();
  ok(r.status === 200 && hs.every(h => text.includes(`assets/${h}.webp`)), T('GET 화 글: 조각 3개 순서대로'));
  r = await call('GET', `/v1/pub/img/${hs[1]}.webp`);
  ok(r.status === 200 && r.buf.equals(s[1]) && r.h.get('content-type') === 'image/webp' && /immutable/.test(r.h.get('cache-control')) && /31536000/.test(r.h.get('cache-control')), T('GET img: 바이트 같음, 1년 immutable'));
  ok((await call('GET', `/v1/pub/img/${hash(webp('없는 그림'))}.webp`)).status === 404, T('없는 그림 404'));

  // 예약 화: 공개 시각 전에는 그림·목록에 없음 → 시각이 지나면 (기억을 다시 만들어) 보임
  const s4 = webp('나도리 예약 조각'), h4 = hash(s4);
  await call('PUT', '/v1/pub/blobs/' + h4, { token, raw: s4 });
  r = await call('PUT', `/v1/pub/works/${id}/episodes/2`, { token, body: { images: [`assets/${h4}.webp`], title: '둘째 날', publishAt: clock + 30000 } });
  ok(r.j.status === 'scheduled', T('예약 화 → scheduled'));
  ok((await call('GET', `/v1/pub/img/${h4}.webp`)).status === 404 && (await call('GET', '/v1/pub/catalog')).j.works[0].episodes.length === 1, T('예약 시각 전: 그림·목록에 없음'));
  clock += 31000;
  ok((await call('GET', `/v1/pub/img/${h4}.webp`)).status === 200 && (await call('GET', '/v1/pub/catalog')).j.works[0].episodes.length === 2, T('예약 시각 30초 뒤: 기억을 다시 만들어 바로 보임'));
  // 내린 화의 그림은 바로 안 보임 (기억 지움)
  r = await call('DELETE', `/v1/pub/works/${id}/episodes/2`, { token });
  ok(r.status === 200 && (await call('GET', `/v1/pub/img/${h4}.webp`)).status === 404 && (await call('GET', '/v1/pub/catalog')).j.works[0].episodes.length === 1, T('화 내리면 그 그림·목록에서 바로 빠짐'));
  // 같은 화 다시 올리기 → rev 2
  r = await call('PUT', `/v1/pub/works/${id}/episodes/1`, { token, body: { images: hs.slice(0, 2).map(h => `assets/${h}.webp`), title: '첫 출근(고침)' } });
  ok(r.j.rev === 2 && (await call('GET', '/v1/pub/catalog')).j.works[0].episodes[0].title === '첫 출근(고침)', T('다시 올리면 rev 2, 목록도 바로 바뀜'));
  r = await call('GET', '/v1/pub/mine', { token });
  ok(r.status === 200 && r.j.works[0].id === id && r.j.works[0].episodes.some(e => e.n === 1 && e.rev === 2), T('GET mine'));
  // 소설: medium novel 작품 → 화는 ndc 글 전체 (### 메모는 빼고 저장)
  r = await call('POST', '/v1/pub/works', { token, body: { rights: true, title: '나도리의 밤샘 원고', pen: '잉크펜', synopsis: '드라마 신입 작가 나도리의 웹소설', medium: 'novel', lang: 'ko' } });
  ok(r.status === 201, T('소설 작품 만들기'));
  const nid = r.j.id;
  const novel = '---\ntitle: 나도리의 밤샘 원고\nmedium: novel\n---\n## 장면 1 · 방송국 작가실\n나도리는 귀에 꽂은 잉크펜을 빼 들었다.\n### 메모\n작가만 보는 메모\n## 장면 2 · 새벽 골목\n첫차가 지나갔다.\n';
  r = await call('PUT', `/v1/pub/works/${nid}/episodes/1`, { token, body: { ndc: novel, title: '1화 첫 대본' } });
  ok(r.status === 200 && r.j.status === 'live', T('소설 화 올리기(ndc) → live'));
  r = await call('PUT', `/v1/pub/works/${nid}/episodes/2`, { token, body: { ndc: '---\nmedium: novel\n---\n' + '가'.repeat(400000), title: '너무 긺' } });
  ok(r.status === 400, T('소설 화 1MB 넘으면 거절'));
  r = await call('GET', '/v1/pub/catalog');
  const nw = r.j.works.find(w => w.id === nid);
  ok(nw && nw.medium === 'novel' && nw.episodes.length === 1, T('목록에 소설 작품(medium novel)'));
  r = await call('GET', `/v1/pub/works/${nid}/1`);
  ok(r.status === 200 && /잉크펜을 빼 들었다/.test(r.buf.toString()) && /첫차가 지나갔다/.test(r.buf.toString()) && !/작가만 보는/.test(r.buf.toString()), T('소설 화 읽기: 본문 그대로, 메모는 빠짐'));
  // 예전 소설: 화 머리말에 medium이 없음(작품설정.md에만) → 작품 매체로 소설 줄이기, 본문 지킴
  r = await call('PUT', `/v1/pub/works/${nid}/episodes/3`, { token, body: { ndc: '---\nformat: ndc\ntitle: 나도리의 밤샘 원고\nepisode: 3\n---\n## 장면 1 · 편집실\n나도리는 대본 첫 장을 다시 읽었다.\n\n두 번째 문단도 남아야 한다.\n### 메모\n작가 메모\n## 장면 2 · 옥상\n바람이 불었다.\n', title: '3화' } });
  ok(r.status === 200, T('머리말에 medium 없는 소설 화 올리기'));
  { const t = (await call('GET', `/v1/pub/works/${nid}/3`)).buf.toString();
    ok(/대본 첫 장을 다시 읽었다/.test(t) && /두 번째 문단도 남아야 한다/.test(t) && /바람이 불었다/.test(t) && !/작가 메모/.test(t) && /medium: novel/.test(t), T('머리말에 medium 없어도 문단이 모두 남음(작품 매체 먼저), 메모만 빠짐')); }
  await call('DELETE', `/v1/pub/works/${nid}/episodes/3`, { token });
  // 영상: medium video 작품 → mp4 blob → 화(ndc: 컷마다 - 영상:, 영상 없는 컷은 - 채택: 그림) → 목록 medium video → img 주소로 mp4
  const mp4 = b => Buffer.concat([Buffer.alloc(4), Buffer.from('ftypisom'), Buffer.from(b)]);
  const v1 = mp4('나도리 영상 컷 1'), vh = hash(v1);
  r = await call('PUT', '/v1/pub/blobs/' + vh, { token, raw: v1 });
  ok(r.status === 200 && r.j.path === `assets/${vh}.mp4`, T('영상 blob 올리기 → assets/<해시>.mp4'));
  const big = mp4('x'.repeat(30 * MB));
  ok((await call('PUT', '/v1/pub/blobs/' + hash(big), { token, raw: big })).j.error === 'bad_image', T('영상 30MB 넘으면 거절'));
  r = await call('POST', '/v1/pub/works', { token, body: { rights: true, title: '나도리 출근 영상', pen: '잉크펜', medium: 'video', cover: `assets/${hs[0]}.webp` } });
  ok(r.status === 201, T('영상 작품 만들기'));
  const vid = r.j.id;
  ok((await call('POST', '/v1/pub/works', { token, body: { rights: true, title: '영상 표지', pen: '잉크펜', medium: 'video', cover: `assets/${vh}.mp4` } })).j.error === 'bad_path', T('영상은 표지로 못 씀'));
  r = await call('PUT', `/v1/pub/works/${vid}/episodes/2`, { token, body: { ndc: `---\ntitle: 나도리 출근 영상\nepisode: 2\nmedium: video\n---\n### 1\n#### 결과\n- 영상: ![](assets/${vh}.mp4)\n`, title: '' } });
  ok(r.status === 200 && r.j.status === 'live', T('영상 화: 머리말 medium video·빈 화 제목도 됨'));
  await call('DELETE', `/v1/pub/works/${vid}/episodes/2`, { token });
  r = await call('GET', '/v1/pub/mine', { token });
  ok(['webtoon', 'novel', 'video'].every(m => r.j.works.some(w => w.medium === m)) && r.j.works.find(w => w.id === vid).medium === 'video', T('GET mine: 작품마다 medium (웹툰·소설·영상 따로)'));
  r = await call('PUT', `/v1/pub/works/${vid}/episodes/1`, { token, body: { ndc: `---\ntitle: 나도리 출근 영상\n---\n### 1\n#### 결과\n- 영상: ![](assets/${vh}.mp4)\n### 2\n#### 결과\n- 채택: ![](assets/${hs[0]}.webp)\n`, title: '1화 첫 출근' } });
  ok(r.status === 200 && r.j.status === 'live', T('영상 화 올리기 → live'));
  r = await call('GET', '/v1/pub/catalog');
  const vw = r.j.works.find(w => w.id === vid);
  ok(vw && vw.medium === 'video' && vw.episodes.length === 1 && vw.episodes[0].thumb === `assets/${hs[0]}.webp`, T('목록에 medium video, 미리보기는 mp4 건너뛰고 그림'));
  r = await call('GET', `/v1/pub/works/${vid}/1`);
  ok(r.status === 200 && r.buf.toString().includes(`- 영상: ![](assets/${vh}.mp4)`) && r.buf.toString().includes(`assets/${hs[0]}.webp`), T('영상 화 글: 영상 줄·그림 줄 그대로'));
  r = await call('GET', `/v1/pub/img/${vh}.mp4`);
  ok(r.status === 200 && r.buf.equals(v1) && r.h.get('content-type') === 'video/mp4', T('img 주소로 mp4 받기'));
  // 조회수 (작가 아닌 독자 한 사람이 같은 날 두 번 → 1회)
  const reader = await login('reader@example.com', ['points']);
  await call('GET', `/v1/pub/works/${id}/1`, { token: reader }); await call('GET', `/v1/pub/works/${id}/1`, { token: reader });
  r = await call('GET', '/v1/pub/stats', { token });
  ok(r.status === 200 && r.j.works[0].episodes.find(e => e.n === 1).views >= 1, T('조회수 기록'));
  // 오래된 안 쓰는 그림 정리 (하루 지난 것)
  clock += 31 * DAY; pub.tidy(); await tick(); await tick();
  ok(!pstore.hasBlob(h4) && pstore.hasBlob(hs[0]) && !pstore.hasBlob(hs[2]), T('tidy: 내린 화(30일)·아무도 안 쓰는 그림 지움, 쓰는 그림은 둠'));
  await extra({ h4, hs });
}

(async () => {
  await flow('메모리', createPubStore());
  const kv = kvFor(), r2 = fakeR2();
  await flow('DO kv + R2', createKvPubStore(kv, r2), async ({ h4, hs }) => {
    ok(r2.m.has('pub/' + hs[0]) && !r2.m.has('pub/' + h4), '[DO kv + R2] 그림 바이트는 R2 pub/<해시>, 지운 것은 R2에서도 지움');
    ok(kv.list('pub:').every(([, v]) => !/RIFF/.test(v)), '[DO kv + R2] kv에는 그림 바이트를 넣지 않음');
    ok(kv.list('pub:w:').length === 3 && kv.list('ps:').length === 0, '[DO kv + R2] 게시 표는 pub: 앞머리 (이용권 ps: 등과 안 섞임)');
  });

  // 실제 HTTP: node server/index.js 와 같은 start()
  const { start } = require('../server/index');
  const server = await start({ port: 0, providers: { text: mock, image: { mock } }, cloud: null });
  const base = 'http://127.0.0.1:' + server.address().port;
  try {
    const F = (p, o = {}) => fetch(base + p, o);
    const code = (await (await F('/v1/auth/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nadori@example.com' }) })).json()).devCode;
    const token = (await (await F('/v1/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'nadori@example.com', code, scopes: ['ai', 'cloud', 'pub'] }) })).json()).token;
    const H = { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
    const b = webp('HTTP 나도리'), h = hash(b);
    const miss = await (await F('/v1/pub/blobs/missing', { method: 'POST', headers: H, body: JSON.stringify({ hashes: [h] }) })).json();
    const put = await F('/v1/pub/blobs/' + h, { method: 'PUT', headers: { authorization: H.authorization }, body: b });
    const w = await (await F('/v1/pub/works', { method: 'POST', headers: H, body: JSON.stringify({ rights: true, title: '나도리 HTTP', pen: '잉크펜', medium: 'webtoon' }) })).json();
    const ep = await (await F(`/v1/pub/works/${w.id}/episodes/1`, { method: 'PUT', headers: H, body: JSON.stringify({ images: [`assets/${h}.webp`], title: '1화' }) })).json();
    const cat = await (await F('/v1/pub/catalog', { headers: { origin: 'null' } })).json();
    const img = Buffer.from(await (await F(`/v1/pub/img/${h}.webp`)).arrayBuffer());
    ok(miss.missing[0] === h && put.status === 200 && w.id && ep.status === 'live' && cat.works.some(x => x.id === w.id) && img.equals(b), '[node server/index.js] HTTP로 끝까지: missing → PUT → works → episodes → catalog → img');
    const nw = await (await F('/v1/pub/works', { method: 'POST', headers: H, body: JSON.stringify({ rights: true, title: '나도리 HTTP 소설', pen: '잉크펜', medium: 'novel' }) })).json();
    const nep = await (await F(`/v1/pub/works/${nw.id}/episodes/1`, { method: 'PUT', headers: H, body: JSON.stringify({ ndc: '---\nmedium: novel\n---\n## 장면 1\n나도리가 첫 대본을 넘겼다.\n', title: '1화' }) })).json();
    const ntext = await (await F(`/v1/pub/works/${nw.id}/1`)).text();
    ok(nep.status === 'live' && /첫 대본을 넘겼다/.test(ntext), '[node server/index.js] HTTP로 소설 화 올리기 → 읽기');
    const opt = await F('/v1/pub/works', { method: 'OPTIONS', headers: { origin: 'null' } });
    ok(opt.status === 204 && opt.headers.get('access-control-allow-origin') === 'null', '[node server/index.js] 시험판은 file://(출처 null) 나도보드도 허락');
  } finally { server.close(); }
})();
