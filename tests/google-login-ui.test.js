// 나도 AI Google 로그인: 설정의 [Google로 로그인] 하나 (이메일 코드는 '개발자용' 안 시험 로그인)
// 웹: Google Identity Services credential → POST /v1/auth/google {idToken, device}. 데스크톱판: nadoDesktop.googleLogin() → {code, verifier, redirectUri, device}
// 데스크톱 루프백(desktop/lib/google.js): PKCE S256, 127.0.0.1 빈 포트, state 확인, 시간 초과
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const USER = { email: 'g@gmail.com', plan: 'basic', periodEnd: 0, credits: 100, pass: null };

function page({ webId = 'web-id', desktop = null, tablet = null, google = 'ok', gsi = 'prompt' } = {}) {
  const calls = [];
  const html = src.replace(/const NADO_GOOGLE_WEB_ID = '[^']*';/, `const NADO_GOOGLE_WEB_ID = '${webId || ''}';`);
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/',
    beforeParse(w) {
      if (desktop) w.nadoDesktop = desktop;
      if (tablet) w.nadoTablet = tablet;
      // 가짜 Google Identity Services
      let cb = null;
      w.google = { accounts: { id: {
        initialize: o => { w.__gsiInit = o; cb = o.callback; },
        prompt: n => { if (gsi === 'prompt') setTimeout(() => cb({ credential: 'idtok' }), 5); else n({ isNotDisplayed: () => true, isSkippedMoment: () => false }); },
        renderButton: (el, o) => { w.__gsiBtn = o; const b = w.document.createElement('button'); b.id = 'gsi-real'; b.onclick = () => cb({ credential: 'idtok2' }); el.append(b); },
      } } };
      w.fetch = async (url, o = {}) => {
        const body = o.body ? JSON.parse(o.body) : null, p = url.replace(/^https?:\/\/[^/]+/, '');
        calls.push({ p, body, auth: (o.headers || {}).authorization });
        const res = (status, j) => ({ ok: status < 400, status, json: async () => j });
        if (p === '/v1/auth/google') return google === 'ok' ? res(200, { token: 'gt1', user: USER, deviceId: 'd1' }) : res(google === 'not_ready' ? 501 : 401, { error: google, message: '구글 안내' });
        if (p === '/v1/me') return o.headers.authorization === 'Bearer gt1' ? res(200, USER) : res(401, { error: 'no_auth' });
        if (p === '/v1/pricing') return res(200, {});
        return res(404, { error: 'not_found' });
      };
    },
  });
  const w = dom.window;
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  return { w, calls, $: s => w.document.querySelector(s), run: s => w.eval(s) };
}

