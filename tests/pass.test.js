// 나도 AI 이용권: 발행(관리자만) → 코드 넣기 → 평생권 매달 채움 / 기간권 끝남 → 취소, 보안(해시만·한 번만·틀리면 막음)
'use strict';
const fs = require('fs'), path = require('path');
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { createKvStore, memKv } = require('../server/store-kv');
const { newCode, normalize, ABC } = require('../server/passes');
const pricing = require('../server/pricing');
const mock = require('../server/providers/mock');
const tool = require('../server/tools/pass');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

const DAY = 86400000, ADMIN = require('crypto').randomBytes(32).toString('base64');
let clock = 1_800_000_000_000;
const mk = (store, adminKey = ADMIN) => {
  const h = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true, adminKey });
  return async (method, p, { body, token, admin } = {}) => {
    const headers = { 'content-type': 'application/json' };
    if (token) headers.authorization = 'Bearer ' + token;
    if (admin) headers.authorization = 'Admin ' + admin;
    const r = await h(new Request('http://x' + p, { method, headers, body: body ? JSON.stringify(body) : undefined }));
    return { status: r.status, j: await r.json() };
  };
};

(async () => {
  /* 1. 코드 모양 */
  const codes = Array.from({ length: 200 }, newCode);
  ok(codes.every(c => /^NADO-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(c)) && !codes.some(c => /[0O1I]/.test(c.slice(5))), '코드 형식 NADO-XXXX-XXXX-XXXX, 0·O·1·I 없음');
  ok(new Set(codes).size === 200 && ABC.length === 32, '충분히 무작위 (32글자 × 12 = 60비트)');
  const c0 = codes[0];
  ok(normalize(c0.toLowerCase().replace(/-/g, ' ')) === c0.slice(5).replace(/-/g, '') && normalize(c0.slice(5)) && !normalize('NADO-0000-AAAA-BBBB'), '옮겨 적은 코드: 소문자·띄어쓰기·NADO 빼도 됨, 없는 글자는 거절');

  const store = createStore(), call = mk(store);
  const login = async email => {
    const s = await call('POST', '/v1/auth/start', { body: { email } });
    const v = await call('POST', '/v1/auth/verify', { body: { email, code: s.j.devCode } });
    clock += 61000;
    return v.j.token;
  };

  /* 2. 관리자만 발행 */
  ok((await call('POST', '/v1/admin/passes', { body: { type: 'lifetime' } })).status === 403, '키 없이 발행 → 거절');
  ok((await call('POST', '/v1/admin/passes', { body: { type: 'lifetime' }, admin: ADMIN + 'x' })).status === 403, '틀린 관리자 키 → 거절');
  const userTok = await login('writer@example.com');
  ok((await call('POST', '/v1/admin/passes', { body: { type: 'lifetime' }, token: userTok })).status === 403, '일반 로그인 토큰으로는 발행 못 함');
  ok((await mk(createStore(), '')('GET', '/v1/admin/passes', { admin: 'anything' })).status === 404, '관리자 키를 설정하지 않은 서버는 관리자 주소가 없음');
  ok((await call('POST', '/v1/admin/passes', { body: { type: 'days', count: 51 }, admin: ADMIN })).status === 400
    && (await call('POST', '/v1/admin/passes', { body: { type: 'days', plan: 'free' }, admin: ADMIN })).status === 400
    && (await call('POST', '/v1/admin/passes', { body: { type: 'gold' }, admin: ADMIN })).status === 400, '발행 값 검사 (개수 50까지·무료 요금제 안 됨·종류)');

  let r = await call('POST', '/v1/admin/passes', { body: { type: 'lifetime', count: 3, note: '회사 작가' }, admin: ADMIN });
  ok(r.status === 200 && r.j.codes.length === 3 && r.j.plan === 'pass' && r.j.credits === 2700, '평생권 3개 발행 (기본: 이용권 요금제·월 2700)');
  const life = r.j.codes;
  r = await call('POST', '/v1/admin/passes', { body: { type: 'days', count: 2 }, admin: ADMIN });
  ok(r.j.days === 3 && r.j.credits === 300 && r.j.plan === 'pass', '기간권 발행 (기본: 3일·300)');
  let days = r.j.codes;
  const dump = JSON.stringify(store.passes());
  ok(![...life, ...days].some(c => dump.includes(c.code) || dump.includes(c.code.slice(5).replace(/-/g, ''))), '서버에는 코드 원문 없이 해시만');
  r = await call('GET', '/v1/admin/passes', { admin: ADMIN });
  ok(r.j.items.length === 5 && r.j.items.every(p => p.status === 'ready' && p.tail.length === 4 && !('code' in p)), '목록: 끝 4글자·상태만 (원문 없음)');

  /* 3. 평생권 넣기 */
  r = await call('POST', '/v1/pass/redeem', { token: userTok, body: { code: life[0].code.toLowerCase() } });
  ok(r.status === 200 && r.j.plan === 'pass' && r.j.pass.type === 'lifetime' && r.j.credits === 50 + 2700, '평생권 넣기 → 이용권 요금제(영상·고급 모델 포함), 체험 50 + 2700');
  ok(r.j.pass.nextRefill === clock + 30 * DAY && !r.j.pass.until, '다음 채움 날짜(30일 뒤) 표시, 끝나는 날 없음');
  ok((await call('POST', '/v1/pass/redeem', { token: userTok, body: { code: life[0].code } })).j.error === 'pass_used', '같은 코드 다시 → 이미 넣음');
  ok((await call('POST', '/v1/pass/redeem', { token: userTok, body: { code: life[1].code } })).j.error === 'pass_active', '평생권 쓰는 중에는 다른 이용권 안 받음');
  const other = await login('other@example.com');
  r = await call('POST', '/v1/pass/redeem', { token: other, body: { code: life[0].code } });
  ok(r.status === 400 && r.j.error === 'bad_pass', '남이 쓴 코드는 "맞지 않음" (계정에 묶임, 있는지도 알려 주지 않음)');
  // AI 사용 → 매달 다시 채움(쌓이지 않음)
  r = await call('POST', '/v1/ai/text', { token: userTok, body: { task: 'outline', input: '시놉시스', requestId: 'pass-req-1' } });
  ok(r.status === 200, '평생권으로 나도 AI 쓰기');
  store.addLedger({ at: clock, email: 'writer@example.com', kind: 'use', amount: -2000, task: 'test' });
  clock += 30 * DAY;
  let wt = await login('writer@example.com'); // 기기 토큰은 30일 안 쓰면 끝나서 다시 로그인
  r = await call('GET', '/v1/me', { token: wt });
  ok(r.j.credits === 2700 && r.j.pass.nextRefill > clock, '30일 지나면 2700까지 다시 채움');
  const after = r.j.credits;
  clock += 30 * DAY;
  wt = await login('writer@example.com');
  r = await call('GET', '/v1/me', { token: wt });
  ok(r.j.credits === after, '안 쓰고 한 달 더 지나도 2700 그대로 (다음 달로 쌓이지 않음)');
  clock += 365 * DAY;
  wt = await login('writer@example.com');
  r = await call('GET', '/v1/me', { token: wt });
  ok(r.j.plan === 'pass' && r.j.pass && r.j.periodEnd > clock + 100 * 365 * DAY, '1년 뒤에도 평생권 그대로');
  // 다시 로그인해도 (새 토큰 — 수명은 90일) 이용권 유지
  const userTok2 = await login('writer@example.com');
  ok((await call('GET', '/v1/me', { token: userTok2 })).j.pass.type === 'lifetime', '다시 로그인해도 이용권 유지');

  /* 4. 기간권 */
  const other2 = await login('other@example.com');
  const oldDays = days; // 처음 발행한 것은 넣는 기한(30일)이 지났으므로 새로 발행
  days = (await call('POST', '/v1/admin/passes', { body: { type: 'days', count: 2 }, admin: ADMIN })).j.codes;
  r = await call('POST', '/v1/pass/redeem', { token: other2, body: { code: days[0].code } });
  ok(r.status === 200 && r.j.plan === 'pass' && r.j.pass.until === clock + 3 * DAY && r.j.credits === 50 + 300, '기간권 넣기 → 3일, 300 크레딧');
  r = await call('POST', '/v1/ai/text', { token: other2, body: { task: 'outline', input: '시놉시스', requestId: 'pass-req-2' } });
  ok(r.status === 200, '기간권으로 나도 AI 쓰기');
  clock += 3 * DAY;
  r = await call('GET', '/v1/me', { token: other2 });
  ok(r.j.plan === 'free' && !r.j.pass && r.j.credits <= 50, '3일 지나면 끝: 무료로 돌아가고 남은 이용권 크레딧은 사라짐');
  ok(store.auditOf('other@example.com').some(a => a.kind === 'pass_end' && a.why === 'expired'), '보안 기록에 이용권 끝 남김');

  /* 5. 넣는 기한·틀리면 막음 */
  clock += 31 * DAY;
  const other3 = await login('other@example.com');
  ok((await call('POST', '/v1/pass/redeem', { token: other3, body: { code: oldDays[1].code } })).j.error === 'pass_late', '넣는 기한(30일) 지나면 못 넣음');
  const tryer = await login('tryer@example.com');
  const life2 = (await call('POST', '/v1/admin/passes', { body: { type: 'lifetime' }, admin: ADMIN })).j.codes[0];
  for (let i = 0; i < 5; i++) await call('POST', '/v1/pass/redeem', { token: tryer, body: { code: newCode() } });
  r = await call('POST', '/v1/pass/redeem', { token: tryer, body: { code: life2.code } });
  ok(r.status === 429 && r.j.error === 'wait', '5번 틀리면 맞는 코드도 잠깐 막음');
  clock += 16 * 60000;
  r = await call('POST', '/v1/pass/redeem', { token: tryer, body: { code: life2.code } });
  ok(r.status === 200 && r.j.pass.type === 'lifetime', '15분 뒤에는 다시 넣을 수 있음');

  /* 6. 취소 */
  r = await call('POST', '/v1/admin/passes', { body: { type: 'days', count: 1 }, admin: ADMIN });
  const fresh = r.j.codes[0];
  await call('POST', '/v1/admin/passes/revoke', { body: { id: fresh.id }, admin: ADMIN });
  const n3 = await login('n3@example.com');
  ok((await call('POST', '/v1/pass/redeem', { token: n3, body: { code: fresh.code } })).j.error === 'bad_pass', '취소한 코드는 못 씀');
  r = await call('POST', '/v1/admin/passes/revoke', { body: { id: life2.id }, admin: ADMIN });
  ok(r.status === 200 && r.j.status === 'revoked', '쓰고 있는 평생권 취소');
  r = await call('GET', '/v1/me', { token: tryer });
  ok(r.j.plan === 'free' && !r.j.pass && r.j.credits <= 50, '취소하면 바로 끝남 (무료로, 이용권 크레딧 거둠)');
  r = await call('GET', '/v1/admin/passes', { admin: ADMIN });
  ok(r.j.items.find(p => p.id === life[0].id).status === 'used' && r.j.items.find(p => p.id === oldDays[1].id).status === 'expired', '목록 상태: 사용 중·기한 지남·취소됨');

  /* 7. 읽기 전용 기기·정책 */
  const s = await call('POST', '/v1/auth/start', { body: { email: 'ro@example.com' } });
  const ro = (await call('POST', '/v1/auth/verify', { body: { email: 'ro@example.com', code: s.j.devCode, scopes: ['cloud:read'] } })).j.token;
  ok((await call('POST', '/v1/pass/redeem', { token: ro, body: { code: life[1].code } })).status === 403, '클라우드 읽기 전용 기기로는 이용권 못 넣음');
  r = await call('POST', '/v1/ai/image', { token: await login('writer@example.com'), body: { prompt: 'nude', tier: 'standard', requestId: 'pass-req-3' } });
  ok(r.status === 422 && r.j.error === 'rejected_policy', '이용권이어도 정책 검사·15세 상한 그대로');

  /* 8. 실제 서버 저장소(kv)에서도 */
  const kv = memKv(), call2 = mk(createKvStore(kv));
  r = await call2('POST', '/v1/admin/passes', { body: { type: 'days' }, admin: ADMIN });
  const s2 = await call2('POST', '/v1/auth/start', { body: { email: 'kv@example.com' } });
  const t2 = (await call2('POST', '/v1/auth/verify', { body: { email: 'kv@example.com', code: s2.j.devCode } })).j.token;
  const r2 = await call2('POST', '/v1/pass/redeem', { token: t2, body: { code: r.j.codes[0].code } });
  ok(r2.j.pass && r2.j.pass.type === 'days' && kv.list('ps:').length === 1, 'kv 저장소: 발행·넣기');
  const t3 = await (async () => { const a = await call2('POST', '/v1/auth/start', { body: { email: 'kv2@example.com' } }); return (await call2('POST', '/v1/auth/verify', { body: { email: 'kv2@example.com', code: a.j.devCode } })).j.token; })();
  ok((await mk(createKvStore(kv))('POST', '/v1/pass/redeem', { token: t3, body: { code: r.j.codes[0].code } })).j.error === 'bad_pass', 'kv 저장소: 서버를 다시 켜도 쓴 코드는 쓴 코드');

  /* 9. 발행 도구 */
  const lines = [];
  const viaApp = mk(createStore());
  const fakeFetch = async (u, init) => {
    const p = new URL(u).pathname, x = await viaApp(init.method, p, { body: init.body && JSON.parse(init.body), admin: init.headers.authorization.slice(6) });
    return { ok: x.status < 300, status: x.status, json: async () => x.j };
  };
  const out = await tool.main(['issue', '--type', 'days', '--count', '2', '--days', '7', '--credits', '500', '--redeem-days', '10', '--note', '지망생'], { fetch: fakeFetch, log: l => lines.push(l), key: ADMIN });
  ok(out.codes.length === 2 && out.days === 7 && out.credits === 500 && lines.join('\n').includes(out.codes[0].code) && /한 번만/.test(lines.join('\n')), '도구: 발행하면 코드를 한 번 보여 줌 (기간·크레딧 바꾸기)');
  lines.length = 0;
  await tool.main(['list'], { fetch: fakeFetch, log: l => lines.push(l), key: ADMIN });
  ok(lines.length === 2 && !lines.join('').includes(out.codes[0].code) && lines.every(l => /안 씀/.test(l)), '도구: 목록에는 코드 원문 없음');
  await tool.main(['revoke', out.codes[0].id], { fetch: fakeFetch, log: l => lines.push(l), key: ADMIN });
  ok(/취소/.test(lines.at(-1)), '도구: 취소');
  let e = null; try { await tool.main(['list', '--api', 'http://evil.example'], { fetch: fakeFetch, key: ADMIN, log() { } }); } catch (x) { e = x; }
  ok(e && /https/.test(e.message), '도구: https 주소(또는 내 컴퓨터)만');

  /* 10. 비밀값이 코드에 없음 */
  const src = ['server/passes.js', 'server/tools/pass.js', 'server/tools/secret.js', 'server/worker.mjs', 'server/wrangler.toml'].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
  ok(!/NADO_ADMIN_KEY\s*=\s*["'][^"']+/.test(src) && /env\.NADO_ADMIN_KEY/.test(src) && /ProtectedData\]::Protect/.test(src), '관리자 키는 비밀값·잠근 예비본에서만 (코드에 값 없음)');
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });

// 대표 무제한권 (owner): 크레딧 때문에 막히지 않음, 하나만, 하루 많이 쓰면 관리자 알림, 분당 한도·정책은 그대로, 끊으면 모두 거둠
(async () => {
  let t = 1_900_000_000_000;
  const alerts = [], st = createStore();
  const h = createApp({ store: st, providers: { text: mock, image: { mock } }, now: () => t, dev: true, adminKey: ADMIN, alert: e => alerts.push(e) });
  const c = async (method, p, { body, token, admin } = {}) => {
    const headers = { 'content-type': 'application/json' };
    if (token) headers.authorization = 'Bearer ' + token; if (admin) headers.authorization = 'Admin ' + admin;
    const r = await h(new Request('http://x' + p, { method, headers, body: body ? JSON.stringify(body) : undefined }));
    return { status: r.status, j: await r.json() };
  };
  let r = await c('POST', '/v1/admin/passes', { body: { type: 'owner', note: '대표' }, admin: ADMIN });
  ok(r.status === 200 && r.j.codes.length === 1, '대표 무제한권 발행');
  const code = r.j.codes[0];
  ok((await c('POST', '/v1/admin/passes', { body: { type: 'owner' }, admin: ADMIN })).status === 400, '무제한권은 하나만 (취소 전에는 또 못 만듦)');
  ok((await c('POST', '/v1/admin/passes', { body: { type: 'owner', count: 2 }, admin: ADMIN })).status === 400, '무제한권 여러 개 발행 거절');
  const s = await c('POST', '/v1/auth/start', { body: { email: 'owner@example.com' } });
  const tok = (await c('POST', '/v1/auth/verify', { body: { email: 'owner@example.com', code: s.j.devCode } })).j.token;
  r = await c('POST', '/v1/pass/redeem', { token: tok, body: { code: code.code } });
  ok(r.status === 200 && r.j.pass.type === 'owner' && r.j.pass.unlimited && r.j.credits >= pricing.PASSES.owner.floor, '무제한권 넣기 → 크레딧 바닥 위로 채움, unlimited 표시');
  // 많이 써도 다시 채워져 막히지 않음
  st.addLedger({ at: t, email: 'owner@example.com', kind: 'use', amount: -(r.j.credits - 5), task: 'big' });
  r = await c('GET', '/v1/me', { token: tok });
  ok(r.j.credits >= pricing.PASSES.owner.floor, '거의 다 써도 다음 요청에 다시 채움 (무제한)');
  ok(alerts.some(a => a.reason === 'owner_daily_spend' && a.krw > 50000), '하루 원가 5만 원 넘게 쓰면 관리자 알림');
  const n = alerts.length;
  await c('GET', '/v1/me', { token: tok });
  ok(alerts.length === n, '알림은 하루 한 번');
  r = await c('POST', '/v1/ai/text', { token: tok, body: { task: 'outline', input: '시놉시스', requestId: 'owner-req-1' } });
  ok(r.status === 200, '무제한권으로 AI 쓰기');
  r = await c('POST', '/v1/ai/image', { token: tok, body: { prompt: 'nude', tier: 'standard', requestId: 'owner-req-2' } });
  ok(r.j.error === 'rejected_policy', '무제한권도 정책 검사·15세 상한 그대로');
  let limited = false;
  for (let i = 0; i < 40 && !limited; i++) limited = (await c('POST', '/v1/ai/text', { token: tok, body: { input: 'a', requestId: 'owner-rate-' + String(i).padStart(3, '0') } })).status === 429;
  ok(limited, '무제한권도 분당 요청 한도 그대로');
  r = await c('POST', '/v1/pass/redeem', { token: tok, body: { code: 'NADO-AAAA-BBBB-CCCC' } });
  // 끊기
  await c('POST', '/v1/admin/passes/revoke', { body: { id: code.id }, admin: ADMIN });
  r = await c('GET', '/v1/me', { token: tok });
  ok(!r.j.pass && r.j.credits <= 0 && r.j.plan === 'free', '무제한권을 끊으면 채워 둔 크레딧을 모두 거둠');
  ok((await c('POST', '/v1/admin/passes', { body: { type: 'owner' }, admin: ADMIN })).status === 200, '끊은 뒤에는 새 무제한권을 만들 수 있음');
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });

// 관리자가 코드를 계정에 바로 붙이기 (코드 칸이 없는 앱을 쓰는 사람용)
(async () => {
  const st = createStore(), c0 = mk(st);
  const s = await c0('POST', '/v1/auth/start', { body: { email: 'assign@example.com' } });
  const tok = (await c0('POST', '/v1/auth/verify', { body: { email: 'assign@example.com', code: s.j.devCode } })).j.token;
  const code = (await c0('POST', '/v1/admin/passes', { body: { type: 'days' }, admin: ADMIN })).j.codes[0];
  ok((await c0('POST', '/v1/admin/passes/assign', { body: { code: code.code, email: 'assign@example.com' } })).status === 403, '붙이기: 관리자 키 없으면 거절');
  ok((await c0('POST', '/v1/admin/passes/assign', { body: { code: code.code, email: 'nobody@example.com' }, admin: ADMIN })).status === 404, '붙이기: 로그인한 적 없는 메일은 거절');
  const r = await c0('POST', '/v1/admin/passes/assign', { body: { code: code.code, email: 'Assign@Example.com' }, admin: ADMIN });
  ok(r.status === 200 && r.j.pass && r.j.pass.type === 'days', '붙이기: 관리자가 계정에 이용권을 붙임');
  ok((await c0('GET', '/v1/me', { token: tok })).j.pass.type === 'days', '붙인 이용권이 그 계정의 앱에 바로 보임');
  ok(st.auditOf('assign@example.com').some(a => a.kind === 'pass_assign'), '보안 기록에 관리자 붙이기 남김');
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });

// 자유이용권 (free): 행사·베타테스터용, 여러 장, 크레딧 무제한, 쓸 수 있는 날·하루 한도를 고름, 끝나면 모두 거둠
(async () => {
  let t = 1_950_000_000_000;
  const st = createStore();
  const h = createApp({ store: st, providers: { text: mock, image: { mock } }, now: () => t, dev: true, adminKey: ADMIN, alert: () => { } });
  const c = async (method, p, { body, token, admin } = {}) => {
    const headers = { 'content-type': 'application/json' };
    if (token) headers.authorization = 'Bearer ' + token; if (admin) headers.authorization = 'Admin ' + admin;
    const r = await h(new Request('http://x' + p, { method, headers, body: body ? JSON.stringify(body) : undefined }));
    return { status: r.status, j: await r.json() };
  };
  const login = async email => { const s = await c('POST', '/v1/auth/start', { body: { email } }); return (await c('POST', '/v1/auth/verify', { body: { email, code: s.j.devCode } })).j.token; };
  let r = await c('POST', '/v1/admin/passes', { body: { type: 'free', count: 3, days: 2, daily: 500, note: '베타' }, admin: ADMIN });
  ok(r.status === 200 && r.j.codes.length === 3 && r.j.daily === 500 && r.j.days === 2 && r.j.plan === 'pass', '자유이용권 여러 장 발행 (2일·하루 500)');
  ok((await c('POST', '/v1/admin/passes', { body: { type: 'free', daily: -1 }, admin: ADMIN })).status === 400, '하루 한도는 0 이상');
  ok((await c('POST', '/v1/admin/passes', { body: { type: 'free', days: 1828 }, admin: ADMIN })).status === 400, '자유이용권 날도 5년까지');
  const tok = await login('beta@example.com'), TRIAL = pricing.PLANS.free.trialCredits || 0;
  r = await c('POST', '/v1/pass/redeem', { token: tok, body: { code: r.j.codes[0].code } });
  ok(r.status === 200 && r.j.pass.type === 'free' && r.j.pass.unlimited && r.j.pass.daily === 500 && r.j.pass.until === t + 2 * DAY && r.j.credits === 500 + TRIAL, '넣으면 하루 한도만큼 채움 (가입 체험 크레딧은 따로), 끝나는 날 표시');
  st.addLedger({ at: t, email: 'beta@example.com', kind: 'use', amount: -300, task: 'x' });
  r = await c('GET', '/v1/me', { token: tok });
  ok(r.j.credits === 200 + TRIAL, '오늘 쓴 만큼은 다시 채우지 않음 (한도 500 − 300)');
  st.addLedger({ at: t, email: 'beta@example.com', kind: 'use', amount: -200, task: 'y' });
  r = await c('GET', '/v1/me', { token: tok });
  ok(r.j.credits === TRIAL, '하루 한도를 다 쓰면 그날은 더 채우지 않음');
  t += DAY;
  r = await c('GET', '/v1/me', { token: tok });
  ok(r.j.credits === 500 && r.j.pass, '다음 날 다시 한도까지 채움');
  t += DAY + 1000;
  r = await c('GET', '/v1/me', { token: tok });
  ok(!r.j.pass && r.j.plan === 'free' && r.j.credits <= 0, '날이 끝나면 이용권 끝, 채운 크레딧 모두 거둠');
  // 끝 없음 · 한도 없음
  r = await c('POST', '/v1/admin/passes', { body: { type: 'free', days: 0, note: '초대' }, admin: ADMIN });
  const tok2 = await login('vip@example.com');
  r = await c('POST', '/v1/pass/redeem', { token: tok2, body: { code: r.j.codes[0].code } });
  ok(r.status === 200 && r.j.pass.until === 0 && r.j.credits >= pricing.PASSES.owner.floor, '끝 없는 자유이용권: 크레딧 무제한으로 채움');
  const more = await c('POST', '/v1/admin/passes', { body: { type: 'days', days: 3 }, admin: ADMIN });
  ok((await c('POST', '/v1/pass/redeem', { token: tok2, body: { code: more.j.codes[0].code } })).j.error === 'pass_active', '끝 없는 자유이용권을 쓰는 중에는 다른 이용권을 넣지 않음');
  const list = (await c('GET', '/v1/admin/passes', { admin: ADMIN })).j.items.filter(p => p.type === 'free');
  ok(list.length === 4 && list.some(p => p.daily === 500) && list.filter(p => p.status === 'used').length === 2, '관리자 목록에 자유이용권·하루 한도·상태');
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });
