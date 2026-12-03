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
const CLOUD_PORT = +(process.env.CLOUD_PORT || 8787); // 8787을 다른 프로그램이 쓰면 CLOUD_PORT=8788 처럼
const args = process.argv.slice(2);
const local = args.includes('--local');

async function seedLocal() {
  const { start } = require(path.join(ROOT, 'server/index.js'));
  const C = require(path.join(ROOT, 'cloud/client.js'));
  await start({ port: CLOUD_PORT, dev: true });
  const c = C.createClient({ api: 'http://localhost:' + CLOUD_PORT });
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
  // 소설 이어 읽기 시험용 작은 소설 (나도리: 24살 신입 드라마 작가, 세일러복은 코스프레). 3화는 일부러 비워 [동기화] 안내를 본다
  const nv = await c.createWork('나도리의 첫 대본');
  const ep = (n, body) => `---\nformat: ndc\nepisode: ${n}\nlang: ko\n---\n\n<!-- 나도콘티 소설: 한 줄 = 한 문단. 구조는 _마스터.ndc -->\n\n${body}\n`;
  const novel = {
    '_마스터.ndc': '---\nformat: ndc-master\nversion: 0.3\ntitle: 나도리의 첫 대본\nlang: ko\n---\n\n## 1부 · 신입 작가\n\n### 1화 · 첫 출근\n- 요약: 24살 신입 드라마 작가 나도리가 첫 대본 회의에 들어간다\n\n### 2화 · 코스프레\n- 요약: 회사 행사 날, 나도리의 세일러복이 코스프레였다는 게 밝혀진다\n\n### 3화 · 첫 방송\n- 요약: 나도리가 쓴 장면이 처음 방송된다\n',
    '작품설정.md': '---\nformat: ndc-setting\nversion: 0.2\ntitle: 나도리의 첫 대본\nmedium: novel\nlang: ko\n---\n',
    '나도리의첫대본_1화.ndc': ep(1, '알람이 세 번째 울렸을 때, 나도리는 이미 현관에 서 있었다.\n스물네 살, 드라마 제작사 막내 작가. 오늘이 첫 출근이다.\n"나도… 할 수 있을까?"\n귀에 꽂아 둔 잉크펜을 한 번 만지고, 나도리는 문을 열었다.\n### 메모\n2화 행사 장면 복선: 가방 속 세일러복\n\n## 장면 2 · 회의실 · 오전\n긴 책상 끝에 선배 작가들이 앉아 있었다.\n"신입이죠? 이번 주 대본, 3장면만 써 와요."\n나도리는 대답 대신 수첩을 펼쳤다. 손이 조금 떨렸다.'),
    '나도리의첫대본_2화.ndc': ep(2, '회사 창립 기념 행사 날이었다.\n나도리가 세일러복을 입고 나타나자 회의실이 조용해졌다.\n"이거 코스프레예요. 오늘 드레스 코드가 \'좋아하는 작품\'이라면서요."\n선배 작가가 웃음을 터뜨렸다. 그날 처음으로, 나도리는 팀의 이름을 다 외웠다.'),
  };
  const ch2 = [];
  for (const [p, s] of Object.entries(novel)) { const b = new TextEncoder().encode(s), h = await C.sha256(b); if ((await c.missing([h])).missing.length) await c.put(h, b); ch2.push({ path: p, h }); }
  await c.commit(nv.id, 0, ch2);
  console.log(`시험 서버 http://localhost:${CLOUD_PORT} · 예시 작품 '나도웹툰' 파일 ${changes.length}개 + 소설 '나도리의 첫 대본' · 로그인: 개발자용 이메일 dev@example.com (코드는 저절로 채워짐)`);
  return 'http://localhost:' + CLOUD_PORT;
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
  const log = m => console.log(new Date().toTimeString().slice(0, 8) + ' 로그인 ' + m); // 토큰·코드는 찍지 않는다
  const go = to => { s.writeHead(302, { location: to, 'cache-control': 'no-store' }); s.end(); };
  const json = (code, o) => { s.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); s.end(JSON.stringify(o)); };
  const authUrl = (sid = '') => {
    const verifier = b64u(crypto.randomBytes(48)), state = b64u(crypto.randomBytes(16));
    pending.set(state, { verifier, sid, device: String(u.searchParams.get('device') || '휴대폰').slice(0, 40), at: Date.now() });
    return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: DESKTOP_ID, redirect_uri: `http://127.0.0.1:${PORT}/dev-login/cb`, response_type: 'code', scope: 'openid email',
      code_challenge: b64u(crypto.createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256', state, prompt: 'select_account' });
  };
  if (u.pathname === '/dev-login') { // 폰에서 바로 구글 로그인
    log('시작 (폰, 기기: ' + (u.searchParams.get('device') || '') + ')');
    return go(authUrl());
  }
  // PC에서 로그인: 폰의 안드로이드 구글 계정 화면(본인 인증)이 크롬으로 돌아오는 길을 끊어(2026-12-02) 로그인은 PC 브라우저에서 하고 결과를 폰으로 넘긴다
  if (u.pathname === '/dev-login/pc') {
    const sid = b64u(crypto.randomBytes(18)), url = authUrl(sid);
    log('시작 (PC 브라우저, 기기: ' + (u.searchParams.get('device') || '') + ')');
    const { spawn } = require('child_process');
    try { process.platform === 'win32' ? spawn('rundll32', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore' }).unref() : spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' }).unref(); }
    catch (e) { log('PC 브라우저를 열지 못함 ' + e.message); return json(500, { error: 'no_browser' }); }
    return json(200, { sid });
  }
  if (u.pathname === '/dev-login/poll') { // 폰이 2초마다 묻는다. 결과는 한 번만
    const k = 'sid:' + (u.searchParams.get('sid') || ''), v = done.get(k);
    if (!v) return json(202, { wait: true });
    done.delete(k); log('폰이 결과 받아 감: ' + (v.j.token ? '성공' : v.j.error));
    return json(v.j.token ? 200 : 400, v.j);
  }
  if (u.pathname === '/dev-login/cb') {
    const p = pending.get(u.searchParams.get('state') || ''); pending.delete(u.searchParams.get('state') || '');
    const code = u.searchParams.get('code');
    log('구글에서 돌아옴: ' + (code ? '코드 있음' : '코드 없음') + (p ? '' : ', 모르는 state(이미 썼거나 PC 프로그램을 다시 켬)') + (u.searchParams.get('error') ? ', 구글 오류 ' + u.searchParams.get('error') : ''));
    const pcPage = (ok, msg) => { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); s.end(`<!doctype html><meta charset="utf-8"><title>나도메모</title><body style="font:20px system-ui;padding:40px;text-align:center"><h1>${ok ? '로그인했어요' : '로그인하지 못했어요'}</h1><p>${msg}</p>`); };
    const fail = err => p && p.sid ? (done.set('sid:' + p.sid, { j: { error: err }, at: Date.now() }), pcPage(false, '핸드폰의 나도메모에서 다시 눌러 주세요. (코드: ' + err + ')')) : go(back + '#loginerr=' + err);
    if (!p || !code) return fail(u.searchParams.get('error') === 'access_denied' ? 'cancelled' : 'bad_google');
    const body = JSON.stringify({ code, verifier: p.verifier, redirectUri: `http://127.0.0.1:${PORT}/dev-login/cb`, device: p.device, scopes: ['cloud'] });
    const lib = target.protocol === 'https:' ? https : http;
    const up = lib.request({ protocol: target.protocol, hostname: target.hostname, port: target.port || undefined, path: '/v1/auth/google', method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) } }, r => {
      let t = ''; r.on('data', d => t += d); r.on('end', () => {
        let j = {}; try { j = JSON.parse(t); } catch { }
        log('나도 서버 ' + r.statusCode + (j.error ? ' ' + j.error + ' ' + (j.message || '') : ' 성공'));
        if (r.statusCode !== 200 || !j.token) return fail(encodeURIComponent(j.error || 'http_' + r.statusCode));
        if (p.sid) { done.set('sid:' + p.sid, { j, at: Date.now() }); return pcPage(true, '이 창은 닫고 핸드폰의 나도메모로 돌아가세요. 잠시 뒤 작품 목록이 떠요.'); }
        const key = b64u(crypto.randomBytes(18)); done.set(key, { j, at: Date.now() });
        go(back + '#login=' + key);
      });
    });
    up.on('error', e => { log('나도 서버에 닿지 못함 ' + e.message); fail('network'); });
    return up.end(body);
  }
  if (u.pathname === '/dev-login/take') { // 한 번만 받을 수 있다
    const k = u.searchParams.get('key') || '', v = done.get(k); done.delete(k);
    log('앱이 토큰 받아 감: ' + (v ? '성공' : '열쇠 없음'));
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
