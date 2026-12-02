#!/usr/bin/env node
// 나도메모 휴대폰 시험용: PC에서 dist/phone 을 띄우고, 같은 주소의 /v1/* 요청을 나도 서버로 넘겨 준다.
//   node phone/serve.js                 → 실제 나도 서버로 넘김 (구글 로그인으로 내 클라우드 작품)
//   node phone/serve.js --local         → 이 PC 안의 시험 서버(메모리) + 예시 작품 '나도웹툰' (개발자용 이메일 코드로 로그인)
//   휴대폰(USB): adb reverse tcp:8080 tcp:8080 → 휴대폰 크롬에서 http://localhost:8080/?api=same
// 왜 넘겨 주나: 실제 서버는 허락한 주소(nadotool.com 등)의 브라우저 요청만 받는다. 시험 때문에 운영 서버 설정을 넓히지 않고,
//   앱과 서버 요청을 같은 주소(localhost:8080)로 맞춘다. 이 PC 안(127.0.0.1)에서만 열린다.
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), https = require('https');
const ROOT = path.join(__dirname, '..');
const REAL = 'https://nado-api.atr2023korea.workers.dev';
const PORT = +(process.env.PORT || 8080);
const args = process.argv.slice(2);
const local = args.includes('--local');

async function seedLocal() {
  const { start } = require(path.join(ROOT, 'server/index.js'));
  const C = require(path.join(ROOT, 'cloud/client.js'));
  await start({ port: 8787, dev: true });
  const c = C.createClient({ api: 'http://localhost:8787' });
  const { devCode } = await c.start('dev@example.com');
  await c.verify('dev@example.com', devCode, '작업실 PC');
  const W = path.join(ROOT, 'samples/나도웹툰');
  const { id } = await c.createWork('나도웹툰');
  const list = [];
  const walk = rel => { for (const d of fs.readdirSync(path.join(W, rel), { withFileTypes: true })) { const r = rel ? rel + '/' + d.name : d.name; if (d.isDirectory()) walk(r); else if (C.safePath(r)) list.push(r); } };
  walk('');
  const changes = [];
  for (const p of list) { const b = new Uint8Array(fs.readFileSync(path.join(W, p))); const h = await C.sha256(b); if ((await c.missing([h])).missing.length) await c.put(h, b); changes.push({ path: p, h }); }
  await c.commit(id, 0, changes);
  console.log(`시험 서버 http://localhost:8787 · 예시 작품 '나도웹툰' 파일 ${changes.length}개 · 로그인: 개발자용 이메일 dev@example.com (코드는 저절로 채워짐)`);
  return 'http://localhost:8787';
}

