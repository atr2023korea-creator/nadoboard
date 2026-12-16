// 나도 클라우드 클라이언트 모듈 (편집기·데스크톱·태블릿 공용, DESIGN.md 11장)
// 브라우저: <script src="cloud/client.js"> → window.NadoCloud / Node: require('./cloud/client')
// 파일 읽고 쓰기는 기기마다 다르므로 "폴더 어댑터"를 넘긴다:
//   { list() → ['작품설정.md', 'assets/a.webp', …], read(path) → Uint8Array, write(path, bytes), remove(path),
//     backup?(path) (바꾸거나 지우기 전 이전 내용 남기기), mtime?(path) → 고친 때(ms, 충돌 때 더 최근 판이 원래 이름을 갖게), loadState() → 객체|null, saveState(obj) }
// 맞추기 순서: ① 내가 바꾼 것 올리기(서버가 충돌을 "둘 다 남기기"로 처리) → ② 서버 모습대로 받기. 받은 파일은 해시를 확인한다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NadoCloud = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const EXT = /\.(ndc|md|png|jpe?g|webp|gif|svg|avif|ndx|mp4|webm|mov|m4v|json)$/i; // ndx: 나도그림(레이어·획), mov·m4v: 폰·맥 영상
  // 숨김 폴더 중 예외: 마스터 콘티 백업(.nado-backup/시각_바꾼내용_마스터.ndc, NDC-SPEC v0.3 4절)만. 화 파일 백업은 올리지 않는다
  const MASTER_BACKUP = /^\.nado-backup\/[^/.][^/]*_(마스터|master)\.ndc$/;
  const MASTER_BACKUPS_KEEP = 10; // 클라우드에 올릴 최근 마스터 백업 수
  // 큰 파일(영상)은 16MB 조각으로 나눠 조각마다 올린다 (서버 한 번 올리기 한도 30MB, cloud/server.js PART와 같아야 함)
  const PART = 16 * 1024 * 1024;
  const splitParts = b => { const a = []; for (let i = 0; i < b.length; i += PART) a.push(b.subarray(i, Math.min(i + PART, b.length))); return a; };
  // 서버와 같은 경로 규칙 (서버를 믿지 않고 기기에서도 다시 본다)
  function safePath(p) {
    if (typeof p !== 'string' || !p || p.length > 200 || p !== p.normalize('NFC')) return false;
    if (/[\\:\x00-\x1f*?"<>|]/.test(p) || p.startsWith('/')) return false;
    if (MASTER_BACKUP.test(p)) return true;
    const parts = p.split('/');
    if (parts.length > 4 || parts.some(s => !s || s.startsWith('.') || s.endsWith(' ') || s.endsWith('.'))) return false;
    return EXT.test(p);
  }
  async function sha256(bytes) {
    const d = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(d), b => b.toString(16).padStart(2, '0')).join('');
  }
  class CloudError extends Error { constructor(code, message, status) { super(message || code); this.code = code; this.status = status; } }

  // 서버 요청 묶음. token은 기기 토큰 (주소에 넣지 않고 Authorization 머리로만)
  function createClient({ api, token, fetch: f = globalThis.fetch.bind(globalThis) }) {
    if (!/^https:\/\//.test(api) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(api)) throw new CloudError('https_only', '보안 연결(HTTPS) 주소만 쓸 수 있습니다.');
    let tk = token;
    async function call(method, path, body, raw) {
      const headers = {};
      if (tk) headers.authorization = 'Bearer ' + tk;
      if (body !== undefined && !raw) headers['content-type'] = 'application/json';
      const r = await f(api + path, { method, headers, body: raw ? body : body === undefined ? undefined : JSON.stringify(body) });
      const ct = r.headers.get('content-type') || '';
      if (!r.ok) { const j = ct.includes('json') ? await r.json() : {}; throw new CloudError(j.error || 'http_' + r.status, j.message, r.status); }
      return ct.includes('json') ? r.json() : new Uint8Array(await r.arrayBuffer());
    }
    const w = id => '/v1/cloud/works/' + encodeURIComponent(id);
    return {
      setToken(t) { tk = t; },
      // 로그인 (나도 AI와 같은 이메일 코드). device: 사용자가 알아볼 기기 이름
      start: email => call('POST', '/v1/auth/start', { email }),
      async verify(email, code, device, scopes) { const j = await call('POST', '/v1/auth/verify', { email, code, device, scopes }); tk = j.token; return j; },
      logout: () => call('POST', '/v1/auth/logout', {}),
      logoutAll: () => call('POST', '/v1/auth/logout-all', {}),
      devices: () => call('GET', '/v1/devices'),
      revokeDevice: id => call('DELETE', '/v1/devices/' + encodeURIComponent(id)),
      audit: () => call('GET', '/v1/audit'),
      // 작품
      overview: () => call('GET', '/v1/cloud'),
      createWork: (name, rating) => call('POST', '/v1/cloud/works', { name, rating }),
      manifest: (id, since) => call('GET', w(id) + (since === undefined ? '' : '?since=' + since)),
      missing: hashes => call('POST', '/v1/cloud/blobs/missing', { hashes }),
      put: (hash, bytes) => call('PUT', '/v1/cloud/blobs/' + hash, bytes, true),
      file: (id, hash) => call('GET', w(id) + '/files/' + hash),
      commit: (id, base, changes) => call('POST', w(id) + '/commit', { base, changes }),
      history: id => call('GET', w(id) + '/history'),
      revFiles: (id, rev) => call('GET', w(id) + '/history?rev=' + Number(rev)), // 지난 판 하나의 파일 목록 { rev, at, files }
      restore: (id, rev) => call('POST', w(id) + '/restore', { rev }),
      removeWork: id => call('DELETE', w(id)),
      undelete: id => call('POST', w(id) + '/undelete', {}),
      purgeWork: id => call('DELETE', w(id) + '?purge=1'), // 휴지통의 작품 완전 삭제 (되돌릴 수 없음)
      trashFiles: (id, paths) => call('POST', w(id) + '/trash', { paths }), // 파일만 휴지통으로 (30일, 되살리기 가능)
      untrashFiles: (id, paths) => call('POST', w(id) + '/untrash', { paths }),
      purgeFiles: (id, paths) => call('POST', w(id) + '/purge', { paths }), // 휴지통의 파일 완전 삭제
    };
  }

  // 작품 하나 맞추기. lazy(path)가 참이면 그 파일은 지금 받지 않고 나중에 fetchFile로 (태블릿: 그림 원본은 열 때)
  // 결과: { rev, pushed, pulled, removed, conflicts:[{ path, savedAs? , kept? }], waiting:[나중에 받을 경로], pushedPaths, pulledPaths, removedPaths }
  // 올릴 경로 고르기: 보통 파일 전부 + 마스터 백업은 최근 keep개만 (화 파일 백업·오래된 백업은 올리지 않음)
  // 마스터 엔진(ndc-master.js, window.NadoMaster)이 있으면 그 listBackups 순서를, 없으면 이름 순서(시각이 앞에 있어 새것이 뒤)를 쓴다
  function pickPaths(paths, keep = MASTER_BACKUPS_KEEP) {
    const ok = paths.filter(safePath), backs = ok.filter(p => MASTER_BACKUP.test(p));
    let M = typeof globalThis !== 'undefined' && globalThis.NadoMaster;
    if (!M && typeof require === 'function') { try { M = require('../ndc-master'); } catch { } }
    let recent;
    if (M && M.listBackups) recent = M.listBackups(backs.map(p => p.slice(13)), '_마스터.ndc').slice(0, keep).map(b => '.nado-backup/' + b.name);
    else { // 엔진이 없을 때: 이름 앞 시각(YYYY-MM-DD_HHMM[-k])으로 새것부터
      const key = p => p.slice(13).replace(/^(\d{4}-\d\d-\d\d_\d{4})(?:-(\d+))?_.*/, (m, t, k) => t + '-' + String(k || 1).padStart(4, '0'));
      recent = backs.slice().sort((a, b) => key(b) < key(a) ? -1 : key(b) > key(a) ? 1 : 0).slice(0, keep);
    }
    const set = new Set(recent);
    return ok.filter(p => !MASTER_BACKUP.test(p) || set.has(p));
  }

  // 빈 콘티 위험: 이 폴더의 글(.ndc·.md)이 클라우드의 글보다 훨씬 적은데 올리려 할 때 (새로 만든 빈 콘티를 내용 있는 클라우드 작품에 동기화)
  // local/cloud: { 경로: 바이트 수 }. 결과 { risky, localText, cloudText, localCount, cloudCount }
  const TEXT_FILE = /\.(ndc|md|txt)$/i;
  function emptyRisk(local, cloud) {
    const real = o => Object.entries(o).filter(([p]) => safePath(p) && !p.startsWith('.nado-backup/') && !/ \(충돌 /.test(p));
    const L = real(local), C = real(cloud), text = a => a.filter(([p]) => TEXT_FILE.test(p)).reduce((n, [, b]) => n + (b || 0), 0);
    const info = { localText: text(L), cloudText: text(C), localCount: L.length, cloudCount: C.length };
    info.risky = (info.cloudText >= 1500 && info.localText * 2 < info.cloudText) || (info.cloudCount >= 4 && info.localCount * 2 < info.cloudCount);
    return info;
  }

  // mode: 'sync'(동기화: 올리고 받기) · 'up'(올리기: 클라우드를 이 폴더 모습 그대로, 지난 판에 남음) · 'down'(내려받기: 이 폴더를 클라우드 모습으로, 이 폴더에만 있는 파일은 그대로)
  // guard(info): 올리기 전에 빈 콘티 위험(emptyRisk)이 있으면 불림. false 면 'cancelled' 로 멈춤 (아무것도 바뀌지 않음)
  async function syncWork(client, workId, folder, { lazy = () => false, onProgress = () => { }, masterBackups = MASTER_BACKUPS_KEEP, allowMassDelete = false, mode = 'sync', guard = null } = {}) {
    const st = (await folder.loadState()) || { work: workId, rev: 0, files: {}, remote: {} };
    const keep = st.keep || {}; // 클라우드 휴지통으로 보냈지만 이 기기에는 남기기로 한 파일 (지우지 않고, 다시 올리지도 않음)
    if (st.work && st.work !== workId) throw new CloudError('other_work', '이 폴더는 다른 클라우드 작품과 이어져 있습니다.');
    st.remote = st.remote || {};
    // 내 기기의 지금 모습
    // 내용은 붙잡아 두지 않는다 (영상·그림이 많은 작품도 메모리에 파일 하나씩만). 올릴 때 다시 읽고 해시를 확인한다
    const local = {}, sizeOf = {}, partsOf = {}; // partsOf[경로] = [조각 해시…] (PART보다 큰 파일만)
    // 파일 이름은 NFC(한글이 합쳐진 꼴)로 맞춰 비교·올리기. 맥·아이폰은 NFD(자모가 나뉜 꼴)로 줄 수 있어, 실제 읽기·쓰기·지우기는 그 기기의 이름(raw)으로
    // 같은 이름이 두 꼴로 다 있으면 NFC 쪽만 쓴다 (클라우드에 같은 이름이 두 번 생기지 않게)
    const rawOf = {};
    for (const raw of await folder.list()) { const p = String(raw).normalize('NFC'); if (!(p in rawOf) || raw === p) rawOf[p] = raw; }
    const R = p => rawOf[p] || p;
    // 다른 작품 파일(12-10 원인: 한 폴더에 두 작품 파일이 섞여 있어 다른 작품의 화 파일이 이 작품으로 올라감): 올리지도 받지도 지우지도 않는다
    let skipped = [];
    if (folder.otherWork) { try { skipped = (await folder.otherWork(Object.keys(rawOf))) || []; } catch { skipped = []; } }
    const skipSet = new Set(skipped);
    for (const p of pickPaths(Object.keys(rawOf).filter(p => !skipSet.has(p)), masterBackups)) {
      const b = await folder.read(R(p));
      local[p] = await sha256(b); sizeOf[p] = b.length;
      if (b.length > PART) { partsOf[p] = []; for (const x of splitParts(b)) partsOf[p].push(await sha256(x)); }
    }
    // 안전장치 1 (2026-12-01 사고: 같은 작품을 새 빈 폴더로 받을 때 다른 폴더의 맞춘 기록을 써서, 파일 17개를 모두 '내가 지움'으로 올림)
    // 맞춘 기록의 파일이 이 폴더에 하나도 없으면 이 폴더의 기록이 아니다 → 기록을 버리고 처음 받기로
    const tracked = Object.keys(st.files).filter(p => !st.remote[p] && !MASTER_BACKUP.test(p));
    if (tracked.length && !tracked.some(p => p in local)) { st.rev = 0; st.files = {}; st.remote = {}; }
    // 올리기·내려받기는 지금 클라우드 모습을 기준으로 (지난 기록과 상관없이)
    let full = null;
    if (mode === 'up' || mode === 'down') {
      full = await client.manifest(workId);
      if (mode === 'up') { const was = st.remote; st.rev = full.rev; st.files = Object.fromEntries(Object.entries(full.files || {}).map(([p, f]) => [p, f.h])); st.remote = Object.fromEntries(Object.keys(st.files).filter(p => !(p in local) && was[p]).map(p => [p, true])); } // 아직 안 받은(나중에 받을) 파일은 지움으로 올리지 않는다 (12-06 점검: 태블릿 [올리기]가 그림을 지웠다)
    }
    // ① 내가 바꾼 것
    const changes = [];
    if (mode !== 'down') for (const [p, h] of Object.entries(local)) if (st.files[p] !== h && !(keep[p] === h)) {
      let m = 0; if (folder.mtime) { try { m = Math.floor(+(await folder.mtime(R(p))) || 0); } catch { } }
      const c = m > 0 ? { path: p, h, m } : { path: p, h };
      c.b = st.files[p] || ''; // 지난번에 맞춘 해시 ('' = 없던 파일): 서버가 지난 판 없이도 다른 기기가 바꿨는지 가린다
      if (partsOf[p]) c.p = partsOf[p].slice();
      changes.push(c);
    }
    if (mode !== 'down') for (const p of Object.keys(st.files)) if (!(p in local) && !st.remote[p] && !skipSet.has(p) && !(mode === 'up' && MASTER_BACKUP.test(p))) changes.push({ path: p, h: null, b: st.files[p] });
    // 안전장치 2: 한 번에 많이(5개 이상, 맞춘 파일의 절반 넘게) 지우려 하면 멈추고 묻게 (allowMassDelete: 사용자가 확인했을 때만)
    // 옮기기(같은 파일이 다른 폴더에 새로 생김: 메모/x.md → 메모/적용함/x.md)는 지움으로 세지 않는다 (메모 여러 개를 한 번에 [✓ 다 씀])
    const base = p => p.slice(p.lastIndexOf('/') + 1);
    // [✓ 다 씀]은 옮기면서 머리말에 done: 을 더하므로 내용이 아니라 파일 이름으로 알아본다
    const added = new Set(changes.filter(c => c.h && !(c.path in st.files)).map(c => base(c.path)));
    const dels = changes.filter(c => !c.h && !added.has(base(c.path))).length;
    if (dels >= 5 && dels * 2 > Object.keys(st.files).length && !allowMassDelete)
      throw new CloudError('mass_delete', `클라우드에서 파일 ${dels}개를 한 번에 지우려고 해서 멈췄어요. 이 폴더에서 정말 지운 것이 아니라면 그대로 두세요. 클라우드의 파일은 그대로예요.`);
    // 안전장치 3: 빈 콘티로 내용 있는 클라우드를 덮으려 하면 묻기
    if (guard && changes.some(c => c.h)) {
      const cm = full || await client.manifest(workId);
      const info = emptyRisk(sizeOf, Object.fromEntries(Object.entries(cm.files || {}).map(([p, f]) => [p, f.n || 0])));
      if (info.risky && !(await guard({ ...info, mode }))) throw new CloudError('cancelled', '사용자가 멈췄어요. 아무것도 바뀌지 않았어요.');
    }
    let files, rev, conflicts = [], pushed = 0;
    if (mode === 'down') ({ files, rev } = full);
    else if (changes.length) {
      // 올릴 덩어리: 보통 파일은 파일 통째, 큰 파일은 조각마다. 서버에 없는 것만, 파일마다 한 번 다시 읽어서
      const want = [...new Set(changes.filter(c => c.h).flatMap(c => partsOf[c.path] || [c.h]))];
      const miss = new Set();
      for (let i = 0; i < want.length; i += 5000) for (const h of (await client.missing(want.slice(i, i + 5000))).missing) miss.add(h);
      for (const c of changes) {
        if (!c.h || !(partsOf[c.path] || [c.h]).some(h => miss.has(h))) continue;
        const b = await folder.read(R(c.path));
        if (await sha256(b) !== c.h) throw new CloudError('changed', '올리는 사이에 파일이 바뀌었어요. 다시 동기화해 주세요. 클라우드는 그대로예요.');
        if (!partsOf[c.path]) { onProgress({ step: 'up', path: c.path }); await client.put(c.h, b); miss.delete(c.h); continue; }
        const xs = splitParts(b), ps = partsOf[c.path];
        for (let i = 0; i < ps.length; i++) if (miss.has(ps[i])) {
          onProgress({ step: 'up', path: c.path, part: i + 1, parts: ps.length });
          await client.put(ps[i], xs[i]); miss.delete(ps[i]);
        }
      }
      const r = await client.commit(workId, st.rev, changes);
      ({ files, rev } = r); conflicts = r.conflicts || []; pushed = changes.length;
    } else {
      const m = await client.manifest(workId, st.rev);
      if (m.same) return { rev: st.rev, pushed: 0, pulled: 0, removed: 0, conflicts: [], waiting: Object.keys(st.remote), skipped, pushedPaths: [], pulledPaths: [], removedPaths: [] };
      ({ files, rev } = m);
    }
    // ② 서버 모습대로 받기 (바꾸기 전에 backup)
    let pulled = 0;
    const remote = {}, pulledPaths = [];
    for (const [p, f] of Object.entries(files)) {
      if (!safePath(p) || local[p] === f.h || skipSet.has(p)) continue;
      if (!(p in local) && lazy(p)) { remote[p] = true; continue; }
      onProgress({ step: 'down', path: p });
      const b = await getFile(client, workId, f, n => onProgress({ step: 'down', path: p, part: n, parts: f.p.length }));
      if (await sha256(b) !== f.h) throw new CloudError('bad_hash', '받은 파일이 깨졌습니다. 다시 동기화해 주세요.');
      if (p in local && folder.backup && !MASTER_BACKUP.test(p)) await folder.backup(R(p)); // 백업 파일은 바뀌지 않으므로 다시 백업하지 않음
      await folder.write(R(p), b); pulled++; pulledPaths.push(p);
    }
    // 지난번에 맞춘 파일이 서버에서 사라졌으면 지운다 (백업 후). 마스터 백업은 클라우드에서 빠져도 기기에는 남긴다 (솎아 내기는 마스터 엔진 몫)
    // 지우지 못했거나(어댑터가 못 지움) 일부러 남긴 파일은 "맞춘 모습"에 넣어 둔다 → 다음 맞추기 때 새 파일로 다시 올라가 되살아나지 않게
    const kept = {}, gone = [];
    if (mode !== 'down') for (const p of Object.keys(local)) if (!(p in files) && p in st.files) {
      if (MASTER_BACKUP.test(p) || keep[p] === local[p]) { kept[p] = local[p]; continue; }
      try { if (folder.backup) await folder.backup(R(p)); await folder.remove(R(p)); gone.push(p); }
      catch { kept[p] = local[p]; }
    }
    if (gone.length) { const still = new Set((await folder.list()).map(x => String(x).normalize('NFC'))); for (const p of gone) if (still.has(p)) kept[p] = local[p]; }
    const removed = gone.filter(p => !(p in kept)).length;
    // keep: 남긴 파일이 그대로일 때만 계속 남긴다 (고치면 보통 파일처럼 다시 올라감)
    const keepNext = Object.fromEntries(Object.entries(keep).filter(([p, h]) => local[p] === h && !(p in files)));
    await folder.saveState({ work: workId, rev, files: { ...kept, ...Object.fromEntries(Object.entries(files).map(([p, f]) => [p, f.h])) }, remote, ...(Object.keys(keepNext).length ? { keep: keepNext } : {}) });
    return { rev, pushed, pulled, removed, conflicts, waiting: Object.keys(remote), skipped, keptLocal: Object.keys(kept).filter(p => !MASTER_BACKUP.test(p)),
      pushedPaths: changes.map(c => c.path), pulledPaths, removedPaths: gone.filter(p => !(p in kept)) };
  }

  // 매니페스트 항목 { h, n, p? } 의 내용 받기. 조각으로 나뉜 파일은 조각마다 받아 해시를 보고 잇는다
  async function getFile(client, workId, f, onPart = () => { }) {
    if (!Array.isArray(f.p)) return client.file(workId, f.h);
    const bufs = [];
    for (let i = 0; i < f.p.length; i++) {
      onPart(i + 1);
      const b = await client.file(workId, f.p[i]);
      if (await sha256(b) !== f.p[i]) throw new CloudError('bad_hash', '받은 파일이 깨졌습니다. 다시 동기화해 주세요.');
      bufs.push(b);
    }
    const all = new Uint8Array(bufs.reduce((n, b) => n + b.length, 0));
    let at = 0;
    for (let i = 0; i < bufs.length; i++) { all.set(bufs[i], at); at += bufs[i].length; bufs[i] = null; } // 이어 붙인 조각은 바로 놓아 준다
    return all;
  }

  // 나중에 받기로 한 파일 하나 받기 (컷을 열 때). 조각으로 나뉜 파일은 서버가 이어서 통째로 보내 준다
  async function fetchFile(client, workId, folder, path) {
    const st = await folder.loadState();
    const h = st && st.files[path];
    if (!h || !safePath(path)) throw new CloudError('not_found', '클라우드에 없는 파일입니다.');
    const b = await client.file(workId, h);
    if (await sha256(b) !== h) throw new CloudError('bad_hash', '받은 파일이 깨졌습니다.');
    await folder.write(path, b);
    delete st.remote[path];
    await folder.saveState(st);
    return b;
  }

  // 시험·태블릿 임시 저장용 메모리 폴더
  function createMemoryFolder(init = {}) {
    const files = new Map(Object.entries(init).map(([p, v]) => [p, typeof v === 'string' ? new TextEncoder().encode(v) : v]));
    let state = null; const backups = [];
    return {
      files, backups,
      list: async () => [...files.keys()],
      read: async p => files.get(p),
      write: async (p, b) => { files.set(p, b); },
      remove: async p => { files.delete(p); },
      backup: async p => { backups.push({ path: p, bytes: files.get(p) }); },
      loadState: async () => state && JSON.parse(JSON.stringify(state)),
      saveState: async s => { state = s; },
      text: p => files.has(p) ? new TextDecoder().decode(files.get(p)) : undefined,
    };
  }

  return { createClient, syncWork, emptyRisk, fetchFile, getFile, PART, createMemoryFolder, safePath, pickPaths, sha256, CloudError, MASTER_BACKUPS_KEEP };
});
