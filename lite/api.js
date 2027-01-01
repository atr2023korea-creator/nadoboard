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
    const scopes = ['ai', 'cloud', 'pub']; // 12-27 pub: 나도컷에 올리기(서버 SCOPES에 있음). 예전 로그인은 올릴 때 다시 로그인 안내
    let r;
    if (DEV) { // 로컬 시험 서버: 시험 계정 이메일 코드(서버가 코드를 돌려줌)
      const email = 'lite-test@example.com';
      const s = await call('POST', '/v1/auth/start', { email });
      r = await call('POST', '/v1/auth/verify', { email, code: s.devCode, device: '나도보드 라이트', scopes, app: 'lite' });
    } else {
      const idToken = await googleToken(lang, box), turnstile = await human(); // 처음 가입이면 서버가 사람 확인을 본다
      r = await call('POST', '/v1/auth/google', { idToken, device: '나도보드 라이트', scopes, app: 'lite', ...(turnstile ? { turnstile } : {}) });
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
  // 12-30 서버 37a680bf·96a46703: 출처 앱 app:'lite'(파일 판마다 남음, 옛 서버는 무시)·매체 medium('webtoon'|'novel'|'video')을 본문 칸으로
  const LITE_PATH = /^(작품설정\.md|_마스터\.ndc|[^/]+_1화\.ndc|\.nado-process\/[^/]+_1화\.md|assets\/(캐릭터_[^/]+|1화_\d+-\d+_결과|1화_영상)\.(png|jpg|webp|mp4|webm)|assets\/(1화_\d+-\d+_소품\d*(_\d+)?|공간_[^/]+)\.(png|jpg|webp))$/; // 12-30 (다) 놓은 클라우드 그림 자리도 라이트가 쓰는 경로
  async function cloudSave(info, name, files, medium) { // info: { id, rev, hashes, pend } | null, files: [{ path, bytes }]
    // 여러 번 나눠 보내는 사이 계정이 바뀌면 멈춤(앞 계정의 작품이 바뀐 계정 클라우드에 올라가지 않게)
    const who = acct.email, send = (...a) => { if (acct.email !== who) throw new ApiError('no_auth'); return call(...a); };
    let { id, rev = 0, hashes = {}, pend = {} } = info || {};
    pend = { ...pend };
    if (!id) { const w = await send('POST', '/v1/cloud/works', { name: name.slice(0, 100) || '새 작품', app: 'lite' }); id = w.id; rev = w.rev; hashes = {}; pend = {}; }
    const list = [];
    for (const f of files) list.push(f.bytes ? { ...f, h: hex(await crypto.subtle.digest('SHA-256', f.bytes)) } : { ...f }); // 12-30 bytes 없이 h만: 클라우드에서 받아 이어 쓰는 작품의 그림(이미 서버에 있음)
    const { missing } = await send('POST', '/v1/cloud/blobs/missing', { hashes: list.map(f => f.h) });
    if (list.some(f => !f.bytes && missing.includes(f.h))) throw new ApiError('cloud_gone'); // 올릴 바이트가 없는데 서버에도 없음 → 아무것도 바꾸지 않고 멈춤
    for (const f of list) if (missing.includes(f.h)) await send('PUT', '/v1/cloud/blobs/' + f.h, f.bytes, { raw: true, headers: { 'content-type': 'application/octet-stream' } });
    /* 12-26 Codex 재검수 2(서버 데이터를 지울 위험): 풀리지 않은 충돌 경로(pend)는 원격 기준(remote)과 그때 내 내용(local)을 따로 둔다.
       그 파일을 새로 고치기 전(local 해시 그대로, 지운 파일은 null 그대로)에는 원본을 바꾸거나 지우는 명령을 보내지 않는다(0건).
       새로 고쳤으면 원격 기준으로 한 번 보낸다(서버가 다시 충돌로 보면 또 사본으로 남김). 작가가 [이 기기 내용으로 맞추기]를 고르면 부른 쪽이 pend를 비운다 */
    const changes = [], sent = new Set();
    for (const f of list) {
      const q = pend[f.path];
      if (q) { if (q.local === f.h) continue; changes.push({ path: f.path, h: f.h, b: q.remote || '' }); sent.add(f.path); continue; }
      if (hashes[f.path] !== f.h) changes.push({ path: f.path, h: f.h, b: hashes[f.path] || '' });
    }
    for (const p of Object.keys(hashes)) {
      if (list.some(f => f.path === p)) continue;
      const q = pend[p]; if (q && q.local === null) continue; // 지운 파일을 서버가 남긴 충돌: 다시 지우지 않음
      if (!LITE_PATH.test(p)) continue; // 12-30 이음 대조: 라이트가 스스로 쓰는 경로만 지울 수 있음(못 읽은·못 담은 파일은 삭제 대상에 절대 넣지 않음)
      changes.push({ path: p, h: null, b: q ? q.remote || '' : hashes[p] }); if (q) sent.add(p);
    }
    let conflicts = [], srv = null;
    if (changes.length) { const c = await send('POST', '/v1/cloud/works/' + id + '/commit', { base: rev, changes, app: 'lite', ...(medium ? { medium } : {}) }); rev = c.rev; conflicts = Array.isArray(c.conflicts) ? c.conflicts : []; srv = c.files && typeof c.files === 'object' ? c.files : null; }
    for (const p of sent) delete pend[p]; // 새로 고쳐 보낸 경로: 서버 답이 다시 충돌이면 아래에서 새로 남김
    for (const x of conflicts) {
      if (!x || !x.path) continue;
      if (x.kept === 'mine') { delete pend[x.path]; continue; } // 내 판이 원래 이름: 풀림(서버 판은 사본 이름으로 옆에)
      const f = list.find(y => y.path === x.path);
      pend[x.path] = { local: f ? f.h : null, remote: (srv && srv[x.path] && srv[x.path].h) || null, ...(x.savedAs ? { copy: x.savedAs } : {}) };
    }
    // 내 파일 목록(다음 저장의 기준): 사본(savedAs)은 넣지 않아 지우지 않고, 풀리지 않은 경로는 원격 기준
    const out = Object.fromEntries(list.map(f => [f.path, f.h]));
    for (const [p, q] of Object.entries(pend)) { if (q.remote) out[p] = q.remote; else delete out[p]; }
    return { id, rev, hashes: out, pend, conflicts };
  }

  root.LiteApi = { API, DEV, acct, call, login, logout, human, waitJob, assetUrl, assetBlob, cloudSave, ApiError, signed: () => !!acct.token };
})(window);
