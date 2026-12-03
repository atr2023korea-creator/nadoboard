// 나도컷 작가 페이지 서버 시험: 서버 본체에 붙인 게시(/v1/pub) → 조회수·유료 조회수 집계 → 작가 통계(본인 작품만, 독자는 403) → 내가 작가인지
'use strict';
const crypto = require('crypto');
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const mock = require('../server/providers/mock');
const { createPub } = require('../pub/server');
const { createPubStore } = require('../pub/store');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

let clock = Date.parse('2026-12-02T03:00:00Z');   // 한국 시간 낮 12시
const DAY = 86400000;
const pstore = createPubStore();
const pub = createPub({ store: pstore, now: () => clock });
const handle = createApp({ store: createStore(), providers: { text: mock, image: { mock } }, now: () => clock, dev: true, pub });
async function call(method, p, { token, body, raw, ip } = {}) {
  const headers = {};
  if (token) headers.authorization = 'Bearer ' + token;
  if (ip) headers['cf-connecting-ip'] = ip;
  const r = await handle(new Request('http://localhost' + p, { method, headers, body: raw || (body ? JSON.stringify(body) : undefined) }));
  const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch { }
  return { status: r.status, body: j, text };
}
async function login(email, scopes) {
  const s = await call('POST', '/v1/auth/start', { body: { email } });
  const v = await call('POST', '/v1/auth/verify', { body: { email, code: s.body.devCode, device: '시험', scopes } });
  clock += 61000;
  return v.body.token;
}
const webp = s => Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.from(s)]);

