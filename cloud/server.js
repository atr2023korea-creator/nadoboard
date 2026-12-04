// 나도 클라우드 서버 부분: /v1/cloud/* (DESIGN.md 10장). server/core.js 가 로그인 확인 뒤 여기로 넘긴다.
// 흐름: 없는 덩어리 묻기 → 덩어리 올리기(해시 확인·암호화) → "기준 판 N에서 이렇게 바뀜" 한 번에 확정(commit)
// 충돌: 같은 파일을 다르게 고쳤으면 둘 다 남긴다 — 원래 이름은 ① 그림 연결 줄(assets/…)을 잃지 않는 쪽 ② 더 최근에 고친 쪽(기기가 알려 준 고친 때 m)
//   ③ 모르면 서버 쪽. 밀린 쪽은 "이름 (충돌 기기 날짜).확장자"로 나란히. 지움보다 고침이 이긴다.
'use strict';
const crypto = require('crypto');
const { sha256 } = require('./crypto');

const GB = 1024 ** 3, MB = 1024 ** 2, DAY = 86400000;
// 요금제별 용량·기록 보관 (DESIGN.md 9장, 2026-11-30 사용자 승인: 무료 1GB)
const CLOUD_PLANS = {
  free: { quota: 1 * GB, keep: 10, keepDays: 7 },
  basic: { quota: 20 * GB, keep: 30, keepDays: 30 },
  creator: { quota: 100 * GB, keep: 30, keepDays: 30 },
  studio: { quota: 500 * GB, keep: 100, keepDays: 90 },
};
const TRASH_DAYS = 30;
const PRICING_PLANS = require('../server/pricing').PLANS;
const EXT = /\.(ndc|md|png|jpe?g|webp|gif|svg|avif|ndx|mp4|webm|mov|m4v|json)$/i; // ndx: 나도그림(레이어·획), mov·m4v: 폰·맥 영상
// 숨김 폴더 중 예외: 마스터 콘티 백업(.nado-backup/시각_바꾼내용_마스터.ndc, NDC-SPEC v0.3 4절)만. 화 파일 백업은 올리지 않는다
const MASTER_BACKUP = /^\.nado-backup\/[^/.][^/]*_(마스터|master)\.ndc$/;
const MAX = { text: 2 * MB, image: 30 * MB, draw: 100 * MB, video: 300 * MB }; // draw: 나도그림 .ndx (레이어 그림이 든 zip)
// 덩어리 하나(PUT 한 번)의 한도. Cloudflare 요청 한도 100MB·Durable Object 메모리 128MB 아래로 (DESIGN.md 3장)
// 이보다 큰 파일(영상)은 기기가 조각(PART, 16MB)으로 나눠 조각마다 올리고, 매니페스트에 p:[조각 해시…]로 적는다
const PUT_MAX = 30 * MB, PART = 16 * MB, MAX_PARTS = Math.ceil(MAX.video / PART);
const kindOf = p => /\.(ndc|md|json|svg)$/i.test(p) ? 'text' : /\.(mp4|webm|mov|m4v)$/i.test(p) ? 'video' : /\.ndx$/i.test(p) ? 'draw' : 'image';
const HASH = /^[0-9a-f]{64}$/;
const RATINGS = ['all', '12', '15', '19'];