(async () => {
  // 1. 화면: Google 버튼 하나, 이메일 코드는 개발자용 안에
  let P = page(); await wait(200);
  let { $, run, w, calls } = P;
  ok($('#nado-google') && $('#nado-google').textContent === 'Google로 로그인' && $('#nado-google').dataset.tip.startsWith('Google로 로그인\n'), '[Google로 로그인] 버튼 (말풍선)');
  ok(['#nado-in', '#nado-pass'].every(s => w.getComputedStyle($(s)).display === 'none'), '로그인 전: 이용권 코드 칸·[로그아웃]은 실제로 안 보임 (display:none)');
  ok($('#nado-out').querySelectorAll('input').length === 0 && $('#nado-email').closest('details.nado-adv') && $('#nado-email').dataset.tip.startsWith('이메일 (시험 로그인)\n'), '이메일 코드 로그인은 "개발자용" 안으로 (말풍선)');
  ok($('#nado-box details:not(#nado-plans) summary').textContent.startsWith('개발자용'), '접는 칸 이름: 개발자용 (서버 주소·시험 로그인)');
  // 2. 웹: GIS credential → 서버
  $('#nado-google').click(); await wait(80);
  const g = calls.find(c => c.p === '/v1/auth/google');
  ok(w.__gsiInit.client_id === 'web-id' && g && g.body.idToken === 'idtok' && g.body.device && g.body.scopes.join() === 'ai,cloud,pub' && !g.body.code, '웹: POST /v1/auth/google {idToken, device, scopes}');
  ok(run('nado.token') === 'gt1' && run('nado.deviceId') === 'd1' && $('#nado-status').textContent.startsWith('g@gmail.com · 기본 요금제') && $('#nado-out').hidden && $('#nado-dev').hidden, '로그인하면 구글 이메일·요금제 표시, 로그인 칸 숨김');
  // 3. 바로 안 뜨면 구글 버튼을 그려서
  P = page({ gsi: 'button' }); await wait(200); ({ $, run, w, calls } = P);
  $('#nado-google').click(); await wait();
  ok(!$('#nado-gsi').hidden && $('#gsi-real') && w.__gsiBtn.locale === 'ko' && $('#nado-status').textContent.includes('아래 Google 버튼'), '바로 뜨지 않으면 구글 버튼을 그리고 안내');
  $('#gsi-real').click(); await wait(80);
  ok(calls.find(c => c.p === '/v1/auth/google')?.body.idToken === 'idtok2' && run('nado.token') === 'gt1' && $('#nado-gsi').hidden, '그린 구글 버튼으로 로그인');
  // 4. 클라이언트 ID 없음 / 서버 오류
  P = page({ webId: '' }); await wait(200);
  P.$('#nado-google').click(); await wait();
  ok(P.$('#nado-status').textContent.includes('아직 준비되지 않았어요') && !P.calls.length, '웹 클라이언트 ID가 없으면 준비 안 됨 안내');
  P = page({ google: 'bad_google' }); await wait(200);
  P.$('#nado-google').click(); await wait(80);
  ok(P.$('#nado-status').textContent.includes('Google 로그인을 확인하지 못했어요') && !P.run('nado.token'), 'bad_google 401 안내');
  P = page({ google: 'not_ready' }); await wait(200);
  P.$('#nado-google').click(); await wait(80);
  ok(P.$('#nado-status').textContent.includes('아직 준비되지 않았어요'), 'not_ready 501 안내');
  // 5. 데스크톱판: 루프백 결과를 서버로
  let asked = 0;
  P = page({ desktop: { googleLogin: async () => { asked++; return { code: 'c1', verifier: 'v'.repeat(64), redirectUri: 'http://127.0.0.1:5000/callback' }; } } }); await wait(200);
  P.$('#nado-google').click(); await wait(80);
  const d = P.calls.find(c => c.p === '/v1/auth/google');
  ok(asked === 1 && d && d.body.code === 'c1' && d.body.verifier.length === 64 && d.body.redirectUri === 'http://127.0.0.1:5000/callback' && d.body.device && !d.body.idToken && !P.w.__gsiInit, '데스크톱: GIS 없이 {code, verifier, redirectUri, device}');
  P = page({ desktop: { googleLogin: async () => { throw { code: 'timeout' }; } } }); await wait(200);
  P.$('#nado-google').click(); await wait(80);
  ok(P.$('#nado-status').textContent.includes('2분 안에'), '데스크톱: 2분 시간 초과 안내');
  // 5-2. 태블릿판: 앱 창구 nadoTablet.googleLogin (GIS·서버 직접 요청 없이)
  let tabArgs = null;
  P = page({ tablet: { googleReady: async () => true, googleLogin: async a => { tabArgs = a; return { token: 'gt1', user: USER, deviceId: 'd9' }; } } }); await wait(200);
  P.$('#nado-google').click(); await wait(80);
  ok(tabArgs && tabArgs.scopes.join() === 'ai,cloud,pub' && !P.w.__gsiInit && !P.calls.some(c => c.p === '/v1/auth/google') && P.run('nado.token') === 'gt1' && P.run('nado.deviceId') === 'd9' && P.$('#nado-status').textContent.startsWith('g@gmail.com'), '태블릿: nadoTablet.googleLogin({scopes}) 결과로 로그인 (GIS 안 씀)');
  P = page({ tablet: { googleReady: () => false, googleLogin: async () => { throw new Error('부르면 안 됨'); } } }); await wait(200);
  P.$('#nado-google').click(); await wait(80);
  ok(P.$('#nado-status').textContent.includes('아직 준비되지 않았어요') && !P.w.__gsiInit, '태블릿: googleReady() 가 false 면 준비 안 됨 안내');
  // 6. 영어판
  P.run(`prefs.lang = 'en'; applyStatic(); renderNado();`);
  ok(P.$('#nado-google').textContent === 'Sign in with Google' && P.$('#nado-google').dataset.tip.startsWith('Sign in with Google\n'),'영어판: Sign in with Google');

  // 7. 데스크톱 루프백 (lib/google.js)
  const { googleLogin, makePkce } = require(path.join(ROOT, 'desktop', 'lib', 'google.js'));
  const k = makePkce();
  ok(k.verifier.length >= 43 && k.verifier.length <= 128 && /^[A-Za-z0-9_-]+$/.test(k.verifier) && k.challenge === crypto.createHash('sha256').update(k.verifier).digest('base64url'), 'PKCE: verifier 43~128자 base64url, S256 challenge');
  const get = u => new Promise(r => http.get(u, res => { let s = ''; res.on('data', c => s += c); res.on('end', () => r({ status: res.statusCode, body: s })); }));
  let opened = '';
  const p1 = googleLogin({ clientId: 'desk-id', openExternal: u => { opened = u; } });
  await wait(50);
  const U = new URL(opened), redirect = U.searchParams.get('redirect_uri');
  ok(U.origin + U.pathname === 'https://accounts.google.com/o/oauth2/v2/auth' && U.searchParams.get('client_id') === 'desk-id' && /^http:\/\/127\.0\.0\.1:\d+\/callback$/.test(redirect) && U.searchParams.get('scope') === 'openid email' && opened.includes('scope=openid%20email') && U.searchParams.get('code_challenge_method') === 'S256' && U.searchParams.get('prompt') === 'select_account' && U.searchParams.get('response_type') === 'code', '기본 브라우저로 여는 주소 (client_id·루프백·S256·select_account)');
  const bad = await get(redirect + '?code=x&state=wrong');
  ok(bad.status === 400, 'state 가 다르면 받지 않고 계속 기다림');
  const good = await get(redirect + '?code=abc&state=' + U.searchParams.get('state'));
  const r1 = await p1;
  ok(good.status === 200 && good.body.includes('이 창을 닫아도 됩니다') && r1.code === 'abc' && r1.redirectUri === redirect && crypto.createHash('sha256').update(r1.verifier).digest('base64url') === U.searchParams.get('code_challenge'), 'state 맞으면 code·verifier·redirectUri, 브라우저에 "로그인 완료"');
  const closed = await new Promise(r => http.get(redirect, () => r(false)).on('error', () => r(true)));
  ok(closed, '끝나면 루프백 서버를 닫음');
  const t0 = Date.now(); let err = null;
  await googleLogin({ clientId: 'desk-id', openExternal: () => { }, timeoutMs: 80 }).catch(e => { err = e; });
  ok(err?.code === 'timeout' && Date.now() - t0 < 1000, '시간 안에 안 돌아오면 닫고 timeout');
  err = null; await googleLogin({ clientId: '', openExternal: () => { } }).catch(e => { err = e; });
  ok(err?.code === 'not_ready', '데스크톱 클라이언트 ID가 없으면 not_ready');
  const lib = fs.readFileSync(path.join(ROOT, 'desktop', 'lib', 'google.js'), 'utf8');
  ok(!/client_secret|clientSecret/.test(lib), '클라이언트 비밀값은 앱에 없음');
  const pre = fs.readFileSync(path.join(ROOT, 'desktop', 'preload.js'), 'utf8'), main = fs.readFileSync(path.join(ROOT, 'desktop', 'main.js'), 'utf8');
  ok(/googleLogin: \(\) => unwrap\(inv\('google-login'\)\)/.test(pre) && /'nado:google-login', wrap\(/.test(main) && /shell\.openExternal/.test(main), '데스크톱 창구 nadoDesktop.googleLogin → 메인 nado:google-login');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
