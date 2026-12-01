// 구글 로그인만: ID 토큰 서명·발급자·aud·만료·이메일 확인을 서버가 검사, 계정 키는 구글 sub, 데스크톱은 PKCE code 교환
// 진짜 구글 대신 시험용 RSA 키로 서명한 토큰과 가짜 공개 키 주소를 쓴다 (네트워크 없음)
'use strict';
const crypto = require('crypto'), fs = require('fs'), path = require('path');
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { createGoogle, loopback } = require('../server/google');
const { createCloud } = require('../cloud/server');
const { createCloudStore } = require('../cloud/store');
const { createVault } = require('../cloud/crypto');
const C = require('../cloud/client');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

let clock = 1_800_000_000_000;
const WEB = '111-web.apps.googleusercontent.com', DESK = '222-desk.apps.googleusercontent.com', DESK_SECRET = crypto.randomBytes(16).toString('hex');
const kp = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), evil = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...kp.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const b64u = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const sign = (claims, { key = kp.privateKey, kid = 'k1', alg = 'RS256' } = {}) => {
  const h = b64u({ alg, kid, typ: 'JWT' }), p = b64u(claims);
  return h + '.' + p + '.' + crypto.sign('RSA-SHA256', Buffer.from(h + '.' + p), key).toString('base64url');
};
const claims = (o = {}) => ({ iss: 'https://accounts.google.com', aud: WEB, sub: '1098765432101234567', email: 'Writer@Gmail.com', email_verified: true, iat: clock / 1000, exp: clock / 1000 + 3600, ...o });

let certsCalls = 0, lastExchange = null;
const fakeFetch = async (url, init = {}) => {
  if (url === 'https://www.googleapis.com/oauth2/v3/certs') { certsCalls++; return new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'cache-control': 'public, max-age=20000' } }); }
  if (url === 'https://oauth2.googleapis.com/token') {
    lastExchange = Object.fromEntries(new URLSearchParams(init.body));
    if (lastExchange.code !== 'good-code') return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
    return new Response(JSON.stringify({ id_token: sign(claims({ aud: DESK })), access_token: 'x' }));
  }
  throw new Error('unexpected ' + url);
};
const google = createGoogle({ clientIds: { web: WEB, desktop: DESK }, desktopSecret: DESK_SECRET, fetch: fakeFetch, now: () => clock });
const store = createStore();
const cloud = createCloud({ store: createCloudStore(), vault: createVault(crypto.randomBytes(32)), now: () => clock });
const handle = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, google, cloud }); // 실제 서버처럼 dev 아님
const call = async (method, p, { body, token } = {}) => {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = 'Bearer ' + token;
  const r = await handle(new Request('http://x' + p, { method, headers, body: body ? JSON.stringify(body) : undefined }));
  return { status: r.status, j: await r.json() };
};
const g = (idToken, extra = {}) => call('POST', '/v1/auth/google', { body: { idToken, ...extra } });

