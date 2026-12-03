// 운영(server/OPS.md): 상태 확인 GET /v1/health, CORS 미리 묻기 기억(max-age)·x-nado-* 머리 노출, 설정 파일의 버전 연결
'use strict';
const fs = require('fs');
const path = require('path');
const { createApp } = require('../server/core');
const { createKvStore, memKv } = require('../server/store-kv');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

(async () => {
  const O = 'https://nadotool.com';
  const app = createApp({ store: createKvStore(memKv()), providers: { text: mock }, origins: [O], version: 'v-test-123' });
  let r = await app(new Request('https://x/v1/health'));
  let j = await r.json();
  ok(r.status === 200 && j.ok === true && j.version === 'v-test-123' && typeof j.at === 'number', 'GET /v1/health: 로그인 없이 { ok, version, at }');
  ok(r.headers.get('x-nado-version') === 'v-test-123' && r.headers.get('cache-control') === 'no-store', 'health: 버전 머리·캐시 안 함');
  ok(Object.keys(j).sort().join() === 'at,ok,version', 'health: 개인정보·잔액 같은 다른 값은 없음');

  r = await app(new Request('https://x/v1/me', { method: 'OPTIONS', headers: { origin: O } }));
  ok(r.status === 204 && r.headers.get('access-control-max-age') === '7200', '허락된 출처의 미리 묻기: 2시간 기억(max-age 7200)');
  r = await app(new Request('https://x/v1/health', { headers: { origin: O } }));
  ok(/x-nado-model/.test(r.headers.get('access-control-expose-headers') || '') && /x-nado-version/.test(r.headers.get('access-control-expose-headers') || ''), 'x-nado-* 머리를 화면이 읽을 수 있게 노출');
  r = await app(new Request('https://x/v1/me', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }));
  ok(!r.headers.get('access-control-allow-origin') && !r.headers.get('access-control-max-age'), '허락 안 된 출처에는 CORS 머리 없음');

  const local = createApp({ store: createKvStore(memKv()), providers: { text: mock } });
  ok((await (await local(new Request('http://x/v1/health'))).json()).version === 'local', '버전이 없으면 local');

  const toml = fs.readFileSync(path.join(__dirname, '../server/wrangler.toml'), 'utf8');
  const worker = fs.readFileSync(path.join(__dirname, '../server/worker.mjs'), 'utf8');
  ok(/\[version_metadata\]\s*\nbinding = "CF_VERSION"/.test(toml) && /env\.CF_VERSION/.test(worker), 'wrangler.toml 버전 묶음(CF_VERSION) ↔ worker.mjs가 넘김');
  ok(/tag = "v1"/.test(toml), 'Durable Object migrations 태그 v1은 그대로 (바꾸면 데이터 위험)');
  ok(fs.existsSync(path.join(__dirname, '../server/OPS.md')), '운영 문서 server/OPS.md 있음');
})();