// 작품 폴더 안 상대 경로만 (커넥터와 같은 원칙). 숨김(.nado-backup, .nado-cloud.json)·상위 폴더·절대 경로·드라이브 금지
function safePath(p) {
  if (typeof p !== 'string' || !p || p.length > 200 || p !== p.normalize('NFC')) return false;
  if (/[\\:\x00-\x1f*?"<>|]/.test(p) || p.startsWith('/')) return false;
  if (MASTER_BACKUP.test(p)) return true;
  const parts = p.split('/');
  if (parts.length > 4 || parts.some(s => !s || s.startsWith('.') || s.endsWith(' ') || s.endsWith('.'))) return false;
  return EXT.test(p);
}

function createCloud({ store, vault, now = () => Date.now(), plans = null }) {
  const reserved = new Map(); // 계정 → 지금 저장 중인 바이트 (동시 올리기 용량 검사)
  // 요금제 → 용량 등급 (헤비 업로더·이용권은 요금표의 cloud 칸). plans(): 관리자가 고친 요금표(server/price-book.js)의 PLANS, 없으면 pricing.js 기본값
  let plansOf = typeof plans === 'function' ? plans : () => PRICING_PLANS;
  const tierOf = plan => { let P; try { P = plansOf() || PRICING_PLANS; } catch { P = PRICING_PLANS; } return (P[plan] || PRICING_PLANS[plan] || {}).cloud || plan; };
  const planOf = u => CLOUD_PLANS[u.plan !== 'free' && u.periodEnd > now() ? tierOf(u.plan) : 'free'] || CLOUD_PLANS.free;
  const used = email => store.blobsOf(email).reduce((s, b) => s + b.size, 0);
  function dataKey(email) {
    let w = store.getKey(email);
    if (!w) { w = vault.newWrappedKey(email); store.setKey(email, w); }
    return vault.unwrap(email, w);
  }
  const brief = (id, w) => ({ id, name: w.name, rev: w.rev, rating: w.rating, size: Object.values(w.files).reduce((s, f) => s + f.n, 0), updatedAt: w.updatedAt });
  const files = w => Object.fromEntries(Object.entries(w.files).map(([p, f]) => [p, f]));

  // 오래된 판·휴지통 정리, 어디에도 안 쓰이는 덩어리 지우기
  function tidy(email) {
    const t = now(), refs = new Set();
    for (const w of store.worksOf(email)) {
      if (w.deleted && t - w.deleted > TRASH_DAYS * DAY) { store.delWork(w.id); continue; }
      const p = planOf({ plan: w.ownerPlan || 'free', periodEnd: w.ownerPeriodEnd || 0 });
      w.history = w.history.filter((h, i, a) => i >= a.length - p.keep && (h.rev === w.rev || t - h.at <= p.keepDays * DAY));
      store.putWork(w.id, Object.fromEntries(Object.entries(w).filter(([k]) => k !== 'id')));
      const add = f => { refs.add(f.h); if (f.p) for (const x of f.p) refs.add(x); };
      for (const h of w.history) for (const f of Object.values(h.files)) add(f);
      for (const f of Object.values(w.files)) add(f);
    }
    return refs;
  }
  async function gc(email, keepAlso = []) {
    const refs = tidy(email);
    for (const h of keepAlso) refs.add(h);
    for (const b of store.blobsOf(email)) if (!refs.has(b.h) && !pending.has(email + ':' + b.h)) await store.delBlob(email, b.h);
  }
  // 올렸지만 아직 확정 안 한 덩어리 (확정 전 정리에서 지우지 않음, 1일 지나면 정리 대상)
  const pending = new Map();
  const markPending = (email, h) => pending.set(email + ':' + h, now());
  const cleanPending = () => { for (const [k, t] of pending) if (now() - t > DAY) pending.delete(k); };

  function ownWork(u, id, { allowDeleted = false } = {}) {
    const w = store.getWork(id);
    if (!w || w.email !== u.email || (w.deleted && !allowDeleted)) return null;
    return w;
  }
  const save = (id, w) => store.putWork(id, w);

  function conflictName(p, device, t, taken) {
    const d = new Date(t + 9 * 3600000); // 한국 시간
    const two = n => String(n).padStart(2, '0');
    const stamp = `${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())} ${two(d.getUTCHours())}시${two(d.getUTCMinutes())}분`;
    const dot = p.lastIndexOf('.'), base = p.slice(0, dot), ext = p.slice(dot);
    const who = String(device || '다른 기기').replace(/[\\/:*?"<>|.\x00-\x1f]/g, '').slice(0, 20).trim() || '다른 기기';
    let name = `${base} (충돌 ${who} ${stamp})${ext}`, i = 2;
    while (taken[name]) name = `${base} (충돌 ${who} ${stamp} ${i++})${ext}`;
    return name;
  }

  // 충돌 때 원래 이름을 누가 가질까: 내(올리는 기기) 판이 이기면 true
  // ① 글 파일에서 한쪽만 그림 연결(assets/…)을 잃게 되면 잃지 않는 쪽 (크레딧을 써서 만든 시트·컷 그림 연결이 사라지지 않게)
  // ② 글 파일이고 내가 이 파일의 지난 판을 알고 고쳤으면(known: 보낸 b가 빈칸 아님) 방금 저장한 내 판 — 서버의 옛 판은 충돌 사본으로
  //    (2026-12-03 태블릿 소설이 저장 뒤 동기화에서 서버 옛 판으로 덮여 사라짐: 고친 때 비교로 옛 판이 원래 이름을 가져갈 수 있었다)
  // ③ 그 밖(그림, 처음 잇는 폴더처럼 지난 판을 모름): 기기가 알려 준 고친 때(m)가 서버 판의 고친 때(m, 없으면 올린 때 t)보다 나중이면 내 판
  const LINK = /assets\/[^\s)"'\]>]+/g;
  async function textOf(email, h) {
    const b = await store.getBlob(email, h);
    return b ? Buffer.from(vault.decrypt(dataKey(email), email, h, b.box)).toString('utf8') : null;
  }
  async function mineWins(email, path, cur, mine, m, known = false) {
    if (kindOf(path) === 'text') {
      const [a, b] = await Promise.all([textOf(email, mine), textOf(email, cur.h)]);
      if (a !== null && b !== null) {
        const la = new Set(a.match(LINK) || []), lb = new Set(b.match(LINK) || []);
        const loseIfServer = [...la].some(x => !lb.has(x)), loseIfMine = [...lb].some(x => !la.has(x));
        if (loseIfServer !== loseIfMine) return loseIfServer;
      }
      if (known) return true;
    }
    return m > 0 && m > (cur.m || cur.t || 0);
  }

  // ctx: { user, device:{ id, name }, can(scope), fail, json, body, audit(ev) }
  async function handle(req, url, ctx) {
    const { user: u, fail, json, body, audit } = ctx;
    const m = url.pathname.match(/^\/v1\/cloud(?:\/works(?:\/([\w-]+)(?:\/(commit|history|restore|undelete|files\/([0-9a-f]{64})))?)?|\/blobs\/(missing|[0-9a-f]{64}))?$/);
    if (!m) fail('not_found');
    const [, id, sub, fileHash, blob] = m, method = req.method;
    const write = method !== 'GET';
    if (!ctx.can(write ? 'cloud' : 'cloud:read')) fail('forbidden');
    cleanPending();

    // 내 클라우드: 용량과 작품 목록
    if (method === 'GET' && url.pathname === '/v1/cloud') {
      const list = store.worksOf(u.email);
      return json({ used: used(u.email), quota: planOf(u).quota,
        works: list.filter(w => !w.deleted).map(w => brief(w.id, w)),
        trash: list.filter(w => w.deleted).map(w => ({ ...brief(w.id, w), deletedAt: w.deleted })) });
    }
    if (method === 'POST' && url.pathname === '/v1/cloud/works') {
      const b = await body(req), name = typeof b.name === 'string' ? b.name.trim() : '';
      const rating = b.rating === undefined ? 'all' : b.rating;
      if (!name || name.length > 100 || !RATINGS.includes(rating)) fail('bad_request');
      if (store.worksOf(u.email).length >= 500) fail('too_big');
      const wid = crypto.randomUUID();
      save(wid, { email: u.email, name, rating, rev: 0, files: {}, history: [{ rev: 0, at: now(), device: ctx.device.name, changed: [], files: {} }], deleted: 0, updatedAt: now(), ownerPlan: u.plan, ownerPeriodEnd: u.periodEnd });
      audit({ kind: 'work_create', work: wid });
      return json({ id: wid, rev: 0 });
    }
    // 없는 덩어리 묻기
    if (blob === 'missing' && method === 'POST') {
      const b = await body(req);
      if (!Array.isArray(b.hashes) || b.hashes.length > 5000 || !b.hashes.every(h => HASH.test(h))) fail('bad_request');
      return json({ missing: [...new Set(b.hashes)].filter(h => !store.hasBlob(u.email, h)) });
    }
    // 덩어리 올리기: 서버가 해시를 다시 계산해 맞을 때만 받고, 암호화해서 저장
    if (blob && method === 'PUT') {
      const len = +req.headers.get('content-length') || 0;
      if (len > PUT_MAX) fail('too_big');
      const bytes = Buffer.from(await req.arrayBuffer());
      if (bytes.length > PUT_MAX) fail('too_big');
      if (sha256(bytes) !== blob) fail('bad_hash');
      if (!store.hasBlob(u.email, blob)) {
        // 저장(await)하는 동안 같은 계정의 다른 올리기가 용량 검사를 같이 통과하지 않게, 올리는 중인 바이트를 먼저 잡아 둔다 (보안 점검 12-04)
        const busy = reserved.get(u.email) || 0;
        if (used(u.email) + busy + bytes.length > planOf(u).quota) fail('no_space');
        reserved.set(u.email, busy + bytes.length);
        try { await store.putBlob(u.email, blob, { size: bytes.length, box: vault.encrypt(dataKey(u.email), u.email, blob, bytes) }); }
        finally { const left = (reserved.get(u.email) || 0) - bytes.length; if (left > 0) reserved.set(u.email, left); else reserved.delete(u.email); }
      }
      markPending(u.email, blob);
      return json({ ok: true });
    }
    if (!id) fail('not_found');
    const w = ownWork(u, id, { allowDeleted: sub === 'undelete' });
    if (!w) fail('not_found'); // 남의 작품은 있는지조차 알려 주지 않는다

    // 매니페스트: { 경로: { h 해시, n 크기, d 기기, t 때 } }
    if (!sub && method === 'GET') {
      const since = url.searchParams.get('since');
      if (since !== null && +since === w.rev) return json({ rev: w.rev, same: true });
      return json({ id, name: w.name, rev: w.rev, rating: w.rating, files: files(w) });
    }
    if (!sub && method === 'DELETE') { // 휴지통 30일
      save(id, { ...w, deleted: now() });
      audit({ kind: 'work_delete', work: id });
      return json({ ok: true, trashDays: TRASH_DAYS });
    }
    if (sub === 'undelete' && method === 'POST') {
      if (!w.deleted) fail('bad_request');
      save(id, { ...w, deleted: 0 });
      audit({ kind: 'work_undelete', work: id });
      return json({ ok: true });
    }
    // 파일 내용 받기: 이 작품(지금 또는 지난 판)에 있는 덩어리·조각만
    if (fileHash && method === 'GET') {
      const all = [Object.values(w.files), ...w.history.map(h => Object.values(h.files))].flat();
      const whole = all.find(f => f.h === fileHash && f.p);
      if (whole) { // 조각으로 나뉜 큰 파일을 통째로: 조각을 하나씩 풀어 이어 보낸다 (메모리에는 조각 하나만)
        const key = dataKey(u.email), parts = whole.p.slice();
        if (!parts.every(x => store.hasBlob(u.email, x))) fail('not_found');
        const stream = new ReadableStream({
          async pull(ctl) {
            if (!parts.length) return ctl.close();
            const x = parts.shift(), b = await store.getBlob(u.email, x);
            if (!b) return ctl.error(new Error('part missing'));
            ctl.enqueue(new Uint8Array(vault.decrypt(key, u.email, x, b.box)));
          },
        });
        return new Response(stream, { headers: { 'content-type': 'application/octet-stream', 'content-length': String(whole.n), 'x-nado-hash': fileHash, 'cache-control': 'private, no-store' } });
      }
      const inWork = all.some(f => f.h === fileHash || (f.p && f.p.includes(fileHash)));
      const b = inWork && await store.getBlob(u.email, fileHash);
      if (!b) fail('not_found');
      const bytes = vault.decrypt(dataKey(u.email), u.email, fileHash, b.box);
      return new Response(bytes, { headers: { 'content-type': 'application/octet-stream', 'x-nado-hash': fileHash, 'cache-control': 'private, no-store' } });
    }
    if (sub === 'history' && method === 'GET') {
      // ?rev=N: 지난 판 하나의 파일 목록 (한 화만 지난 글 보기·되돌리기, 2026-12-04 대표님 4번). 내용은 files/<hash> 로 받는다
      const want = url.searchParams.get('rev');
      if (want != null) { const h = w.history.find(x => x.rev === Number(want)); if (!h) fail('not_found'); return json({ rev: h.rev, at: h.at, files: h.files }); }
      return json({ items: w.history.slice().reverse().map(h => ({ rev: h.rev, at: h.at, device: h.device, changed: h.changed })) });
    }
    if (sub === 'restore' && method === 'POST') { // 되살리기도 새 판으로
      const b = await body(req), h = w.history.find(x => x.rev === b.rev);
      if (!h) fail('not_found');
      const rev = w.rev + 1, changed = [...new Set([...Object.keys(w.files), ...Object.keys(h.files)])].filter(p => (w.files[p] || {}).h !== (h.files[p] || {}).h);
      w.history.push({ rev, at: now(), device: ctx.device.name, changed, files: { ...h.files }, restoredFrom: h.rev });
      save(id, { ...w, rev, files: { ...h.files }, updatedAt: now(), ownerPlan: u.plan, ownerPeriodEnd: u.periodEnd });
      audit({ kind: 'work_restore', work: id, rev: h.rev });
      await gc(u.email);
      return json({ rev });
    }
    if (sub === 'commit' && method === 'POST') {
      const b = await body(req);
      if (!Number.isInteger(b.base) || b.base < 0 || b.base > w.rev || !Array.isArray(b.changes) || b.changes.length > 5000) fail('bad_request');
      const seen = new Set();
      for (const c of b.changes) {
        if (c && typeof c.path === 'string') c.path = c.path.normalize('NFC'); // 맥·아이폰의 NFD 이름도 NFC 하나로 받는다 (같은 이름이 두 꼴로 생기지 않게)
        if (!c || !safePath(c.path) || seen.has(c.path) || (c.h !== null && c.h !== undefined && !HASH.test(c.h))) fail('bad_path');
        seen.add(c.path);
        if (c.m !== undefined && !(Number.isFinite(c.m) && c.m >= 0)) fail('bad_request');
        if (c.b !== undefined && c.b !== '' && !HASH.test(c.b)) fail('bad_request'); // b: 이 기기가 지난번에 맞춘 그 파일의 해시 ('' = 없던 파일)
        if (c.p !== undefined) { // 조각으로 나뉜 큰 파일: 조각이 모두 있어야 하고, 마지막 조각 말고는 PART 크기
          if (!c.h || !Array.isArray(c.p) || c.p.length < 2 || c.p.length > MAX_PARTS || !c.p.every(x => HASH.test(x))) fail('bad_request');
          if (!c.p.every(x => store.hasBlob(u.email, x))) fail('missing_blob');
          if (c.p.slice(0, -1).some(x => store.blobSize(u.email, x) !== PART)) fail('bad_request');
          c.n = c.p.reduce((s, x) => s + store.blobSize(u.email, x), 0);
          if (c.n > MAX[kindOf(c.path)]) fail('too_big');
        } else if (c.h) {
          if (!store.hasBlob(u.email, c.h)) fail('missing_blob');
          c.n = store.blobSize(u.email, c.h);
          if (c.n > MAX[kindOf(c.path)]) fail('too_big');
        }
      }
      // 기준 판의 모습 (보관 기간이 지나 없으면 "모르는 기준" → 서버와 다른 것은 모두 충돌로 남긴다)
      const baseFiles = b.base === w.rev ? w.files : (w.history.find(h => h.rev === b.base) || {}).files || null;
      const next = { ...w.files }, t = now(), dev = ctx.device.name, conflicts = [], changed = [];
      for (const c of b.changes) {
        const cur = w.files[c.path], mine = c.h || null;
        const m = c.m > 0 ? Math.min(c.m, t + 5 * 60000) : 0; // 기기 시계가 앞서 있어도 서버 시각 + 5분까지만 믿는다
        const entry = () => ({ h: mine, n: c.n, d: dev, t, ...(m ? { m } : {}), ...(c.p ? { p: c.p.slice() } : {}) });
        // 서버가 바꿨나: 기기가 보낸 지난 해시(b)로 본다. b가 없으면(예전 기기) 기준 판으로 보는데, 지난 판이 솎여 기준 판이 없으면 모두 충돌이 된다
        // (태블릿 자동 저장이 3초마다 판을 만들어 무료 10판이 금방 차서, 다른 기기가 올리면 안 바뀐 파일까지 가짜 충돌이 났다, 2026-12-03)
        const serverChanged = typeof c.b === 'string' ? (cur || {}).h !== (c.b || undefined) : !baseFiles || (baseFiles[c.path] || {}).h !== (cur || {}).h;
        if ((cur || {}).h === (mine || undefined)) continue; // 이미 같다
        if (!serverChanged || !cur) { // 서버는 안 바꿈, 또는 서버가 지웠는데 나는 고침(고침이 이긴다)
          if (mine) next[c.path] = entry();
          else if (!serverChanged) delete next[c.path];
          else continue;
          changed.push(c.path);
        } else if (!mine) { // 나는 지웠는데 서버는 고침 → 서버 것을 살린다
          conflicts.push({ path: c.path, kept: 'server' });
        } else if (await mineWins(u.email, c.path, cur, mine, m, typeof c.b === 'string' && c.b !== '')) { // 둘 다 고침, 내 판이 원래 이름 → 서버 판을 그 기기 이름으로 옆에
          const savedAs = conflictName(c.path, cur.d, cur.t || t, next);
          next[savedAs] = cur; next[c.path] = entry();
          conflicts.push({ path: c.path, savedAs, kept: 'mine' });
          changed.push(c.path, savedAs);
        } else { // 둘 다 고침, 서버 판이 원래 이름 → 내 판을 옆에
          const savedAs = conflictName(c.path, dev, t, next);
          next[savedAs] = entry();
          conflicts.push({ path: c.path, savedAs });
          changed.push(savedAs);
        }
      }
      for (const c of b.changes) for (const x of c.p || (c.h ? [c.h] : [])) pending.delete(u.email + ':' + x);
      if (!changed.length) return json({ rev: w.rev, conflicts, files: files(w) });
      const rev = w.rev + 1;
      w.history.push({ rev, at: t, device: dev, changed, files: next });
      save(id, { ...w, rev, files: next, updatedAt: t, ownerPlan: u.plan, ownerPeriodEnd: u.periodEnd });
      await gc(u.email);
      return json({ rev, conflicts, files: next });
    }
    fail('not_found');
  }

  // usePlans(fn): core.js가 요금표 저장소를 만든 뒤 넘긴다 (어드민 [요금제]에서 바꾼 용량이 바로 한도에 들어가게)
  return { handle, purgeUser: email => store.purgeUser(email), used, usePlans(fn) { if (typeof fn === 'function') plansOf = fn; }, tierOf };
}

module.exports = { createCloud, CLOUD_PLANS, safePath, TRASH_DAYS, MAX, PUT_MAX, PART };