(async () => {
  /* 1. 이메일 코드 로그인은 실제 서버에서 닫힘 */
  ok((await call('POST', '/v1/auth/start', { body: { email: 'a@b.com' } })).status === 404 && (await call('POST', '/v1/auth/verify', { body: { email: 'a@b.com', code: '000000' } })).status === 404, '이메일 코드 로그인 닫힘 (구글 로그인만)');

  /* 2. 맞는 토큰 */
  let r = await g(sign(claims()), { device: '작업실 PC' });
  ok(r.status === 200 && r.j.token && r.j.user.email === 'writer@gmail.com' && r.j.user.plan === 'free' && r.j.user.credits === 50, '구글 로그인 → 기기 토큰, 체험 크레딧, 이메일은 보여 주기용');
  const pcTok = r.j.token;
  ok(store.getUser('g:1098765432101234567') && !store.getUser('writer@gmail.com'), '계정 키는 구글 sub (이메일이 아님)');
  r = await g(sign(claims({ email: 'new@gmail.com' })), { device: '태블릿' });
  ok(r.status === 200 && r.j.user.email === 'new@gmail.com' && r.j.user.credits === 50, '구글 이메일이 바뀌어도 같은 계정 (체험 크레딧 다시 안 줌)');
  const tabTok = r.j.token;
  ok(certsCalls === 1, '구글 공개 키는 받아 두고 다시 씀 (max-age 동안)');

  /* 3. 가짜·잘못된 토큰 */
  const bad = async (tok, m) => { const x = await g(tok); ok(x.status === 401 && x.j.error === 'bad_google' && /구글/.test(x.j.message), m); };
  await bad(sign(claims(), { key: evil.privateKey }), '다른 키로 서명한 토큰 거절');
  const t = sign(claims()), parts = t.split('.');
  await bad(parts[0] + '.' + b64u(claims({ sub: '999' })) + '.' + parts[2], '내용을 바꾼 토큰 거절 (서명 불일치)');
  await bad(sign(claims({ aud: 'someone-else.apps.googleusercontent.com' })), '다른 앱용 토큰(aud) 거절');
  await bad(sign(claims({ iss: 'https://evil.example' })), '발급자가 구글이 아니면 거절');
  await bad(sign(claims({ exp: clock / 1000 - 120 })), '만료된 토큰 거절');
  await bad(sign(claims({ email_verified: false })), '이메일 확인 안 된 구글 계정 거절');
  await bad(sign(claims(), { alg: 'none' }), "alg 'none' 거절");
  await bad(sign(claims(), { kid: 'nope' }), '모르는 키 번호 거절');
  await bad('abc.def', '형식이 틀린 토큰 거절');

  /* 4. 데스크톱: 시스템 브라우저 + PKCE + 루프백 code 교환 */
  const verifier = crypto.randomBytes(32).toString('base64url');
  r = await call('POST', '/v1/auth/google', { body: { code: 'good-code', verifier, redirectUri: 'http://127.0.0.1:53682/callback', device: '노트북' } });
  ok(r.status === 200 && r.j.user.email === 'writer@gmail.com', '데스크톱 code 교환 → 같은 구글 계정으로 로그인');
  ok(lastExchange.client_secret === DESK_SECRET && lastExchange.code_verifier === verifier && lastExchange.client_id === DESK, '교환은 서버가 함 (데스크톱 비밀값은 서버에만, PKCE verifier 전달)');
  ok(!JSON.stringify(r.j).includes(DESK_SECRET) && !JSON.stringify(store).includes('access_token'), '구글 토큰·비밀값은 응답·저장소에 남지 않음');
  ok((await call('POST', '/v1/auth/google', { body: { code: 'good-code', verifier, redirectUri: 'https://evil.example/cb' } })).status === 401, '루프백(127.0.0.1)이 아닌 돌아올 주소 거절');
  ok((await call('POST', '/v1/auth/google', { body: { code: 'good-code', verifier: 'short', redirectUri: 'http://127.0.0.1:5000' } })).status === 401, 'PKCE verifier 형식 검사');
  ok((await call('POST', '/v1/auth/google', { body: { code: 'stolen', verifier, redirectUri: 'http://127.0.0.1:5000' } })).status === 401, '구글이 거절한 code는 로그인 안 됨');
  ok(loopback('http://[::1]:8000/') && !loopback('http://localhost.evil.com:80') && !loopback('http://127.0.0.1.evil.com:1'), '루프백 주소 판별');

  /* 5. 기기·클라우드는 구글 로그인 위에서 그대로 */
  const d = await call('GET', '/v1/devices', { token: pcTok });
  ok(d.j.items.length === 3 && d.j.items.some(x => x.name === '태블릿'), '기기 목록 (PC·태블릿·노트북)');
  const pc = C.createClient({ api: 'http://localhost', token: pcTok, fetch: (u, i) => handle(new Request(u, i)) });
  const tab = C.createClient({ api: 'http://localhost', token: tabTok, fetch: (u, i) => handle(new Request(u, i)) });
  const { id } = await pc.createWork('구글 계정 작품', '15');
  const A = C.createMemoryFolder({ '1화.ndc': 'PC에서 쓴 1화' }), B = C.createMemoryFolder();
  await C.syncWork(pc, id, A); await C.syncWork(tab, id, B);
  ok(B.text('1화.ndc') === 'PC에서 쓴 1화', '구글 계정으로 PC → 태블릿 이어 쓰기');
  const tabId = d.j.items.find(x => x.name === '태블릿').id;
  await call('DELETE', '/v1/devices/' + tabId, { token: pcTok });
  ok((await call('GET', '/v1/me', { token: tabTok })).status === 401, '기기 해제 그대로');

  /* 6. 설정이 없으면 구글 로그인 준비 중 · 개발 모드는 이메일 코드 로그인 유지 */
  const h2 = createApp({ store: createStore(), providers: { text: mock, image: { mock } }, dev: true });
  const r2 = await h2(new Request('http://x/v1/auth/google', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"idToken":"a.b.c"}' }));
  ok(r2.status === 501, '구글 설정이 없으면 "준비 중"');
  ok((await h2(new Request('http://x/v1/auth/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"email":"dev@example.com"}' }))).status === 200, '개발 모드는 이메일 코드 로그인 유지 (시험용)');
  let e = null; try { await createGoogle({ fetch: fakeFetch }).verifyIdToken(sign(claims())); } catch (x) { e = x; }
  ok(e && e.code === 'bad_google', '클라이언트 ID가 없으면 어떤 토큰도 받지 않음');

  /* 7. 배포 파일 */
  const wk = fs.readFileSync(path.join(__dirname, '..', 'server', 'worker.mjs'), 'utf8'), wt = fs.readFileSync(path.join(__dirname, '..', 'server', 'wrangler.toml'), 'utf8');
  ok(/createGoogle\(/.test(wk) && !/RESEND|resend\.com/.test(wk) && !/sendCode/.test(wk), 'worker: 구글 로그인, 메일 발송(Resend) 없음');
  ok(/NADO_GOOGLE_WEB_ID/.test(wt) && !/NADO_GOOGLE_DESKTOP_SECRET\s*=/.test(wt), 'wrangler.toml: 클라이언트 ID 칸만, 비밀값 없음');
})().catch(e => { console.error('FAIL 실행 오류', e); process.exitCode = 1; });
