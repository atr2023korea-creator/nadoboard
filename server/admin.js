// 나도 관리자(어드민) 서버 부분: 관리자 화면(admin/index.html)이 부르는 /v1/admin/* 주소 (공유 노트 어드민-설계안.md).
// - 로그인: 나도 구글 로그인(관리자 명단의 이메일) + OTP 앱 6자리 → 관리자 세션(8시간). 예전 관리자 키(Admin <키>)는 명령줄 도구용으로 그대로.
// - 역할: owner(전부) / staff(보기·게시 막기·멈춤 풀기·공지만. 돈·크레딧·이용권은 못 함)
// - 모든 관리 행동은 달별 감사 기록에 더하기만 한다(지우는 주소 없음). 이메일은 가려서 보여 주고, 전체 보기는 열람 기록을 남긴다.
// - 비밀값 NADO_ADMINS = '이메일|역할|OTP비밀(base32);…' (저장소에 넣지 않음, server/tools/admin-otp.js가 만든다)
// - 외부 AI 키 값은 다루지 않는다(잔액만). 프롬프트 원문은 서버에 원래 없다. IP·위치는 남기지 않는다.
'use strict';
const crypto = require('crypto');
const pricing = require('./pricing');
const { PROVIDERS } = require('./funds');
const { CLOUD_PLANS } = require('../cloud/server');

const DAY = 86400000, KST = 9 * 3600000;
const SESSION_MS = 8 * 3600000;
const OTP_TRIES = { max: 5, window: 15 * 60000 };
const ADJUST_MAX = 10000;
const ROLES = ['owner', 'staff'];
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const dayOf = t => new Date(t + KST).toISOString().slice(0, 10);
const monthOf = t => dayOf(t).slice(0, 7);

// ---- OTP (RFC 6238, 30초, 6자리, SHA-1: 구글 OTP·마이크로소프트 OTP가 읽는 기본값) ----
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32decode(s) {
  const clean = String(s || '').toUpperCase().replace(/[\s=-]/g, '');
  let bits = '';
  for (const c of clean) { const i = B32.indexOf(c); if (i < 0) return null; bits += i.toString(2).padStart(5, '0'); }
  const out = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}
