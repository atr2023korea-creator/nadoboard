// 나도컷 게시 서버 부분: /v1/pub/* (공유 노트 나도컷-게시-설계안.md 3장)
// 작가(로그인): 작품 만들기·고치기·내리기, 그림 올리기(해시, 같은 그림은 한 번만), 화 올리기(독자용으로 줄임·정책 검사·예약)
// 누구나(로그인 없음): 공개 목록·작품·화·그림 — 지금 webtoon/works/catalog.js·work.json과 같은 모양
// 지키는 것: 공개 응답에 이메일·계정 키를 넣지 않는다(작가 이름은 필명만, 철칙 5). 19세 작품은 성인 인증이 열리기 전까지 공개 목록·주소 어디에도 안 나온다.
// server/core.js 에 붙이기(아직 안 함, 겹침 조정 뒤): createApp({ pub }) → '/v1/pub/' 주소를 로그인 확인 전에 pub.handle(req, url, ctx)로 넘긴다.
//   ctx = { auth() → 사용자(로그인 안 했으면 던짐), can(scope) → 기기 권한('pub'), json(body, status, headers), adult?: 성인 확인 독자, unlocked?(id, n) → 결제 세션 몫 }
'use strict';
const crypto = require('crypto');
const { slimNdc, media, readerText } = require('./slim');
const { createPolicy, RATINGS } = require('../server/policy');

const MB = 1024 ** 2, DAY = 86400000;
// dayFiles·dayBytes: 계정당 하루 올리는 그림 개수·바이트 (보안 점검 12-04: 안 쓰는 그림으로 저장 공간 채우기 막기. 한 화 300조각 × 몇 화도 넉넉)
const LIMITS = { dayFiles: 3000, dayBytes: 3 * 1024 * MB, slices: 300, image: 3 * MB, video: 30 * MB, ndc: 1 * MB, works: 50, episodes: 2000, trashDays: 30, title: 60, pen: 20, synopsis: 500, genres: 2 };
const HASH = /^[0-9a-f]{64}$/;
// 게시본 그림 이름은 내용 해시 (나도보드가 WebP로 바꿔 올린다). SVG는 받지 않는다(그림 안 스크립트 위험 — 나도보드가 WebP로 바꿔 올림)
const ASSET = /^assets\/([0-9a-f]{64})\.(webp|jpg|png|mp4|webm)$/;
const TYPES = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', mp4: 'video/mp4', webm: 'video/webm' };
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const RESERVED = /^(settings|sidebar|customize|upgrade|downloads|comment|catalog|mine|works|img|blobs|admin|api|webtoon|novel)$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const MSG = {
  not_found: '찾을 수 없어요.',
  forbidden: '이 작품을 고칠 권한이 없어요.',
  bad_request: '보낸 내용이 올바르지 않아요.',
  rights_needed: '내가 만들었거나 쓸 권리가 있는 작품인지 확인해 주세요.',
  bad_pen: '작가 이름(필명)은 1~20자로, 이메일은 쓸 수 없어요.',
  bad_image: '그림 파일이 아니거나 너무 커요. 그림은 3MB, 영상은 30MB까지예요.',
  hash_mismatch: '그림 내용이 이름(해시)과 달라요. 다시 올려 주세요.',
  bad_path: '게시본 그림 경로가 올바르지 않아요. 나도보드에서 다시 올려 주세요.',
  missing_images: '아직 올라가지 않은 그림이 있어요.',
  policy: '나도컷 운영 정책에 맞지 않는 내용이 있어 올릴 수 없어요.',
  rating_low: '19세 내용이 있어요. 연령 등급을 확인해 주세요.',
  needs_ack: '검토가 필요한 내용이 있어요. 그래도 올리면 바로 공개되고 운영자가 확인해요.',
  bad_time: '예약 시각은 지금부터 1년 안이어야 해요.',
  too_many: '올릴 수 있는 개수를 넘었어요.',
  daily_upload: '오늘 올릴 수 있는 그림 양을 넘었어요. 내일 다시 올려 주세요.',
  paid: '유료 회차예요.',
  not_author: '작가만 볼 수 있는 페이지예요. 나도보드에서 작품을 나도컷에 올리면 볼 수 있어요.',
  empty: '독자에게 보일 컷이 없어요.',
};
const STATUS = { not_found: 404, forbidden: 403, not_author: 403, missing_images: 409, needs_ack: 409, policy: 422, rating_low: 422, paid: 402, too_many: 429, daily_upload: 429 };
class PubError extends Error { constructor(code, extra) { super(MSG[code] || code); this.code = code; this.extra = extra; } }
const no = (code, extra) => { throw new PubError(code, extra); };

const sha = buf => crypto.createHash('sha256').update(buf).digest('hex');
function sniff(b) {
  const s = (i, n) => b.subarray(i, i + n).toString('latin1');
  if (s(0, 4) === 'RIFF' && s(8, 4) === 'WEBP') return 'webp';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b[0] === 0x89 && s(1, 3) === 'PNG') return 'png';
  if (s(4, 4) === 'ftyp') return 'mp4';
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'webm';
  return '';
}
function parseDays(v) {
  const a = Array.isArray(v) ? v : String(v || '').split(/[\s,·/]+/);
  return [...new Set(a.map(x => { x = String(x); const k = '월화수목금토일'.indexOf(x[0]); return k >= 0 && x.length <= 3 ? DAYS[k] : DAYS.includes(x.toLowerCase().slice(0, 3)) ? x.toLowerCase().slice(0, 3) : null; }).filter(Boolean))]
    .sort((a, b) => DAYS.indexOf(a) - DAYS.indexOf(b));
}
function rating(r) { r = String(r == null ? 'all' : r).trim().toLowerCase().replace(/^전체$/, 'all').replace(/(세|\+)$/, ''); if (!RATINGS.includes(r)) no('bad_request', { field: 'rating' }); return r; }
const str = (v, max, field) => { const s = String(v == null ? '' : v).trim(); if (s.length > max) no('bad_request', { field }); return s; };