// 구글 로그인 (시험용): 웹용 구글 키는 localhost 주소를 허락하지 않아(2026-12-02 확인: 버튼 403) 폰의 설치형 앱에서 로그인 창이 about:blank 로 멈춘다.
// 그래서 데스크톱판과 같은 방식을 쓴다 — 데스크톱용 구글 키 + 127.0.0.1 루프백 + PKCE. code 를 토큰으로 바꾸는 일은 나도 서버가 한다(비밀값은 서버에만).
//   폰 앱 → /dev-login → 구글 → http://127.0.0.1:PORT/dev-login/cb → 나도 서버 POST /v1/auth/google → http://localhost:PORT/#login=<한 번 쓰는 열쇠> → 앱이 /dev-login/take 로 받음
const crypto = require('crypto');
const DESKTOP_ID = process.env.NADO_GOOGLE_DESKTOP_ID || require(path.join(ROOT, 'desktop/lib/google.js')).NADO_GOOGLE_DESKTOP_ID;
const pending = new Map(), done = new Map();
const b64u = b => b.toString('base64url');
const sweep = () => { const t = Date.now(); for (const m of [pending, done]) for (const [k, v] of m) if (t - v.at > 5 * 60000) m.delete(k); };
function devLogin(q, s, target) {
  sweep();
  const u = new URL(q.url, 'http://127.0.0.1'), back = `http://localhost:${PORT}/`;
  const go = to => { s.writeHead(302, { location: to, 'cache-control': 'no-store' }); s.end(); };
  if (u.pathname === '/dev-login') {
    const verifier = b64u(crypto.randomBytes(48)), state = b64u(crypto.randomBytes(16));
    pending.set(state, { verifier, device: String(u.searchParams.get('device') || '휴대폰').slice(0, 40), at: Date.now() });
    const redirectUri = `http://127.0.0.1:${PORT}/dev-login/cb`;
    return go('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: DESKTOP_ID, redirect_uri: redirectUri, response_type: 'code', scope: 'openid email',
      code_challenge: b64u(crypto.createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256', state, prompt: 'select_account' }));
  }
  if (u.pathname === '/dev-login/cb') {
    const p = pending.get(u.searchParams.get('state') || ''); pending.delete(u.searchParams.get('state') || '');
    const code = u.searchParams.get('code');
    if (!p || !code) return go(back + '#loginerr=' + (u.searchParams.get('error') === 'access_denied' ? 'cancelled' : 'bad_google'));
    const body = JSON.stringify({ code, verifier: p.verifier, redirectUri: `http://127.0.0.1:${PORT}/dev-login/cb`, device: p.device, scopes: ['cloud'] });
    const lib = target.protocol === 'https:' ? https : http;
    const up = lib.request({ protocol: target.protocol, hostname: target.hostname, port: target.port || undefined, path: '/v1/auth/google', method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } }, r => {
      let t = ''; r.on('data', d => t += d); r.on('end', () => {
        let j = {}; try { j = JSON.parse(t); } catch { }
        if (r.statusCode !== 200 || !j.token) return go(back + '#loginerr=' + encodeURIComponent(j.error || 'http_' + r.statusCode));
        const key = b64u(crypto.randomBytes(18)); done.set(key, { j, at: Date.now() });
        go(back + '#login=' + key);
      });
    });
    up.on('error', () => go(back + '#loginerr=network'));
    return up.end(body);
  }
  if (u.pathname === '/dev-login/take') { // 한 번만 받을 수 있다
    const k = u.searchParams.get('key') || '', v = done.get(k); done.delete(k);
    s.writeHead(v ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return s.end(JSON.stringify(v ? v.j : { error: 'not_found' }));
  }
  s.writeHead(404); s.end();
}

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png' };
(async () => {
  const DIST = require('./build').build();
  const target = new URL(local ? await seedLocal() : (args.find(a => /^https?:\/\//.test(a)) || REAL));
  http.createServer((q, s) => {
    if (q.url.startsWith('/dev-login')) return devLogin(q, s, target);
    if (q.url.startsWith('/v1/')) { // 나도 서버로 넘김 (Origin·Referer·쿠키는 빼고)
      const headers = { ...q.headers, host: target.host };
      for (const h of ['origin', 'referer', 'cookie']) delete headers[h];
      const lib = target.protocol === 'https:' ? https : http;
      const up = lib.request({ protocol: target.protocol, hostname: target.hostname, port: target.port || undefined, path: q.url, method: q.method, headers }, r => {
        const h = { ...r.headers }; delete h['access-control-allow-origin']; delete h['strict-transport-security'];
        s.writeHead(r.statusCode, h); r.pipe(s);
      });
      up.on('error', () => { s.writeHead(502, { 'content-type': 'application/json' }); s.end('{"error":"network"}'); });
      q.pipe(up);
      return;
    }
    let p = decodeURIComponent(q.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(DIST, p);
    if (!f.startsWith(DIST) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { s.writeHead(404); return s.end(); }
    s.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(f).pipe(s);
  }).listen(PORT, '127.0.0.1', () => console.log(`나도메모 http://localhost:${PORT}/?api=same  →  서버 ${target.origin}${local ? ' (시험)' : ' (실제)'}`));
})();
