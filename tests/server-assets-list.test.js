// 내 AI 결과물 목록 (GET /v1/assets): 앱이 꺼지거나 다시 깔려 저장 전 그림을 잃어도 서버(180일 보관)에서 다시 받기
// 2026-12-01 대표님: 거북이날다 1화 [전체 만들기] 중 설치판이 다시 깔려 그림이 모두 사라짐 → 다시 받기
'use strict';
const { createApp } = require('../server/core');
const { createKvStore, memKv } = require('../server/store-kv');
const { createStore } = require('../server/store');
const { createFal } = require('../server/providers/fal');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

for (const [label, makeStore] of [['kv 저장소', () => createKvStore(memKv())], ['메모리 저장소', () => createStore()]]) (async () => {
  let t = Date.UTC(2026, 11, 1, 12);
  const fal = createFal({ apiKey: 'k', fetch: async () => new Response(JSON.stringify({ images: [{ url: 'data:image/png;base64,' + PNG }] })) });
  const app = createApp({ store: makeStore(), providers: { text: mock, image: fal }, dev: true, now: () => t });
  const call = async (m, p, body, token) => { const x = await app(new Request('http://x' + p, { method: m, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) })); return { status: x.status, j: x.headers.get('content-type')?.includes('json') ? await x.json() : null }; };
  const login = async e => { const s = await call('POST', '/v1/auth/start', { email: e }); const tk = (await call('POST', '/v1/auth/verify', { email: e, code: s.j.devCode })).j.token; t += 61000; return tk; };
  const a = await login('a@x.com'), b = await login('b@x.com');
  const ids = [];
  for (let i = 0; i < 3; i++) { t += 60000; ids.push((await call('POST', '/v1/ai/image', { prompt: '컷 ' + i, requestId: 'list-img-' + label.length + i }, a)).j.assetId); }
  t += 60000; await call('POST', '/v1/ai/image', { prompt: '남의 것', requestId: 'list-img-b' + label.length }, b);
  let r = await call('GET', '/v1/assets', null, a);
  const it = r.j.items || [];
  ok(r.status === 200 && it.length === 3 && it.map(x => x.id).join() === ids.slice().reverse().join() && it.every((x, k) => k === 0 || it[k - 1].at >= x.at), `${label}: 내 결과물만, 최신순`);
  ok(it.every(x => x.type === 'image/png' && x.size > 0 && x.url === '/v1/assets/' + x.id && x.model && !('data' in x) && !('email' in x)) && r.j.keepDays === 180, `${label}: id·만든 때·종류·크기·모델·받을 주소 (그림 데이터·이메일 없음), 보관 180일`);
  r = await call('GET', '/v1/assets?since=' + it[1].at + '&limit=1', null, a);
  ok(r.j.items.length === 1 && r.j.items[0].id === it[0].id, `${label}: since·limit`);
  ok((await call('GET', '/v1/assets', null, null)).status === 401, `${label}: 로그인 없으면 못 봄`);
  ok((await call('GET', '/v1/assets/' + ids[0], null, b)).status === 404, `${label}: 남의 결과물은 받을 수 없음`);
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });
