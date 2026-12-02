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

const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png' };
(async () => {
  const DIST = require('./build').build();
  const target = new URL(local ? await seedLocal() : (args.find(a => /^https?:\/\//.test(a)) || REAL));
  http.createServer((q, s) => {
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