function createPub({ store: base, policy = createPolicy(), now = () => Date.now(), alert = ev => console.warn('[나도컷 검토 필요]', JSON.stringify(ev)) }) {
  // 공개 목록·공개 그림 목록은 기억해 두고(memo), 작품·화가 바뀌면 지운다. 예약 공개·무료 전환 시각이 오면 다시 만든다.
  // (실제 서버는 kv에서 모든 작품·화를 읽어야 해서, 그림 요청마다 훑으면 느리다)
  let memo = {};
  const bump = () => { memo = {}; };
  const store = { ...base,
    putWork: (id, w) => { bump(); return base.putWork(id, w); }, delWork: id => { bump(); return base.delWork(id); },
    putEp: (id, n, e) => { bump(); return base.putEp(id, n, e); }, delEp: (id, n) => { bump(); return base.delEp(id, n); } };
  // 다음에 공개 상태가 바뀌는 때(예약 공개·무료 전환) 또는 60초 뒤까지만 기억
  function remember(key, make) {
    const t = now(), m = memo[key];
    if (m && t < m.until) return m.v;
    let next = t + 60000;
    for (const w of store.allWorks()) for (const e of store.epsOf(w.id)) for (const x of [e.publishAt, e.freeAt]) if (x > t && x < next) next = x;
    const v = make();
    memo[key] = { v, until: next };
    return v;
  }
  // 정책 검사 (게시 글 전용 기준, 생성 프롬프트 기준과 따로): 노골적 묘사는 19세 작품만.
  // 미성년·실존 인물 + 성적 묘사는 거절하지 않고 경고 → 작가가 [그래도 올리기](ack)면 공개 + 운영자 검토 표시(flag) (2026-12-05 대표님: 사회 문제·사건·흉악범을 다루면 어느 정도 묘사가 들어갈 수 있다)
  // 돌려주는 값: 운영자 검토 표시 { reason, at, text, flaggedAt } 또는 null
  function check(text, r, ack) {
    const hit = policy.checkPub ? policy.checkPub(text) : policy.check(text, { near: true });
    if (!hit) return null;
    if ((hit.reason === 'explicit' || hit.explicit) && r !== '19') no('rating_low');
    if (hit.reason === 'explicit') return null;
    const flag = { reason: hit.reason, at: hit.at || 0, text: String(hit.text || '').slice(0, 120) };
    if (ack !== true) no('needs_ack', { warning: flag });
    alert({ at: now(), kind: 'pub_review', ...flag });
    return { ...flag, flaggedAt: now() };
  }

  const own = (u, id) => { const w = store.getWork(id); if (!w || w.deleted) no('not_found'); if (w.email !== u.email) no('forbidden'); return w; };
  const epVisible = e => e && !e.deleted && !e.blocked && e.status === 'ready' && e.publishAt <= now();
  const workLive = (w, ctx) => w && !w.deleted && w.status === 'live' && (w.rating !== '19' || (ctx && ctx.adult));
  const firstPic = text => media(text).find(a => !/\.(mp4|webm)$/.test(a));
  const isPaid = e => e.price > 0 && !(e.freeAt && e.freeAt <= now());

  // 독자에게 보이는 작품 정보 (이메일 없음 — 철칙 5)
  function publicWork(w, ctx) {
    const eps = store.epsOf(w.id).filter(epVisible);
    return {
      id: w.id, title: w.title, author: w.pen, lang: w.lang, medium: w.medium, synopsis: w.synopsis, cover: w.cover,
      days: w.days, done: w.done, genre: w.genres[0] || '', genres: w.genres, rating: w.rating, ai: w.ai,
      updatedAt: Math.max(w.updatedAt, ...eps.map(e => e.publishAt)),
      episodes: eps.map(e => ({ n: e.n, title: e.title, thumb: firstPic(e.ndc) || undefined, ...(isPaid(e) ? { paid: true, price: e.price } : {}) })),
    };
  }
  function catalog(ctx) { return remember('cat:' + !!(ctx && ctx.adult), () => catalogNow(ctx)); }
  function catalogNow(ctx) {
    return { v: 1, works: store.allWorks().filter(w => workLive(w, ctx)).map(w => publicWork(w, ctx)).filter(w => w.episodes.length).sort((a, b) => a.title.localeCompare(b.title, 'ko')) };
  }
  // 공개 그림: 보이는 화나 표지가 쓰는 것만 내준다
  function publicRefs(ctx) { return remember('refs:' + !!(ctx && ctx.adult), () => publicRefsNow(ctx)); }
  function publicRefsNow(ctx) {
    const s = new Set();
    for (const w of store.allWorks()) {
      if (!workLive(w, ctx)) continue;
      if (w.cover) s.add(w.cover);
      for (const e of store.epsOf(w.id)) if (epVisible(e)) media(e.ndc).forEach(a => s.add(a));
    }
    return new Set([...s].map(a => (ASSET.exec(a) || [])[1]).filter(Boolean));
  }

  function workFields(b, u, w = {}) {
    const out = {};
    if ('title' in b || !w.title) { out.title = str(b.title, LIMITS.title, 'title'); if (!out.title) no('bad_request', { field: 'title' }); }
    if ('pen' in b || !w.pen) {
      const p = str(b.pen, LIMITS.pen, 'pen'), local = String(u.email || '').split('@')[0].toLowerCase();
      if (!p || p.includes('@') || (local.length > 2 && p.toLowerCase().includes(local))) no('bad_pen');
      out.pen = p;
    }
    if ('synopsis' in b) out.synopsis = str(b.synopsis, LIMITS.synopsis, 'synopsis');
    if ('genres' in b) { const g = (Array.isArray(b.genres) ? b.genres : [b.genres]).map(x => str(x, 20, 'genres')).filter(Boolean); if (g.length > LIMITS.genres) no('bad_request', { field: 'genres' }); out.genres = g; }
    if ('rating' in b) out.rating = rating(b.rating);
    if ('days' in b) out.days = parseDays(b.days);
    if ('done' in b) out.done = !!b.done;
    if ('ai' in b) out.ai = !!b.ai;
    if ('lang' in b) out.lang = b.lang === 'en' ? 'en' : 'ko';
    if ('medium' in b) out.medium = b.medium === 'novel' ? 'novel' : b.medium === 'video' ? 'video' : 'webtoon';   // 영상: 컷마다 영상 하나(- 영상: assets/<h>.mp4), 영상 없는 컷은 그림
    if ('cover' in b) {
      const c = String(b.cover || '');
      if (c) { const m = ASSET.exec(c); if (!m || /mp4|webm/.test(m[2])) no('bad_path'); if (!store.hasBlob(m[1])) no('missing_images', { missing: [m[1]] }); }
      out.cover = c;
    }
    const r = out.rating || w.rating || 'all';
    // 글이 바뀔 때만 다시 검사 (완결 표시·요일만 바꿀 때 검토 표시 작품이 다시 경고받지 않게). 연령만 바꾸면 19세 여부만 다시
    const textChanged = !w.email || 'title' in b || 'synopsis' in b || 'pen' in b;
    if (textChanged || 'rating' in b) {
      const flag = check([out.title ?? (w && w.title), out.synopsis ?? (w && w.synopsis), out.pen ?? (w && w.pen)].join('\n'), r, b.ack === true || (!textChanged && !!(w && w.flag)));
      if (textChanged) out.flag = flag || null;
    }
    return out;
  }

  // 작가가 보는 상태: 검수 중·예약·공개·내림·막힘
  function epState(w, e) {
    if (w.status === 'blocked' || e.blocked) return 'blocked';
    if (e.deleted) return 'hidden';
    if (e.status === 'review') return 'review';
    return e.publishAt > now() ? 'scheduled' : 'live';
  }
  function mine(u) {
    return { works: store.allWorks().filter(w => w.email === u.email && !w.deleted).map(w => ({
      id: w.id, title: w.title, pen: w.pen, medium: w.medium || 'webtoon', status: w.status, rating: w.rating, cover: w.cover,
      episodes: store.epsOf(w.id).map(e => ({ n: e.n, title: e.title, status: epState(w, e), publishAt: e.publishAt, rev: e.rev, updatedAt: e.updatedAt })),
    })) };
  }

  // 오래 내린 것 지우기, 아무도 안 쓰는 그림 지우기 (하루 지난 것만 — 올리는 중인 그림 보호)
  function tidy() {
    const t = now(), refs = new Set();
    for (const w of store.allWorks()) {
      if (w.deleted && t - w.deleted > LIMITS.trashDays * DAY) { store.delWork(w.id); continue; }
      if (w.cover) refs.add(w.cover);
      for (const e of store.epsOf(w.id)) {
        if (e.deleted && t - e.deleted > LIMITS.trashDays * DAY) { store.delEp(w.id, e.n); continue; }
        media(e.ndc).forEach(a => refs.add(a));
      }
    }
    if (store.clearUploads) store.clearUploads(dayOf(t)); // 지난날 올린 양 기록
    const used = new Set([...refs].map(a => (ASSET.exec(a) || [])[1]).filter(Boolean));
    for (const b of store.allBlobs()) if (!used.has(b.h) && t - b.at > DAY) store.delBlob(b.h);
  }

  // ── 조회수 (작가 페이지, 대표님 지시 2026-12-02) ──
  // 한 사람이 같은 화를 같은 날 여러 번 열어도 1회. 사람 구분은 그날만 쓰는 해시(이메일·IP 원문은 남기지 않음), 다음 날 버린다.
  // 작가 자신이 연 것은 세지 않는다. 유료 조회 = 유료 회차를 포인트로 열어 읽은 횟수(같은 규칙).
  const KST = 9 * 3600000;
  const dayOf = t => new Date(t + KST).toISOString().slice(0, 10);
  const daySalt = new Map();
  function countView(w, n, ctx, paid) {
    const v = ctx.viewer ? ctx.viewer() : '';
    if (v && v === 'u:' + w.email) return;   // 작가 본인
    const d = dayOf(now());
    if (v) {
      if (!daySalt.has(d)) { daySalt.clear(); daySalt.set(d, crypto.randomBytes(16).toString('hex')); store.clearSeen && store.clearSeen(d); }
      const k = sha(daySalt.get(d) + '|' + v + '|' + w.id + '/' + n);
      if (store.seen(d, k)) return;
    }
    store.addView(w.id, n, d, paid);
  }
  // 작가 = 게시한 작품이 하나라도 있는 계정 (내린 작품은 휴지통 동안도 작가로 본다)
  const worksOfUser = u => store.allWorks().filter(w => w.email === u.email);
  function authorOf(u) {
    const ws = worksOfUser(u).filter(w => !w.deleted);
    return { author: worksOfUser(u).length > 0, works: ws.length };
  }
  // 작가 본인 작품만: 기간(날짜, 한국 시간) 안의 작품별·화별·날짜별 조회수·유료 조회수. 독자(작품 없음)는 403
  function stats(u, q) {
    const ws = worksOfUser(u);
    if (!ws.length) no('not_author');
    const D = /^\d{4}-\d{2}-\d{2}$/;
    const to = D.test(q.get('to') || '') ? q.get('to') : dayOf(now());
    let from = D.test(q.get('from') || '') ? q.get('from') : dayOf(Date.parse(to) - 29 * DAY);
    if (from > to) no('bad_request', { field: 'from' });
    if (Date.parse(to) - Date.parse(from) > 365 * DAY) from = dayOf(Date.parse(to) - 365 * DAY);
    const days = []; for (let t = Date.parse(from); t <= Date.parse(to); t += DAY) days.push(new Date(t).toISOString().slice(0, 10));
    const sum = a => a.reduce((s, x) => ({ views: s.views + x.views, paidViews: s.paidViews + x.paidViews }), { views: 0, paidViews: 0 });
    const works = ws.map(w => {
      const rows = store.viewsOf(w.id).filter(r => r.d >= from && r.d <= to);
      const eps = store.epsOf(w.id).map(e => ({ n: e.n, title: e.title, status: epState(w, e), ...sum(rows.filter(r => r.n === e.n)) }));
      // 지운 화에 남은 기록도 합계에는 넣는다
      const daily = days.map(d => ({ d, ...sum(rows.filter(r => r.d === d)) }));
      return { id: w.id, title: w.title, cover: w.cover, status: w.deleted ? 'hidden' : w.status, rating: w.rating, ...sum(rows), episodes: eps, daily };
    });
    return { from, to, ...sum(works), works, settle: null };   // 정산 예상: 결제 연결 뒤 (points.js 정산과 맞춤)
  }

  // 예전 규칙으로 검토 대기에 걸려 있던 작품·화를 바로 공개로 (서버가 새로 뜰 때 한 번). 운영자가 막은 것(blocked)은 그대로
  let pendingOpened = false;
  function openPending() {
    for (const w of store.allWorks()) {
      if (w.deleted) continue;
      if (w.status === 'review') store.putWork(w.id, { ...w, status: 'live' });
      for (const e of store.epsOf(w.id)) if (e.status === 'review' && !e.blocked) store.putEp(w.id, e.n, { ...e, status: 'ready' });
    }
  }
  async function route(req, url, ctx) {
    if (!pendingOpened) { pendingOpened = true; try { openPending(); } catch { pendingOpened = false; } }
    const { json } = ctx, M = req.method, p = url.pathname;
    let m;
    // ── 누구나 ──
    if (M === 'GET' && p === '/v1/pub/catalog') return json(catalog(ctx), 200, { 'cache-control': 'public, max-age=60' });
    if (M === 'GET' && (m = /^\/v1\/pub\/img\/([0-9a-f]{64})\.(webp|jpg|png|mp4|webm)$/.exec(p))) {
      if (!publicRefs(ctx).has(m[1])) no('not_found');
      const b = await store.getBlob(m[1]);   // 실제 서버는 R2에서 (비동기)
      if (!b) no('not_found');
      return new Response(b.data, { headers: { 'content-type': b.type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
    }
    if (M === 'GET' && (m = /^\/v1\/pub\/works\/([a-z0-9-]+)$/.exec(p))) {
      const w = store.getWork(m[1]);
      if (!workLive(w, ctx)) no('not_found');
      const out = publicWork(w, ctx);
      if (!out.episodes.length) no('not_found');
      return json(out, 200, { 'cache-control': 'public, max-age=60' });
    }
    if (M === 'GET' && (m = /^\/v1\/pub\/works\/([a-z0-9-]+)\/(\d+)$/.exec(p))) {
      const w = store.getWork(m[1]), e = w && store.getEp(w.id, +m[2]);
      if (!workLive(w, ctx) || !epVisible(e)) no('not_found');
      const paid = isPaid(e);
      if (paid && !(ctx.unlocked && await ctx.unlocked(w.id, e.n))) no('paid', { price: e.price, freeAt: e.freeAt || null });
      countView(w, e.n, ctx, paid);
      // 조회수를 세려고 캐시는 매번 서버에 묻게 (화 글은 작고, 그림은 따로 오래 캐시)
      return new Response(e.ndc, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': paid ? 'private, no-store' : 'no-cache' } });
    }

    // ── 로그인한 사람 (독자도) : 내가 작가인지, 작가 통계 ──
    const u = ctx.auth();
    if (M === 'GET' && p === '/v1/pub/me') return json(authorOf(u));
    if (M === 'GET' && p === '/v1/pub/stats') return json(stats(u, url.searchParams));

    // ── 작가 (로그인 + 'pub' 권한) ──
    if (ctx.can && !ctx.can('pub')) no('forbidden');
    if (M === 'GET' && p === '/v1/pub/mine') return json(mine(u));
    const b = M === 'PUT' && /^\/v1\/pub\/blobs\//.test(p) ? null : await req.json().catch(() => ({}));

    if (M === 'POST' && p === '/v1/pub/blobs/missing') {
      const hs = Array.isArray(b.hashes) ? b.hashes.filter(h => HASH.test(h)).slice(0, 2000) : [];
      return json({ missing: hs.filter(h => !store.hasBlob(h)) });
    }
    if (M === 'PUT' && (m = /^\/v1\/pub\/blobs\/([0-9a-f]{64})$/.exec(p))) {
      const d = dayOf(now()), up = store.uploadsOf(d, u.email);
      if (up.n >= LIMITS.dayFiles || up.bytes >= LIMITS.dayBytes) no('daily_upload'); // 본문을 읽기 전에
      const buf = Buffer.from(await req.arrayBuffer());
      if (up.bytes + buf.length > LIMITS.dayBytes) no('daily_upload');
      const ext = sniff(buf);
      if (!ext || buf.length > (/mp4|webm/.test(ext) ? LIMITS.video : LIMITS.image)) no('bad_image');
      if (sha(buf) !== m[1]) no('hash_mismatch');
      if (!store.hasBlob(m[1])) { store.uploadsOf(d, u.email, buf.length); await store.putBlob(m[1], { type: TYPES[ext], ext, size: buf.length, data: buf, email: u.email, at: now() }); }
      return json({ ok: true, path: `assets/${m[1]}.${ext}` });
    }
    if (M === 'POST' && p === '/v1/pub/works') {
      if (b.rights !== true) no('rights_needed');
      if (store.allWorks().filter(w => w.email === u.email && !w.deleted).length >= LIMITS.works) no('too_many');
      const f = workFields(b, u);
      let id = String(b.slug || '').toLowerCase();
      if (!SLUG.test(id) || id.length > 40 || RESERVED.test(id)) id = 'w' + crypto.randomBytes(5).toString('hex');
      for (let base = id, i = 2; store.getWork(id); i++) id = base + '-' + i;
      const t = now();
      // 2026-12-05 대표님: "그냥 올라오면 다 승인하고 바로 올려 나중에 문제되면 그때 내리던지 하자" — 새 작품은 언제나 바로 공개 (예전: 막힌 작품이 있는 계정은 검토 대기). 문제가 되면 운영자가 어드민에서 내린다
      const status = 'live';
      store.putWork(id, { email: u.email, title: f.title, pen: f.pen, synopsis: f.synopsis || '', genres: f.genres || [], rating: f.rating || 'all', days: f.days || [], done: !!f.done, ai: !!f.ai,
        lang: f.lang || 'ko', medium: f.medium || 'webtoon', cover: f.cover || '', status, rights: t, createdAt: t, updatedAt: t, deleted: 0, flag: f.flag || null });
      return json({ id, status, ...(f.flag ? { warning: f.flag } : {}) }, 201);
    }
    if ((m = /^\/v1\/pub\/works\/([a-z0-9-]+)$/.exec(p)) && (M === 'PUT' || M === 'DELETE')) {
      const w = own(u, m[1]);
      if (M === 'DELETE') { store.putWork(w.id, { ...w, deleted: now() }); return json({ ok: true, keepDays: LIMITS.trashDays }); }
      const wf = workFields(b, u, w);
      store.putWork(w.id, { ...w, ...wf, updatedAt: now() });
      return json({ id: w.id, status: w.status, ...(wf.flag ? { warning: wf.flag } : {}) });
    }
    if ((m = /^\/v1\/pub\/works\/([a-z0-9-]+)\/episodes\/(\d{1,4})$/.exec(p)) && (M === 'PUT' || M === 'DELETE')) {
      const w = own(u, m[1]), n = +m[2], old = store.getEp(w.id, n);
      if (!n) no('bad_request', { field: 'n' });
      if (M === 'DELETE') { if (!old) no('not_found'); store.putEp(w.id, n, { ...old, deleted: now() }); return json({ ok: true, keepDays: LIMITS.trashDays }); }
      if (!old && store.epsOf(w.id).length >= LIMITS.episodes) no('too_many');
      // 웹툰: 웹툰뷰어에서 말풍선까지 구운 세로 그림 조각 목록(images) → 조각마다 컷 하나인 독자용 화 (대표님 결정 2026-12-02)
      // 소설·옛 방식: ndc 글. 대사 글(text)은 정책 검사에만 쓰고 저장하지 않는다
      let raw;
      if (Array.isArray(b.images)) {
        if (!b.images.length || b.images.length > LIMITS.slices) no('bad_request', { field: 'images' });
        raw = `---\ntitle: ${w.title}\nepisode: ${n}\n---\n` + b.images.map((a, i) => `### ${i + 1}\n#### 결과\n- 채택: ![](${String(a)})`).join('\n') + '\n';
      } else raw = String(b.ndc || '');
      if (!raw || Buffer.byteLength(raw) > LIMITS.ndc || String(b.text || '').length > LIMITS.ndc) no('bad_request', { field: 'ndc' });
      const ndc = slimNdc(raw, { medium: w.medium });   // 작품 매체 먼저 (화 머리말에 medium이 없는 예전 소설도 본문을 지킴)
      const refs = media(ndc);
      const bad = refs.filter(a => !ASSET.test(a));
      if (bad.length) no('bad_path', { paths: bad.slice(0, 10) });
      if (w.medium !== 'novel' && !refs.length && !/^#### (장면|Scene)$/m.test(ndc)) no('empty');
      const missing = [...new Set(refs.map(a => ASSET.exec(a)[1]).filter(h => !store.hasBlob(h)))];
      if (missing.length) no('missing_images', { missing });
      const title = str(b.title, LIMITS.title, 'title');
      const flag = check(title + '\n' + readerText(ndc) + '\n' + String(b.text || ''), w.rating, b.ack);
      let at = b.publishAt == null || b.publishAt === '' ? now() : typeof b.publishAt === 'number' ? b.publishAt : Date.parse(b.publishAt);
      if (!Number.isFinite(at) || at < now() - 60000 || at > now() + 365 * DAY) no('bad_time');
      at = Math.max(at, now());
      const price = Math.max(0, Math.floor(+b.price || 0)), freeAt = b.freeAt ? +new Date(b.freeAt) || 0 : 0;   // 유료 자리만 (결제 세션 몫)
      // 검수는 자동 검사만 (대표님 결정 2026-12-02): 통과하면 바로(예약 시각에) 공개, 운영자가 막은 작품만 대기
      // 막힌 화를 다시 올려도 막힌 채 검토 대기 (예전: 다시 올리면 공개됨, 보안 점검 12-04)
      // 2026-12-05: 검토 대기 없이 바로(예약 시각에) 공개. 운영자가 막은 화를 다시 올린 것만 막힌 채로 (막힌 작품은 epState가 'blocked')
      const status = old && old.blocked ? 'review' : 'ready';
      store.putEp(w.id, n, { title, ndc, publishAt: at, price, freeAt, status, rev: (old ? old.rev : 0) + 1, updatedAt: now(), deleted: 0, blocked: old ? !!old.blocked : false, flag });
      store.putWork(w.id, { ...w, updatedAt: now() });
      return json({ n, status: epState(w, store.getEp(w.id, n)), rev: (old ? old.rev : 0) + 1, publishAt: at, ...(flag ? { warning: flag } : {}) });
    }
    no('not_found');
  }

  async function handle(req, url, ctx) {
    try { return await route(req, url, ctx); }
    catch (e) {
      if (!(e instanceof PubError)) throw e;
      return ctx.json({ error: e.code, message: e.message, ...(e.extra || {}) }, STATUS[e.code] || 400);
    }
  }

  // 운영자 (server/tools 에서, 신고 처리): 최근 올라온 것·막기·풀기. 승인 단계는 없다(자동 검사만)
  const admin = {
    // 어드민 화면용: 매체, 막은 화, 검토 대기 화(막지 않은 review)도 함께. 검토 대기 작품·화가 있는 것을 맨 앞에
    recent: (since = 0) => store.allWorks().filter(w => !w.deleted && w.updatedAt >= since).map(w => {
      const eps = store.epsOf(w.id).filter(e => !e.deleted);
      return { id: w.id, title: w.title, pen: w.pen, medium: w.medium || 'webtoon', rating: w.rating, status: w.status, episodes: eps.map(e => e.n),
        blocked: eps.filter(e => e.blocked).map(e => e.n), review: eps.filter(e => (e.status === 'review' || e.flag) && !e.blocked).map(e => e.n),
        flagged: [...(w.flag ? [{ n: 0, ...w.flag }] : []), ...eps.filter(e => e.flag && !e.blocked).map(e => ({ n: e.n, ...e.flag }))] };
    }).sort((a, b) => (b.status === 'review' || b.review.length > 0 || b.flagged.length > 0) - (a.status === 'review' || a.review.length > 0 || a.flagged.length > 0)),
    // 경고 후 올라온 것(운영자 검토 필요)만: 작품·화·사유(minor|real_person)·걸린 문장
    flagged: () => store.allWorks().filter(w => !w.deleted && w.status !== 'blocked').flatMap(w => [
      ...(w.flag ? [{ id: w.id, title: w.title, n: 0, ...w.flag }] : []),
      ...store.epsOf(w.id).filter(e => !e.deleted && !e.blocked && e.flag).map(e => ({ id: w.id, title: w.title, n: e.n, ...e.flag }))]).sort((a, b) => b.flaggedAt - a.flaggedAt),
    block(id, n) {
      const w = store.getWork(id); if (!w) no('not_found');
      if (n == null) store.putWork(id, { ...w, status: 'blocked' });
      else { const e = store.getEp(id, n); if (!e) no('not_found'); store.putEp(id, n, { ...e, blocked: true, status: 'review' }); }
      return true;
    },
    unblock(id, n) {
      const w = store.getWork(id); if (!w) no('not_found');
      if (n == null) {
        store.putWork(id, { ...w, status: 'live', flag: null });   // [승인]·풀기 = 운영자가 확인함 → 검토 표시도 지움
        for (const e of store.epsOf(id)) if ((e.status === 'review' || e.flag) && !e.blocked) store.putEp(id, e.n, { ...e, status: 'ready', flag: null });
      } else { const e = store.getEp(id, n); if (!e) no('not_found'); store.putEp(id, n, { ...e, blocked: false, status: 'ready', flag: null }); }
      return true;
    },
  };

  return { handle, catalog, tidy, admin };
}

module.exports = { createPub, LIMITS, MSG, sniff };
