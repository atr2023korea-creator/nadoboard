// 나도보드 라이트: 나도 서버 부르기 (로그인·라이트 AI·그림 읽기·클라우드 저장)
// 화면 코드에는 프롬프트·스킬 규칙이 없다. 규칙은 서버(나도 AI 관문)에만 있다 (12-24 대표님 결정: 코드 보호).
'use strict';
(function (root) {
  const qs = new URLSearchParams(location.search);
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  // 로컬 시험: ?api=http://localhost:8787 (기본도 로컬 서버). 실제 사이트: 나도 서버
  const API = LOCAL ? (qs.get('api') || 'http://localhost:8787') : 'https://nado-api.atr2023korea.workers.dev';
  const DEV = /^http:\/\/(localhost|127\.0\.0\.1)/.test(API); // 로컬 서버는 이메일 코드 로그인(모의 AI)
  const GOOGLE_ID = '1041882452629-r4kpfshkd73p7ggqmsu2u0f36e2ia9j5.apps.googleusercontent.com'; // 공개 값 (홈페이지·나도컷과 같음)
  // 사람 확인(Cloudflare Turnstile, 12-24 총괄23 ④): 서버가 가입·첫 라이트 체험 때 쓰는 기존 확인. 사이트 키는 공개 값이다.
  // 대표님이 Cloudflare Turnstile에 nadotool.com을 더하면 그 사이트 키를 여기에 넣는다. 비어 있으면 건너뛴다(서버도 비밀값이 없으면 건너뜀)
  const TURNSTILE_KEY = '';
  const KEY = 'nado-lite-account';
  const acct = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
  const saveAcct = () => { try { localStorage.setItem(KEY, JSON.stringify({ token: acct.token || '', email: acct.email || '' })); } catch { } };

  class ApiError extends Error { constructor(code, msg, extra) { super(msg || code); this.code = code; Object.assign(this, extra || {}); } }

  async function call(method, path, body, opt = {}) {
    let r;
    try {
      r = await fetch(API + path, { method, headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(acct.token ? { authorization: 'Bearer ' + acct.token } : {}), ...(opt.headers || {}) }, body: body === undefined ? undefined : opt.raw ? body : JSON.stringify(body) });
    } catch { throw new ApiError('network'); }
    if (opt.blob) { if (!r.ok) throw new ApiError(r.status === 401 ? 'no_auth' : 'not_found'); return r; }
    let j = {}; try { j = await r.json(); } catch { }
    if (!r.ok) {
      if (r.status === 401 && path !== '/v1/auth/google') { acct.token = ''; saveAcct(); }
      throw new ApiError(j.error || 'http_' + r.status, j.message, { why: j.why, status: r.status, lite: j.lite });
    }
    return j;
  }

  // 구글 로그인 (홈페이지 shell.js와 같은 GSI 팝업 방식)
  let gsi = null;
  const loadGsi = () => root.google?.accounts?.id ? Promise.resolve() : gsi || (gsi = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = res; s.onerror = () => { gsi = null; rej(new ApiError('network')); }; document.head.append(s); }));
  async function googleToken(lang, box) {
    await loadGsi();
    return new Promise((resolve, reject) => {
      root.google.accounts.id.initialize({ client_id: GOOGLE_ID, ux_mode: 'popup', callback: r => r?.credential ? resolve(r.credential) : reject(new ApiError('bad_google')) });
      root.google.accounts.id.prompt(n => {
        if (n?.isNotDisplayed?.() || n?.isSkippedMoment?.()) {
          const why = n.getNotDisplayedReason?.();
          if (why === 'invalid_client' || why === 'unregistered_origin') return reject(new ApiError('origin'));
          box.hidden = false; box.replaceChildren();
          root.google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', locale: lang });
        }
      });
    });
  }
  let ts = null;
  const loadTs = () => root.turnstile ? Promise.resolve() : ts || (ts = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; s.onload = res; s.onerror = () => { ts = null; rej(new ApiError('network')); }; document.head.append(s); }));
  // 토큰 하나 받기 (토큰은 한 번만 쓰인다). 확인 칸은 화면 가운데에 잠깐 뜬다. 못 받으면 빈 값 → 서버가 체험을 주지 않고 알려 준다
  async function human() {
    if (!TURNSTILE_KEY || DEV) return '';
    try { await loadTs(); } catch { return ''; }
    const wrap = document.createElement('div'); wrap.className = 'human'; const box = document.createElement('div'); wrap.append(box); document.body.append(wrap);
    try {
      return await new Promise(resolve => {
        const id = root.turnstile.render(box, { sitekey: TURNSTILE_KEY, callback: t => resolve(t || ''), 'error-callback': () => resolve(''), 'timeout-callback': () => resolve('') });
        setTimeout(() => { try { root.turnstile.remove(id); } catch { } resolve(''); }, 120000);
      });
    } finally { wrap.remove(); }
  }
  async function login(lang, box) {
    const scopes = ['ai', 'cloud'];
    let r;
    if (DEV) { // 로컬 시험 서버: 시험 계정 이메일 코드(서버가 코드를 돌려줌)
      const email = 'lite-test@example.com';
      const s = await call('POST', '/v1/auth/start', { email });
      r = await call('POST', '/v1/auth/verify', { email, code: s.devCode, device: '나도보드 라이트', scopes });
    } else {
      const idToken = await googleToken(lang, box), turnstile = await human(); // 처음 가입이면 서버가 사람 확인을 본다
      r = await call('POST', '/v1/auth/google', { idToken, device: '나도보드 라이트', scopes, ...(turnstile ? { turnstile } : {}) });
    }
    acct.token = r.token; acct.email = r.user?.email || ''; saveAcct();
    return r;
  }
  async function logout() { try { await call('POST', '/v1/auth/logout', {}); } catch { } acct.token = ''; acct.email = ''; saveAcct(); }

  // 작업(영상) 기다리기
  async function waitJob(id, onTick) {
    for (let i = 0; i < 400; i++) {
      await new Promise(r => setTimeout(r, i < 3 ? 2000 : 4000));
      const j = await call('GET', '/v1/jobs/' + id);
      if (onTick) onTick(j);
      if (j.status === 'done') return j;
      if (j.status === 'failed') throw new ApiError(j.error || 'ai_failed', '', { why: j.why });
    }
    throw new ApiError('timeout');
  }

  // 그림·영상 읽기: 서버 그림 주소는 로그인 머리가 필요해서 blob 주소로 바꿔 둔다
  const cache = new Map();
  async function assetBlob(id) {
    const r = await call('GET', '/v1/assets/' + id, undefined, { blob: true });
    return r.blob();
  }
  function assetUrl(id) {
    if (!cache.has(id)) cache.set(id, assetBlob(id).then(b => URL.createObjectURL(b)).catch(e => { cache.delete(id); throw e; }));
    return cache.get(id);
  }

  // 클라우드 저장 (cloud/server.js 규칙: 덩어리 해시 → 없는 것만 올림 → 판 올리기)
  const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
  async function cloudSave(info, name, files) { // info: { id, rev, hashes } | null, files: [{ path, bytes }]
    let { id, rev = 0, hashes = {} } = info || {};
    if (!id) { const w = await call('POST', '/v1/cloud/works', { name: name.slice(0, 100) || '새 작품' }); id = w.id; rev = w.rev; hashes = {}; }
    const list = [];
    for (const f of files) list.push({ ...f, h: hex(await crypto.subtle.digest('SHA-256', f.bytes)) });
    const { missing } = await call('POST', '/v1/cloud/blobs/missing', { hashes: list.map(f => f.h) });
    for (const f of list) if (missing.includes(f.h)) await call('PUT', '/v1/cloud/blobs/' + f.h, f.bytes, { raw: true, headers: { 'content-type': 'application/octet-stream' } });
    const changes = list.filter(f => hashes[f.path] !== f.h).map(f => ({ path: f.path, h: f.h, b: hashes[f.path] || '' }));
    for (const p of Object.keys(hashes)) if (!list.some(f => f.path === p)) changes.push({ path: p, h: null, b: hashes[p] });
    // 12-26 교차 검수 2: 서버 답(files·conflicts)대로 기록한다. 충돌로 서버 판이 원래 이름에 남으면(kept 없음·kept=server) 그 경로의 해시는 서버 것으로,
    //   내 판이 원래 이름이면(kept=mine) 내 것으로. 옆에 생긴 사본(savedAs)은 내 파일 목록에 넣지 않아 다음 저장 때 지우지 않는다
    let conflicts = [], srv = null;
    if (changes.length) { const c = await call('POST', '/v1/cloud/works/' + id + '/commit', { base: rev, changes }); rev = c.rev; conflicts = Array.isArray(c.conflicts) ? c.conflicts : []; srv = c.files && typeof c.files === 'object' ? c.files : null; }
    const out = Object.fromEntries(list.map(f => [f.path, f.h]));
    for (const x of conflicts) { if (!x || !x.path) continue; if (x.kept === 'mine') continue; const h = srv && srv[x.path] && srv[x.path].h; if (h) out[x.path] = h; else delete out[x.path]; }
    return { id, rev, hashes: out, conflicts };
  }

  root.LiteApi = { API, DEV, acct, call, login, logout, human, waitJob, assetUrl, assetBlob, cloudSave, ApiError, signed: () => !!acct.token };
})(window);