function b32encode(buf) {
  let bits = '', s = '';
  for (const b of buf) bits += b.toString(2).padStart(8, '0');
  for (let i = 0; i < bits.length; i += 5) s += B32[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)];
  return s;
}
function hotp(key, counter) {
  const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', key).update(c).digest(), o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
const totp = (secret, t, step = 0) => hotp(b32decode(secret), Math.floor(t / 30000) + step);
const newOtpSecret = () => b32encode(crypto.randomBytes(20));

// 관리자 명단 읽기: '이메일|역할|비밀;…' 또는 [{ email, role, otp }]
function parseAdmins(v) {
  const list = Array.isArray(v) ? v : String(v || '').split(/[;\n]/).map(x => x.trim()).filter(Boolean).map(x => { const [email, role, otp] = x.split('|').map(s => (s || '').trim()); return { email, role, otp }; });
  return list.map(a => ({ email: String(a.email || '').toLowerCase(), role: ROLES.includes(a.role) ? a.role : 'staff', otp: String(a.otp || '').toUpperCase() }))
    .filter(a => /^[^\s@|]+@[^\s@|]+$/.test(a.email) && b32decode(a.otp) && b32decode(a.otp).length >= 10);
}

// 이메일 가리기: abcdef@gmail.com → ab****@gmail.com, 계정 키 g:123456789 → g:123456…
function maskEmail(e) {
  const s = String(e || ''), at = s.indexOf('@');
  if (at < 0) return s.length > 10 ? s.slice(0, 8) + '…' : s;
  const name = s.slice(0, at);
  return name.slice(0, Math.min(2, Math.max(1, name.length - 1))) + '****' + s.slice(at);
}
// 화면에 쓰는 계정 번호: 계정 키(구글 sub·이메일)를 드러내지 않는 짧은 해시
const idOf = k => 'u_' + sha('nado-admin:' + k).slice(0, 16);
const shortId = idOf;

// 외부 AI 결제(충전) 페이지 — 잔액 게이지 아래 링크
const BILLING = { anthropic: 'https://platform.claude.com/settings/billing', fal: 'https://fal.ai/dashboard/usage-billing/credits', wavespeed: 'https://wavespeed.ai/top-up' };
// 내려받기: 제품 → 실제 파일 주소. GET /v1/dl/<제품>이 나라만 세고 이 주소로 넘긴다. 주소가 빈 제품은 꺼짐(파일이 생기면 downloads 옵션·NADO_DOWNLOADS로 켬)
const DOWNLOADS = {
  'board-html': 'https://nadotool.com/download/nadoboard.html', 'board-zip': 'https://nadotool.com/download/nadoboard-0.2.0.zip', skill: 'https://nadotool.com/download/nadoconti-skill.zip',
  pc: '', tablet: '', memo: '',
};
const ONLINE_MS = 5 * 60000;
const FOREVER = 8.64e15; // 관리자 멈춤 '풀 때까지'
const AUDIT_PART = 3000; // 감사 기록 한 칸 줄 수 (한 줄 ~200바이트 → 한 칸 ~0.6MB, Durable Object 값 한도 2MB 아래)
const countryOf = req => { const c = String(req.headers.get('x-nado-country') || req.headers.get('cf-ipcountry') || '').toUpperCase(); return /^[A-Z]{2}$/.test(c) && c !== 'XX' && c !== 'T1' ? c : 'ZZ'; }; // ZZ = 모름 (T1 = Tor)

// 기존 관리자 주소(core.js) 중 owner만 쓸 수 있는 것
const OWNER_ONLY = [/^POST \/v1\/admin\/passes/, /^POST \/v1\/admin\/funds$/, /^POST \/v1\/admin\/pay\//, /^POST \/v1\/admin\/(credits|refund|points\/chargeback)$/];

// deps: core.js가 넘겨주는 것 (store·now·fail·json·body·audit·session·fresh·meOf·credits·recentRejects·suspendedUntil·pay·funds·keyAdmin·pub)
function createAdmin({ admins = '', store, now, fail, json, body, audit, session, fresh, meOf, credits, recentRejects, suspendedUntil, pay = null, funds = null, keyAdmin, passes = null, book = null, pub = null, downloads = null, cloud = null }) {
  const list = parseAdmins(admins);
  // 클라우드 용량: 쓴 양은 cloud.used(), 등급은 cloud/server.js의 planOf와 같은 규칙 (요금제 기간 안이면 그 요금제의 cloud 칸, 아니면 무료)
  // 요금제의 cloud 칸은 어드민 [요금제]에서 고친 값 먼저 (cloud.tierOf가 있으면 그것, 없으면 요금표 저장소 → pricing.js 기본값)
  const planTier = plan => {
    if (cloud && typeof cloud.tierOf === 'function') return cloud.tierOf(plan);
    let P = pricing.PLANS; try { P = (book && book.get().PLANS) || P; } catch { }
    return (P[plan] || pricing.PLANS[plan] || {}).cloud || plan;
  };
  const tierOf = u => { const k = u.plan !== 'free' && u.periodEnd > now() ? planTier(u.plan) : 'free'; return CLOUD_PLANS[k] ? k : 'free'; };
  const storageOf = u => { if (!cloud) return null; const tier = tierOf(u); return { used: cloud.used(u.email), quota: CLOUD_PLANS[tier].quota, tier }; };
  let dlMap = { ...DOWNLOADS };
  try { Object.assign(dlMap, typeof downloads === 'string' && downloads ? JSON.parse(downloads) : downloads || {}); } catch { console.warn('[나도 관리자] NADO_DOWNLOADS 형식이 틀려 기본 내려받기 목록을 씁니다'); }
  dlMap = Object.fromEntries(Object.entries(dlMap).filter(([k, v]) => /^[a-z0-9-]{1,20}$/.test(k) && (v === '' || /^https:\/\//.test(v))));
  // 지금 접속자: 로그인한 요청이 올 때마다 계정별 마지막 때 (서버 메모리에만, 저장 안 함)
  const active = new Map();
  function seen(email) {
    const t = now(); active.set(email, t);
    if (active.size > 5000) for (const [k, v] of active) if (t - v > ONLINE_MS) active.delete(k);
  }
  const online = () => { const t = now(); let n = 0; for (const v of active.values()) if (t - v <= ONLINE_MS) n++; return n; };
  const meta = (k, d) => { const v = store.getMeta(k); return v === null || v === undefined ? d : v; };
  const setMeta = (k, v) => store.setMeta(k, v);

  // 감사 기록 (달별, 더하기만). 한 칸 값이 너무 커지지 않게 AUDIT_PART줄마다 다음 칸(al:달:2, :3…)으로 넘긴다
  const auditKey = (m, n) => 'al:' + m + (n > 1 ? ':' + n : '');
  function log(actor, action, detail = {}) {
    const m = monthOf(now());
    let n = meta('aln:' + m, 1), a = meta(auditKey(m, n), []);
    if (a.length >= AUDIT_PART) { n++; a = []; setMeta('aln:' + m, n); }
    a.push({ at: now(), actor, action, ...detail });
    setMeta(auditKey(m, n), a);
  }
  const auditOf = m => { const out = []; for (let i = 1, n = meta('aln:' + m, 1); i <= n; i++) out.push(...meta(auditKey(m, i), [])); return out; };
  // 서버 오류 기록 (최근 200개, 계정·본문 없이 주소와 짧은 이유만)
  function error(req, e) {
    try {
      const a = meta('el', []);
      a.push({ at: now(), path: req.method + ' ' + new URL(req.url).pathname.replace(/[0-9a-f-]{16,}/gi, ':id'), msg: String(e && e.message || e).replace(/\S+@\S+/g, '<이메일>').slice(0, 160) });
      setMeta('el', a.slice(-200));
    } catch { }
  }

  // 관리자 확인. 'AdminSession <토큰>' → 세션, 'Admin <키>' → 예전 관리자 키(명령줄 도구). 돌려주는 값: { actor, role }
  function who(req) {
    const h = req.headers.get('authorization') || '';
    const m = /^AdminSession (\S+)$/.exec(h);
    if (m) {
      const s = meta('as:' + sha(m[1]), null);
      if (!s || s.expires < now() || !list.some(a => a.email === s.email && a.role === s.role)) fail('no_auth');
      return { actor: s.email, role: s.role, hash: sha(m[1]) };
    }
    keyAdmin(req); // 관리자 키가 없거나 틀리면 여기서 던진다
    return { actor: 'admin-key', role: 'owner' };
  }
  function need(req, role) {
    const w = who(req);
    if (role === 'owner' && w.role !== 'owner') fail('forbidden');
    return w;
  }
  // core.js의 예전 관리자 주소에서 부른다 (passes.admin 자리): 역할 검사 + 바꾸는 요청은 감사 기록
  function check(req) {
    const key = req.method + ' ' + new URL(req.url).pathname;
    const w = need(req, OWNER_ONLY.some(re => re.test(key)) ? 'owner' : 'staff');
    if (req.method !== 'GET') log(w.actor, key);
    return w;
  }

  // 계정 찾기: 계정 키 또는 보여 주는 이메일(정확히)
  function findUser(id) {
    const s = String(id || '').trim();
    if (!s) fail('bad_request');
    const u = (/^u_[0-9a-f]{16}$/.test(s) && store.users().find(x => idOf(x.email) === s)) || store.getUser(s) || store.users().find(x => (x.shownEmail || '').toLowerCase() === s.toLowerCase());
    if (!u) fail('not_found');
    return fresh(u);
  }
  // 관리자 멈춤: meta 'hd:<계정 키>' = { until, reason, by, at }. until 이 FOREVER면 풀 때까지. core.js gate()가 그림·영상·익힘 앞에서 본다
  const heldOf = email => meta('hd:' + idOf(email), null);
  const heldUntil = email => { const x = heldOf(email); return x && x.until > now() ? x.until : 0; };
  const isPaying = u => u.plan !== 'free' && u.periodEnd > now() && !u.pass;
  const row = u => ({
    id: idOf(u.email), email: maskEmail(u.shownEmail || u.email), plan: u.plan, periodEnd: u.periodEnd || 0, createdAt: u.createdAt || 0,
    credits: credits(u.email), pass: u.pass ? u.pass.type : '', sub: u.sub ? u.sub.status + (u.sub.cancelAt ? ':cancel' : '') : '',
    suspended: recentRejects(u.email) >= 3 ? suspendedUntil(u.email) : 0, rejects: recentRejects(u.email), held: heldUntil(u.email),
    ...(cloud ? { storage: storageOf(u) } : {}),
  });
  const allOrders = () => store.users().flatMap(u => store.ordersOf(u.email)).filter(o => o.status !== 'ready');

  // 내려받기 수: 제품·나라·달 (나라 코드만, IP·계정 없음)
  function countDownload(product, cc) {
    const d = meta('dl', { total: {}, months: {} }), m = monthOf(now());
    const p = d.total[product] || (d.total[product] = {});
    p[cc] = (p[cc] || 0) + 1;
    const mm = d.months[m] || (d.months[m] = {});
    mm[product] = (mm[product] || 0) + 1;
    setMeta('dl', d);
  }
  function stats() {
    const d = meta('dl', { total: {}, months: {} }), byCountry = {}, byProduct = {};
    for (const [p, cs] of Object.entries(d.total)) for (const [c, n] of Object.entries(cs)) { byCountry[c] = (byCountry[c] || 0) + n; byProduct[p] = (byProduct[p] || 0) + n; }
    const countries = Object.entries(byCountry).sort((a, b) => b[1] - a[1]);
    const total = countries.reduce((s, [, n]) => s + n, 0), month = Object.values(d.months[monthOf(now())] || {}).reduce((s, n) => s + n, 0);
    let authors = null;
    if (pay && pay.points) {
      const mStart = Date.parse(monthOf(now()) + '-01T00:00:00+09:00'), sum = o => Object.values(o).reduce((s, a) => s + a.krw, 0);
      const all = pay.points.settle({ from: 0, to: now() + 1 });
      authors = { monthKrw: sum(pay.points.settle({ from: mStart, to: now() + 1 })), totalKrw: sum(all), count: Object.keys(all).length };
    }
    return { at: now(), online: online(), authors, downloads: { total, month, top: countries[0] ? { country: countries[0][0], n: countries[0][1] } : null, countries: countries.slice(0, 30), products: byProduct, open: Object.keys(dlMap).filter(k => dlMap[k]) } };
  }
  // 외부 AI 잔액 게이지: 잔액 / 기준(마지막 충전 뒤 가장 많았던 잔액). 잔액 API면 늘어나면 충전으로 보고 기준을 새로
  async function balances() {
    if (!funds) fail('not_ready');
    const st = await funds.status();
    const providers = st.providers.map(p => {
      const rec = meta('fb:' + p.provider, null), k = 'fk:' + p.provider, g = meta(k, null);
      let base = p.usd === null ? null : Math.max(p.usd, rec ? rec.usd : 0);
      if (p.usd !== null && p.source === 'api') {
        const peak = !g || p.usd > (g.last || 0) + 0.5 ? Math.max(p.usd, g && p.usd <= g.peak ? g.peak : 0) : Math.max(g.peak, p.usd);
        if (!g || g.peak !== peak || g.last !== p.usd) setMeta(k, { peak, last: p.usd });
        base = peak;
      }
      const pct = p.usd === null || !base ? null : Math.max(0, Math.min(100, Math.round(p.usd / base * 100)));
      return { ...p, base, pct, billingUrl: BILLING[p.provider] || '' };
    });
    const ORDER = ['anthropic', 'fal', 'wavespeed']; // 대표님이 말한 순서
    providers.sort((a, b) => ORDER.indexOf(a.provider) - ORDER.indexOf(b.provider));
    return { checkedAt: st.checkedAt, providers, alerts: (st.alerts || []).slice(0, 20) };
  }

  function dashboard() {
    const t = now(), users = store.users();
    const mStart = Date.parse(monthOf(t) + '-01T00:00:00+09:00'), dStart = Date.parse(dayOf(t) + 'T00:00:00+09:00');
    let used1 = 0, used30 = 0, rejects = 0, suspended = 0;
    for (const u of users) {
      for (const r of store.ledgerOf(u.email, 1e9)) if (r.kind === 'settle' && r.cost > 0) { if (r.at >= t - 30 * DAY) used30 += r.cost; if (r.at >= dStart) used1 += r.cost; }
      rejects += store.policyLogOf(u.email).filter(r => r.at > t - DAY && r.reason !== 'provider_filter').length;
      if (recentRejects(u.email) >= 3) suspended++;
    }
    const orders = allOrders();
    const paid = orders.filter(o => (o.paidAt || 0) >= mStart), refunds = orders.filter(o => o.status === 'refunded' && (o.refundedAt || 0) >= mStart);
    const cost = {};
    for (const p of PROVIDERS) { let s = 0; for (let i = 0; i < 30; i++) s += meta('fd:' + p + ':' + dayOf(t - i * DAY), 0); cost[p] = +s.toFixed(2); }
    const errs = meta('el', []);
    let storage = null;
    if (cloud) { // 전체 쓴 양 · 90% 넘은 계정 수
      storage = { used: 0, nearFull: 0 };
      for (const u of users) { const s = storageOf(fresh(u)); storage.used += s.used; if (s.used >= s.quota * 0.9) storage.nearFull++; }
    }
    return {
      at: t,
      users: { total: users.length, new7: users.filter(u => (u.createdAt || 0) >= t - 7 * DAY).length, new30: users.filter(u => (u.createdAt || 0) >= t - 30 * DAY).length, paying: users.filter(isPaying).length, pass: users.filter(u => u.pass).length },
      money: { month: monthOf(t), paidKrw: paid.reduce((s, o) => s + o.amount, 0), paidCount: paid.length, refundKrw: refunds.reduce((s, o) => s + (o.refund || 0), 0), refundCount: refunds.length },
      credits: { today: used1, days30: used30 },
      aiUsd30: cost,
      policy: { rejects24h: rejects, suspended },
      funds: (meta('fl', []) || []).filter(a => a.at > t - 3 * DAY).length,
      errors24h: errs.filter(e => e.at > t - DAY).length,
      ...(storage ? { storage } : {}),
    };
  }

  const routes = {
    // 관리자 로그인: 나도 구글 로그인 토큰(Bearer) + OTP 6자리
    'POST /v1/admin/login': async req => {
      if (!list.length) fail('not_found');
      const { u } = session(req), b = await body(req);
      const email = String(u.shownEmail || u.email).toLowerCase(), a = list.find(x => x.email === email);
      if (!a) { // 관리자가 아닌 계정: 감사 기록은 계정마다 1시간에 1번만 (아무 회원이나 반복해서 기록을 채우지 못하게)
        const dk = 'ad:' + sha(email);
        if (now() - meta(dk, 0) > 3600000) { setMeta(dk, now()); log(maskEmail(email), 'login_denied'); }
        fail('forbidden');
      }
      const t = now(), tr = meta('at:' + email, null), tries = tr && t - tr.first < OTP_TRIES.window ? tr : { n: 0, first: t };
      if (tries.n >= OTP_TRIES.max) fail('wait');
      const code = String(b.otp || '').replace(/\s/g, ''), step = Math.floor(t / 30000);
      const hit = /^\d{6}$/.test(code) ? [-1, 0, 1].find(d => totp(a.otp, t, d) === code) : undefined;
      if (hit === undefined || step + hit <= meta('ao:' + email, -1)) { // 틀림 또는 이미 쓴 6자리
        setMeta('at:' + email, { ...tries, n: tries.n + 1 });
        log(email, 'login_bad_otp');
        fail('bad_code');
      }
      setMeta('ao:' + email, step + hit); setMeta('at:' + email, null);
      const token = crypto.randomBytes(32).toString('base64url');
      setMeta('as:' + sha(token), { email, role: a.role, created: t, expires: t + SESSION_MS });
      log(email, 'login');
      return json({ token, email, role: a.role, expires: t + SESSION_MS });
    },
    'POST /v1/admin/logout': async req => { const w = who(req); if (w.hash) setMeta('as:' + w.hash, null); log(w.actor, 'logout'); return json({ ok: true }); },
    // 지금 관리자와 켜져 있는 기능 (화면은 켜진 메뉴만 보여 준다)
    'GET /v1/admin/me': async req => {
      const w = who(req);
      return json({ email: w.actor, role: w.role, features: { stats: true, pay: !!pay, funds: !!funds, pub: !!pub, points: !!(pay && pay.points), cloud: !!cloud } });
    },
    'GET /v1/admin/dashboard': async req => { need(req, 'staff'); return json(dashboard()); },
    // 모든 관리자 화면 윗줄: 접속자·작가 수익·내려받기(나라별)
    'GET /v1/admin/stats': async req => { need(req, 'staff'); return json(stats()); },
    // 외부 AI 잔액 게이지 (키 값은 다루지 않음)
    'GET /v1/admin/balances': async req => { need(req, 'staff'); return json(await balances()); },
    // 회원 검색: 이메일 일부·계정 키. 비우면 최근 가입 50명
    'GET /v1/admin/users': async (req, url) => {
      need(req, 'staff');
      const q = String(url.searchParams.get('q') || '').trim().toLowerCase();
      const hits = store.users().filter(u => !q || u.email.toLowerCase() === q || idOf(u.email) === q || (u.shownEmail || u.email).toLowerCase().includes(q))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 50);
      return json({ items: hits.map(u => row(fresh(u))) });
    },
    // 회원 자세히. reveal=1이면 전체 이메일 (열람 기록이 남는다)
    'GET /v1/admin/user': async (req, url) => {
      const w = need(req, 'staff'), u = findUser(url.searchParams.get('id'));
      const reveal = url.searchParams.get('reveal') === '1';
      if (reveal) log(w.actor, 'reveal_email', { target: shortId(u.email) });
      return json({
        ...row(u), ...(reveal ? { fullEmail: u.shownEmail || u.email } : {}),
        me: meOf(u),
        ledger: store.ledgerOf(u.email, 50).map(({ at, kind, amount, task, cost, note }) => ({ at, kind, amount, task, cost, note })),
        orders: store.ordersOf(u.email).filter(o => o.status !== 'ready').slice(0, 30).map(o => ({ id: o.id, product: o.product, amount: o.amount, status: o.status, at: o.paidAt || o.createdAt, refund: o.refund || 0 })),
        policy: store.policyLogOf(u.email).slice(-30).reverse(),
        devices: store.sessionsOf(u.email).filter(([, s]) => s.expires >= now()).length,
      });
    },
    // 크레딧 조정 (owner, 사유 필수, ±1만). 장부에 'admin_adjust' 줄을 더한다
    'POST /v1/admin/credits': async req => {
      const w = need(req, 'owner'), b = await body(req), u = findUser(b.id), amount = +b.amount, reason = String(b.reason || '').trim().slice(0, 200);
      if (!Number.isInteger(amount) || !amount || Math.abs(amount) > ADJUST_MAX || !reason) fail('bad_request');
      if (amount < 0 && credits(u.email) + amount < 0) fail('bad_request'); // 잔액보다 많이 빼지 않는다
      store.addLedger({ at: now(), email: u.email, kind: 'admin_adjust', amount, task: 'admin', note: reason });
      audit(u.email, { kind: 'admin_credit', amount });
      log(w.actor, 'credits', { target: shortId(u.email), amount, reason });
      return json({ ok: true, credits: credits(u.email) });
    },
    // 멈춤 풀기 (계정 키로. 이메일로 하는 예전 주소 /v1/admin/rejects/clear도 그대로)
    'POST /v1/admin/unsuspend': async req => {
      const w = need(req, 'staff'), b = await body(req), u = findUser(b.id), reason = String(b.reason || '').trim().slice(0, 200);
      if (!reason) fail('bad_request');
      store.clearPolicyLog(u.email, now());
      audit(u.email, { kind: 'admin_clear_rejects' });
      log(w.actor, 'unsuspend', { target: shortId(u.email), reason });
      return json({ ok: true, rejects: recentRejects(u.email) });
    },
    // 관리자 멈춤 (사유 필수). days: 1~365일, 0이면 풀 때까지. 회원 보안 기록·감사 기록에 남는다
    'POST /v1/admin/hold': async req => {
      const w = need(req, 'staff'), b = await body(req), u = findUser(b.id), reason = String(b.reason || '').trim().slice(0, 200), days = +b.days;
      if (!reason || !Number.isInteger(days) || days < 0 || days > 365) fail('bad_request');
      const until = days ? now() + days * DAY : FOREVER;
      setMeta('hd:' + idOf(u.email), { until, reason, by: w.actor, at: now() });
      audit(u.email, { kind: 'admin_hold', days });
      log(w.actor, 'hold', { target: shortId(u.email), days, reason });
      return json({ ok: true, held: until });
    },
    'POST /v1/admin/unhold': async req => {
      const w = need(req, 'staff'), b = await body(req), u = findUser(b.id), reason = String(b.reason || '').trim().slice(0, 200);
      if (!reason) fail('bad_request');
      if (!heldUntil(u.email)) fail('not_found');
      setMeta('hd:' + idOf(u.email), null);
      audit(u.email, { kind: 'admin_unhold' });
      log(w.actor, 'unhold', { target: shortId(u.email), reason });
      return json({ ok: true, held: 0 });
    },
    // 감사 기록 (달별) · 서버 오류
    'GET /v1/admin/log': async (req, url) => { need(req, 'staff'); const m = /^\d{4}-\d{2}$/.test(url.searchParams.get('month') || '') ? url.searchParams.get('month') : monthOf(now()); return json({ month: m, items: auditOf(m).reverse() }); },
    'GET /v1/admin/errors': async req => { need(req, 'staff'); return json({ items: meta('el', []).slice().reverse() }); },
    // 공지 (나도툴·나도컷). 사이트는 GET /v1/notices 로 읽는다
    'POST /v1/admin/notices': async req => {
      const w = need(req, 'staff'), b = await body(req), items = meta('notices', []);
      const title = String(b.title || '').trim().slice(0, 80), text = String(b.body || '').trim().slice(0, 2000), site = ['all', 'nadotool', 'nadocut'].includes(b.site) ? b.site : 'all';
      if (!title) fail('bad_request');
      const i = b.id ? items.findIndex(n => n.id === b.id) : -1;
      if (b.id && i < 0) fail('not_found');
      const n = { id: i >= 0 ? items[i].id : crypto.randomBytes(4).toString('hex'), title, body: text, site, hidden: !!b.hidden, pinned: !!b.pinned, at: i >= 0 ? items[i].at : now(), updatedAt: now() };
      if (i >= 0) items[i] = n; else items.push(n);
      setMeta('notices', items);
      log(w.actor, i >= 0 ? 'notice_edit' : 'notice_new', { target: n.id });
      return json(n);
    },
    'GET /v1/admin/notices': async req => { need(req, 'staff'); return json({ items: meta('notices', []).slice().reverse() }); },
    'GET /v1/notices': async (req, url) => {
      const site = url.searchParams.get('site') || 'all';
      return json({ items: meta('notices', []).filter(n => !n.hidden && (n.site === 'all' || site === 'all' || n.site === site))
        .sort((a, b) => (b.pinned - a.pinned) || b.at - a.at).slice(0, 20).map(({ id, title, body: text, site: s, pinned, at }) => ({ id, title, body: text, site: s, pinned, at })) });
    },
  };

  // 요금제 고치기: 보기는 직원도, 바꾸기는 대표만(사유 필수, 바뀌는 것을 감사 기록에). /v1/pricing(홈페이지)에 바로 반영
  if (book) {
    routes['GET /v1/admin/pricing'] = async req => { need(req, 'staff'); return json({ ...book.admin(), payLinked: !!(pay && pay.priceBook) }); };
    routes['POST /v1/admin/pricing/preview'] = async req => { need(req, 'owner'); const b = await body(req); return json({ changes: book.preview(b.patch) }); };
    routes['POST /v1/admin/pricing'] = async req => {
      const w = need(req, 'owner'), b = await body(req), reason = String(b.reason || '').trim().slice(0, 200);
      if (!reason) fail('bad_request');
      const changes = book.save(b.patch, w.actor, now());
      if (changes.length) log(w.actor, 'pricing', { target: changes.map(c => `${c.key}.${c.field} ${c.from}→${c.to}`).join(', ').slice(0, 1000), reason });
      return json({ changes });
    };
  }

  // 이용권 넣는 기한 늘리기 (대표만, 발행일 기준, 쓴·취소된 것은 그대로)
  if (passes && passes.extend) routes['POST /v1/admin/passes/extend'] = async req => {
    const w = need(req, 'owner'), b = await body(req), r = passes.extend(b);
    log(w.actor, 'pass_extend', { target: r.updated.map(p => p.id).join(' '), redeemDays: +b.redeemDays, ...(b.days ? { days: +b.days } : {}), skipped: r.skipped.length + r.notFound.length });
    return json(r);
  };

  // 내려받기: 나라만 세고 실제 파일로 넘김 (로그인 없음)
  for (const [k, target] of Object.entries(dlMap)) if (target) routes['GET /v1/dl/' + k] = async req => {
    countDownload(k, countryOf(req));
    return new Response(null, { status: 302, headers: { location: target, 'cache-control': 'no-store' } });
  };

  if (pay) Object.assign(routes, {
    // 결제 목록 (가린 이메일)
    'GET /v1/admin/orders': async (req, url) => {
      need(req, 'staff');
      const st = url.searchParams.get('status') || '';
      const items = allOrders().filter(o => !st || o.status === st).sort((a, b) => (b.paidAt || b.createdAt) - (a.paidAt || a.createdAt)).slice(0, 200)
        .map(o => { const u = store.getUser(o.email) || {}; return { id: o.id, user: idOf(o.email), email: maskEmail(u.shownEmail || o.email), product: o.product, amount: o.amount, status: o.status, at: o.paidAt || o.createdAt, refund: o.refund || 0, refundable: o.status === 'paid' && now() - o.paidAt <= pricing.PAY.refundDays * DAY }; });
      return json({ items });
    },
    // 관리자 환불: 사용자가 하는 환불과 같은 규칙(7일 안, 쓴 크레딧 값 공제). 사유 필수
    'POST /v1/admin/refund': async req => {
      const w = need(req, 'owner'), b = await body(req), o = store.getOrder(String(b.orderId || '')), reason = String(b.reason || '').trim().slice(0, 200);
      if (!o) fail('not_found');
      if (!reason) fail('bad_request');
      const r = await pay.refund(fresh(store.getUser(o.email)), o.id);
      log(w.actor, 'refund', { target: o.id, amount: r.refund, reason });
      return json(r);
    },
  });
  if (pay && pay.points) Object.assign(routes, {
    // 작가 정산 (기간 from~to, 밀리초). 19세 5:5, 일반 70%·신규 80%는 points.js가 차감 때 정해 둔다
    'GET /v1/admin/settle': async (req, url) => {
      need(req, 'staff');
      const from = +url.searchParams.get('from') || Date.parse(monthOf(now()) + '-01T00:00:00+09:00'), to = +url.searchParams.get('to') || now();
      const s = pay.points.settle({ from, to });
      return json({ from, to, items: Object.entries(s).map(([author, v]) => ({ author, net: Math.round(v.net), krw: v.krw, adultKrw: v.adultKrw })).sort((a, b) => b.krw - a.krw) });
    },
    // 독자 포인트 결제 수수료 맞추기 (대표만): 결제사 정산 자료 [{ ref: 주문 번호, fee: 실제 수수료(원) }] → points.reconcile.
    // 한 줄이라도 틀리면(낸 돈보다 큰 수수료 등) 하나도 고치지 않는다. 작가 몫 차이는 고친 날이 든 정산에 더해진다
    'POST /v1/admin/points/fees': async req => {
      const w = need(req, 'owner'), b = await body(req), items = b.items, reason = String(b.reason || '').trim().slice(0, 200);
      if (!reason || !Array.isArray(items) || !items.length || items.length > 5000) fail('bad_request');
      const charges = new Map();
      for (const r of store.allPointRows()) if (r.kind === 'charge' && r.ref) charges.set(r.ref, r);
      const list = items.map(it => ({ ref: String((it && it.ref) || '').trim(), fee: Number(it && it.fee) }));
      for (const it of list) {
        const c = charges.get(it.ref);
        if (!it.ref || !Number.isInteger(it.fee) || it.fee < 0 || (c && it.fee > c.krw)) fail('bad_request');
      }
      const r = pay.points.reconcile(list);
      log(w.actor, 'point_fees', { target: `고침 ${r.fixed} · 같음 ${r.same} · 못 찾음 ${r.missing.length}`, reason });
      return json(r);
    },
    // 포인트 차지백 (카드사 강제 취소): 그 묶음의 남은 포인트를 거두고 작가 몫을 되돌린다
    'POST /v1/admin/points/chargeback': async req => {
      const w = need(req, 'owner'), b = await body(req), u = findUser(b.id), reason = String(b.reason || '').trim().slice(0, 200);
      if (!reason || typeof b.lot !== 'string') fail('bad_request');
      let r;
      try { r = pay.points.chargeback(u.email, b.lot, { fee: Math.max(0, +b.fee || 0) }); } catch (e) { fail(e.code === 'not_found' ? 'not_found' : 'bad_request'); }
      audit(u.email, { kind: 'admin_chargeback' });
      log(w.actor, 'chargeback', { target: shortId(u.email), lot: b.lot, reason });
      return json({ ok: true, ...r });
    },
  });
  if (pub && pub.admin) Object.assign(routes, {
    'GET /v1/admin/pub/recent': async (req, url) => { need(req, 'staff'); return json({ items: pub.admin.recent(+url.searchParams.get('since') || 0) }); },
    'POST /v1/admin/pub/block': async req => {
      const w = need(req, 'staff'), b = await body(req), reason = String(b.reason || '').trim().slice(0, 200);
      if (!reason || typeof b.id !== 'string') fail('bad_request');
      const n = b.n === undefined || b.n === null ? null : +b.n;
      try { b.unblock ? pub.admin.unblock(b.id, n) : pub.admin.block(b.id, n); } catch (e) { fail(e.code === 'not_found' ? 'not_found' : 'bad_request'); }
      log(w.actor, b.unblock ? 'pub_unblock' : 'pub_block', { target: b.id + (n === null ? '' : '#' + n), reason });
      return json({ ok: true });
    },
  });

  return { routes, check, error, log, seen, heldUntil, enabled: list.length > 0 };
}

module.exports = { BILLING, DOWNLOADS, createAdmin, parseAdmins, maskEmail, totp, newOtpSecret, b32decode, b32encode, OWNER_ONLY };