(async () => {
  const writer = await login('writer@example.com', ['ai', 'cloud', 'pub']);
  const reader = await login('reader@example.com', ['points']);
  const writerWeb = await login('writer@example.com', ['points']);   // 작가가 나도컷 웹에서 독자 로그인으로 들어온 경우

  /* 1. 게시 (서버 본체를 거쳐) */
  const img = webp('컷'), h = crypto.createHash('sha256').update(img).digest('hex');
  ok((await call('PUT', '/v1/pub/blobs/' + h, { token: reader, raw: img })).status === 403, '독자 로그인(points 권한)으로는 게시 못 함');
  ok((await call('PUT', '/v1/pub/blobs/' + h, { token: writer, raw: img })).body.ok, '나도보드 로그인(pub 권한)으로 그림 올리기');
  const w = await call('POST', '/v1/pub/works', { token: writer, body: { slug: 'my-toon', title: '내 웹툰', pen: '나도', rights: true } });
  ok(w.status === 201, '작품 만들기');
  for (const n of [1, 2]) await call('PUT', `/v1/pub/works/my-toon/episodes/${n}`, { token: writer, body: { title: n + '화', images: [`assets/${h}.webp`], ...(n === 2 ? { price: 3 } : {}) } });
  ok((await call('GET', '/v1/pub/catalog')).body.works[0].episodes.length === 2, '공개 목록은 로그인 없이');

  /* 2. 내가 작가인지 */
  ok((await call('GET', '/v1/pub/me', { token: reader })).body.author === false, '독자: 작가 아님 → 내 정보에 작가 페이지 링크 없음');
  const me = await call('GET', '/v1/pub/me', { token: writerWeb });
  ok(me.body.author === true && me.body.works === 1 && Object.keys(me.body).sort().join() === 'author,works', '작가: 같은 계정이면 나도컷 웹 로그인에서도 작가 (돌려주는 것은 작가 여부·작품 수뿐)');
  ok((await call('GET', '/v1/pub/me')).status === 401, '로그인 안 하면 401');

  /* 3. 조회수 */
  await call('GET', '/v1/pub/works/my-toon/1', { ip: '1.1.1.1' });
  await call('GET', '/v1/pub/works/my-toon/1', { ip: '1.1.1.1' });
  await call('GET', '/v1/pub/works/my-toon/1', { ip: '2.2.2.2' });
  await call('GET', '/v1/pub/works/my-toon/1', { token: reader });
  await call('GET', '/v1/pub/works/my-toon/1', { token: writerWeb });   // 작가 본인
  let st = await call('GET', '/v1/pub/stats', { token: writerWeb });
  ok(st.status === 200 && st.body.views === 3, `같은 사람·같은 날은 1회, 작가 본인은 안 셈 (조회 ${st.body.views})`);
  const r2 = await call('GET', '/v1/pub/works/my-toon/2', { token: reader });
  ok(r2.status === 402, '유료 회차는 안 열었으면 402 (조회수에 안 넣음)');
  clock += DAY;   // 다음 날
  await call('GET', '/v1/pub/works/my-toon/1', { ip: '1.1.1.1' });
  st = await call('GET', '/v1/pub/stats', { token: writerWeb });
  ok(st.body.views === 4 && st.body.works[0].daily.slice(-2).map(x => x.views).join() === '3,1', '다음 날 같은 사람은 다시 1회, 날짜별로 나뉨');
  ok(st.body.works[0].episodes.map(e => `${e.n}:${e.views}/${e.paidViews}`).join() === '1:4/0,2:0/0', '화별 조회수·유료 조회수');

  /* 4. 유료 조회 (결제 세션이 붙일 회차 열기 흉내) */
  const pub2 = createPub({ store: pstore, now: () => clock });
  const viaPaid = (ip) => pub2.handle(new Request('http://localhost/v1/pub/works/my-toon/2'), new URL('http://localhost/v1/pub/works/my-toon/2'),
    { json: (b, s = 200) => new Response(JSON.stringify(b), { status: s }), auth: () => { throw new Error('x'); }, viewer: () => 'ip:' + ip, unlocked: async () => true });
  ok((await viaPaid('3.3.3.3')).status === 200 && (await viaPaid('4.4.4.4')).status === 200 && (await viaPaid('4.4.4.4')).status === 200, '포인트로 연 유료 회차 읽기');
  st = await call('GET', '/v1/pub/stats', { token: writerWeb });
  const e2 = st.body.works[0].episodes.find(e => e.n === 2);
  ok(e2.views === 2 && e2.paidViews === 2 && st.body.paidViews === 2, `유료 조회수 = 포인트로 열어 읽은 사람 수 (${e2.paidViews})`);

  /* 5. 작가 본인 작품만, 독자는 403 */
  const other = await login('other@example.com', ['pub']);
  await call('PUT', '/v1/pub/blobs/' + h, { token: other, raw: img });
  await call('POST', '/v1/pub/works', { token: other, body: { slug: 'other-toon', title: '남의 웹툰', pen: '남', rights: true } });
  st = await call('GET', '/v1/pub/stats', { token: writerWeb });
  ok(st.body.works.map(x => x.id).join() === 'my-toon', '통계에는 내 작품만');
  const no = await call('GET', '/v1/pub/stats', { token: reader });
  ok(no.status === 403 && no.body.error === 'not_author' && !/views/.test(no.text), '독자는 작가 통계를 못 봄 (403, 숫자 없음)');
  ok((await call('GET', '/v1/pub/stats')).status === 401, '로그인 안 하면 401');
  ok(!/@|example\.com|1\.1\.1\.1/.test(JSON.stringify(st.body)), '통계에 독자 이메일·IP 같은 개인 정보 없음');

  /* 6. 기간 */
  st = await call('GET', '/v1/pub/stats?from=2026-12-03&to=2026-12-03', { token: writerWeb });
  ok(st.body.from === '2026-12-03' && st.body.works[0].daily.length === 1 && st.body.views === 3, '기간 고르기 (하루만)');
  st = await call('GET', '/v1/pub/stats?from=2020-01-01&to=2026-12-03', { token: writerWeb });
  ok(st.body.works[0].daily.length === 366, '기간은 최대 1년');
  ok((await call('GET', '/v1/pub/stats?from=2026-12-05&to=2026-12-01', { token: writerWeb })).status === 400, '시작이 끝보다 늦으면 거절');
  ok(st.body.settle === null, '정산 예상은 자리만 (결제 연결 뒤)');
})();
