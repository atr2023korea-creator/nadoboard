/* 나도툴 첫 화면 머리줄의 [로그인]·계정 메뉴 (내 정보·요금제·로그아웃).
   다른 쪽의 shell.js와 같은 로그인 길을 그대로 쓴다: 같은 나도 서버(/v1/auth/google·/v1/auth/logout), 같은 구글 웹 ID,
   같은 저장 칸(localStorage 'nadotool-account'). 그래서 첫 화면에서 로그인하면 요금·다운로드 쪽에서도 로그인돼 있다.
   첫 화면은 shell.js를 읽지 않으므로(머리줄이 다름) 그 동작만 옮겼다. main.js 다음에 읽는다(t·prefs·hideTip은 main.js 것). */
(() => {
  const API = 'https://nado-api.atr2023korea.workers.dev'; // 나도 서버 (shell.js NADO_API와 같음)
  const GOOGLE_WEB_ID = '1041882452629-r4kpfshkd73p7ggqmsu2u0f36e2ia9j5.apps.googleusercontent.com'; // 공개 값 (shell.js와 같음)
  const g = id => document.getElementById(id);
  if (!g('b-login')) return;
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const me = (() => { try { return JSON.parse(localStorage.getItem('nadotool-account')) || {}; } catch { return {}; } })();
  const saveMe = () => { try { localStorage.setItem('nadotool-account', JSON.stringify({ token: me.token || '', email: me.email || '' })); } catch { } };
  async function call(p, body) {
    let r;
    try { r = await fetch(API + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(me.token ? { authorization: 'Bearer ' + me.token } : {}) }, body: JSON.stringify(body || {}) }); }
    catch { throw { code: 'network' }; }
    let j = {}; try { j = await r.json(); } catch { }
    if (!r.ok) throw { code: j.error || 'other' };
    return j;
  }
  // 안 되는 일은 화면 가운데 창으로
  function problem(e) {
    if (e?.code === 'cancelled') return;
    g('prob-h').textContent = t('prob.login');
    const k = 'err.' + e?.code;
    g('prob-why').textContent = I18N.ko[k] ? t(k) : t('err.other');
    try { g('prob-dlg').showModal(); } catch { g('prob-dlg').open = true; }
  }
  let gsiLoad = null;
  const loadGsi = () => window.google?.accounts?.id ? Promise.resolve() : gsiLoad || (gsiLoad = new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.onload = res; sc.onerror = () => { gsiLoad = null; rej({ code: 'network' }); }; document.head.append(sc); }));
  async function login() {
    try {
      await loadGsi();
      const idToken = await new Promise((resolve, reject) => {
        window.google.accounts.id.initialize({ client_id: GOOGLE_WEB_ID, ux_mode: 'popup', callback: r => r?.credential ? resolve(r.credential) : reject({ code: 'bad_google' }) });
        window.google.accounts.id.prompt(n => { if (n?.isNotDisplayed?.() || n?.isSkippedMoment?.()) { if (n.getNotDisplayedReason?.() === 'invalid_client' || n.getNotDisplayedReason?.() === 'unregistered_origin') return reject({ code: 'origin' }); const b = g('gsi-box'); b.hidden = false; b.replaceChildren(); window.google.accounts.id.renderButton(b, { theme: 'outline', size: 'medium', locale: prefs.lang }); } });
      });
      const r = await call('/v1/auth/google', { idToken, device: '나도툴 웹', scopes: ['points'] });
      me.token = String(r.token || ''); me.email = r.user?.email || '';
      g('gsi-box').hidden = true; saveMe(); render();
    } catch (e) { problem(e); }
  }
  async function logout() { try { await call('/v1/auth/logout', {}); } catch { } me.token = ''; me.email = ''; saveMe(); acct(false); render(); }
  function render() {
    const on = !!(me.token && me.email);
    g('b-login').hidden = on; g('acct-wrap').hidden = !on;
    g('acct-mail').textContent = me.email || '';
    g('acct-who').textContent = on ? fill(t('acct.who'), { email: me.email }) : '';
    g('b-acct').setAttribute('aria-label', me.email || t('btn.login'));
  }
  function acct(open) { g('acct-menu').hidden = !open; g('b-acct').setAttribute('aria-expanded', String(open)); if (open) hideTip(); }
  g('b-login').addEventListener('click', login);
  g('b-logout').addEventListener('click', logout);
  g('b-acct').addEventListener('click', e => { e.stopPropagation(); acct(g('acct-menu').hidden); });
  document.addEventListener('click', e => { if (!g('acct-menu').hidden && !g('acct-wrap').contains(e.target)) acct(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !g('acct-menu').hidden) { acct(false); g('b-acct').focus(); } });
  g('prob-close').addEventListener('click', () => g('prob-dlg').close());
  (window.NADO_PAGE_RENDER = window.NADO_PAGE_RENDER || []).push(render);
  render();
})();
