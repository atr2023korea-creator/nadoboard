// 앱 새 판 알림 창구 (2026-12-04 대표님: 시험 사용자들에게 업데이트 알리기): GET /v1/app/latest?app=tablet|pc
// 로그인 없이 읽음·1분 캐시, 바꾸기는 대표(owner)·관리자 키만, 주소는 https·나도·GitHub만. 태블릿 tablet-shim.js checkUpdate 모양
'use strict';
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { createKvStore, memKv } = require('../server/store-kv');
const { totp, newOtpSecret } = require('../server/admin');
const mock = require('../server/providers/mock');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

(async () => {
  for (const [label, store] of [['메모리', createStore()], ['kv', createKvStore(memKv())]]) {
    let clock = 1_800_000_000_000;
    const s1 = newOtpSecret(), s2 = newOtpSecret(), KEY = 'admin-test-key';
    const h = createApp({ store, providers: { text: mock, image: { mock } }, now: () => clock, dev: true, adminKey: KEY, origins: ['https://nadotool.com'],
      admins: 'boss@example.com|owner|' + s1 + ';staff@example.com|staff|' + s2, downloads: JSON.stringify({ tablet: 'https://github.com/x/releases/download/v1/nado.apk' }), alert: () => { } });
    const call = async (method, p, { body, token, auth, headers = {} } = {}) => {
      const hd = { 'content-type': 'application/json', ...headers };
      if (token) hd.authorization = 'Bearer ' + token; if (auth) hd.authorization = auth;
      const r = await h(new Request('http://x' + p, { method, headers: hd, body: body ? JSON.stringify(body) : undefined }));
      let j = null; try { j = await r.json(); } catch { }
      return { status: r.status, j, r };
    };
    const login = async email => { const s = await call('POST', '/v1/auth/start', { body: { email } }); const t = (await call('POST', '/v1/auth/verify', { body: { email, code: s.j.devCode } })).j.token; clock += 61000; return t; };
    const T = m => `[${label}] ${m}`;

    let r = await call('GET', '/v1/app/latest?app=tablet', { headers: { origin: 'https://nadotool.com' } });
    ok(r.status === 200 && r.j.code === 0 && r.j.version === '' && r.j.url === 'https://github.com/x/releases/download/v1/nado.apk' && r.j.force === false, T('정하기 전: 로그인 없이 읽힘, code 0(알림 없음), 주소는 내려받기 주소(NADO_DOWNLOADS)'));
    ok(/max-age=60/.test(r.r.headers.get('cache-control')) && r.r.headers.get('access-control-allow-origin') === 'https://nadotool.com', T('짧은 캐시(1분)·CORS'));
    ok(['version', 'code', 'url', 'notes', 'notesEn', 'force'].every(k => k in r.j), T('모양: { version, code, url, notes, notesEn, force }'));
    r = await call('GET', '/v1/app/latest');
    ok(r.status === 200 && r.j.tablet && r.j.pc && r.j.pc.url === '', T('app 없이 → { tablet, pc } (pc 주소가 없으면 빈 값)'));
    ok((await call('GET', '/v1/app/latest?app=ios')).status === 400 && (await call('GET', '/v1/app/latest?app=__proto__')).status === 400, T('모르는 앱 이름 → 400'));

    const boss = await login('boss@example.com'), staff = await login('staff@example.com'), user = await login('user@example.com');
    const B = 'AdminSession ' + (await call('POST', '/v1/admin/login', { token: boss, body: { otp: totp(s1, clock) } })).j.token;
    const S = 'AdminSession ' + (await call('POST', '/v1/admin/login', { token: staff, body: { otp: totp(s2, clock) } })).j.token;
    const rel = { app: 'tablet', version: '1.0.2', code: 102, url: 'https://github.com/x/releases/download/v1.0.2/nado.apk', notes: '버그 고침', notesEn: 'Bug fixes', force: false };
    ok((await call('POST', '/v1/admin/app-latest', { body: rel })).status === 403 || (await call('POST', '/v1/admin/app-latest', { body: rel })).status === 401, T('로그인 없이 바꾸기 거절'));
    ok([401, 403].includes((await call('POST', '/v1/admin/app-latest', { token: user, body: rel })).status), T('일반 사용자는 못 바꿈'));
    ok((await call('POST', '/v1/admin/app-latest', { auth: S, body: rel })).status === 403, T('직원(staff)은 못 바꿈 (모두에게 꼭 받을 판을 띄울 수 있으므로)'));
    ok((await call('GET', '/v1/admin/app-latest', { auth: S })).status === 200, T('직원은 보기만'));
    r = await call('POST', '/v1/admin/app-latest', { auth: B, body: rel });
    ok(r.status === 200 && r.j.code === 102 && r.j.version === '1.0.2', T('대표가 새 판 102 등록'));
    r = await call('GET', '/v1/app/latest?app=tablet&v=1.0.1');
    ok(r.j.code === 102 && r.j.url === rel.url && r.j.notes === '버그 고침' && r.j.notesEn === 'Bug fixes' && r.j.force === false, T('사용자: 새 판·주소·안내(한/영) 받음'));
    ok((await call('POST', '/v1/admin/app-latest', { auth: 'Admin ' + KEY, body: { ...rel, app: 'pc', version: '0.3.0', code: 30, url: 'https://nadotool.com/download/NadoBoard-Setup.exe', force: true } })).status === 200
      && (await call('GET', '/v1/app/latest?app=pc')).j.force === true, T('관리자 키(명령줄 도구)로 PC판 꼭 받을 판 등록'));
    for (const [bad, why] of [[{ url: 'http://github.com/a.apk' }, 'http 주소'], [{ url: 'https://evil.example.com/a.apk' }, '나도·GitHub 밖 주소'], [{ code: -1 }, '음수 code'], [{ code: 1.5 }, '소수 code'], [{ version: '1.0<script>' }, '이상한 판 이름'], [{ notes: 'x'.repeat(501) }, '안내 500자 넘음'], [{ app: 'ios' }, '모르는 앱']]) {
      ok((await call('POST', '/v1/admin/app-latest', { auth: B, body: { ...rel, ...bad } })).status === 400, T('거절: ' + why));
    }
    ok((await call('GET', '/v1/app/latest?app=tablet')).j.code === 102, T('거절된 요청은 값을 바꾸지 않음'));
  }
})();
