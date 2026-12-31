// 나도 클라우드 클라이언트 모듈 (편집기·데스크톱·태블릿 공용, DESIGN.md 11장)
// 브라우저: <script src="cloud/client.js"> → window.NadoCloud / Node: require('./cloud/client')
// 파일 읽고 쓰기는 기기마다 다르므로 "폴더 어댑터"를 넘긴다:
//   { list() → ['작품설정.md', 'assets/a.webp', …], read(path) → Uint8Array, write(path, bytes), remove(path),
//     gone?(path) → 정말 없는 파일이면 true, 있으면 false, 확인하지 못하면 오류 (지움으로 올리기 전에 한 번 더 봄),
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
      thumb: (id, hash, s = 256) => call('GET', w(id) + '/thumbs/' + hash + '?s=' + (s === 512 ? 512 : 256)), // 12-30 서버 3811673c 클라우드 줄인 그림(WebP). 200이 아니면 부른 쪽이 원본 길로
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
  async function syncWork(client, workId, folder, { lazy = () => false, onProgress = () => { }, masterBackups = MASTER_BACKUPS_KEEP, allowMassDelete = false, mode = 'sync', guard = null, precheck = null, beforeChange = null, only = null } = {}) {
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
    // 12-17(고장 난 외장하드): 가려내다 못 읽으면 넘기지 않고 멈춘다 (넘기면 다른 작품 파일이 이 작품으로 올라갈 수 있음)
    const skipped = folder.otherWork ? (await folder.otherWork(Object.values(rawOf))) || [] : []; // 그 기기의 실제 이름으로 물음 (맥에서 온 NFD 이름을 '없음'으로 보지 않게)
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
    const was = { ...st.files }; // 지난번에 맞춘 모습 (올리기가 클라우드 모습으로 바꾸기 전, 동기화 전 점검이 '클라우드가 더 최근'을 가릴 때 씀)
    if (mode === 'up' || mode === 'down') {
      full = await client.manifest(workId);
      if (mode === 'up') { const was = st.remote; st.rev = full.rev; st.files = Object.fromEntries(Object.entries(full.files || {}).map(([p, f]) => [p, f.h])); st.remote = Object.fromEntries(Object.keys(st.files).filter(p => !(p in local) && was[p]).map(p => [p, true])); } // 아직 안 받은(나중에 받을) 파일은 지움으로 올리지 않는다 (12-06 점검: 태블릿 [올리기]가 그림을 지웠다)
    }
    const before = Object.keys(local); // 끝난 뒤 '뜻밖에 사라진 파일'을 셀 때 견줄 처음 모습
    // 끝난 뒤 코드로 맞춰 봄 (12-17): 폴더를 다시 훑어 사라진 파일(지우기로 한 것 빼고)·클라우드에 있는데 여기 없는 파일·내용이 다른 파일. 못 읽으면 failed
    const verify = async (files, { gone = [], remote = {}, out = new Set(), pulledPaths = [], keep = {} }) => {
      try {
        const after = new Set((await folder.list()).map(x => String(x).normalize('NFC'))), mine = p => safePath(p) && !MASTER_BACKUP.test(p) && !out.has(p) && !skipSet.has(p), cl = Object.keys(files).filter(mine);
        return { n: cl.length, lost: before.filter(p => !MASTER_BACKUP.test(p) && !after.has(p) && !gone.includes(p)), miss: cl.filter(p => !after.has(p) && !remote[p]),
          diff: cl.filter(p => p in local && !pulledPaths.includes(p) && local[p] !== files[p] && keep[p] !== local[p]) };
      } catch { return { failed: true }; }
    };
    // ① 내가 바꾼 것
    const changes = [];
    if (mode !== 'down') for (const [p, h] of Object.entries(local)) if (st.files[p] !== h && !(keep[p] === h)) {
      let m = 0; if (folder.mtime) { try { m = Math.floor(+(await folder.mtime(R(p))) || 0); } catch { } }
      const c = m > 0 ? { path: p, h, m } : { path: p, h };
      c.b = st.files[p] || ''; // 지난번에 맞춘 해시 ('' = 없던 파일): 서버가 지난 판 없이도 다른 기기가 바꿨는지 가린다
      if (partsOf[p]) c.p = partsOf[p].slice();
      changes.push(c);
    }
    // 안전장치 4 (12-17 고장 난 외장하드): 폴더 목록에 안 보인다고 지움으로 올리지 않는다. 그 파일이 정말 없는지 하나씩 확인하고(확인하다 못 읽으면 오류로 멈춤),
    // 목록에만 빠졌고 실제로는 있으면 올리지도 받지도 지우지도 않는다
    const unseen = new Set();
    if (mode !== 'down') for (const p of Object.keys(st.files)) if (!(p in local) && !st.remote[p] && !skipSet.has(p) && !(mode === 'up' && MASTER_BACKUP.test(p))) {
      if (folder.gone && !(p in rawOf) && !MASTER_BACKUP.test(p) && !(await folder.gone(p))) { unseen.add(p); continue; }
      changes.push({ path: p, h: null, b: st.files[p] });
    }
    // 지운 기록 (12-17 대표님 "마음에 안드는 부분을 삭제했는데 동기화 후에 살아난다"): 이 기기의 맞춘 기록에 없는 파일(새 폴더·기록이 새로 시작됨·복사한 폴더)이
    // 클라우드에서 지워진 적이 있으면(지난 판 기록·클라우드 휴지통) '새 파일'로 올리지 않는다.
    // 내용이 지울 때와 같으면 다른 기기에서 지운 것 → 이 기기에서도 지움(날짜 폴더에 먼저). 다르면(여기서 고침) 충돌로 보여 주고 기본은 남김(올림)
    let man0 = null, tombs = {};
    if (mode === 'sync') {
      const fresh = changes.filter(c => c.h && !(c.path in st.files)).map(c => c.path);
      if (fresh.length) ({ man: man0, tombs } = await findTombs(client, workId, fresh, local, st.rev || 0));
    }
    const dropLocal = new Set(); // 이 기기에서 지울 파일 (지운 기록·충돌에서 '지움'을 고름)
    for (let i = changes.length - 1; i >= 0; i--) { const tb = tombs[changes[i].path]; if (tb && tb.same) { dropLocal.add(changes[i].path); changes.splice(i, 1); } }
    // 새로 만든 그림 이름이 두 기기에서 겹침 (12-17: 회사와 집에서 따로 만든 assets/캐릭터_김선화_19.webp): 맞춘 적 없는 같은 이름인데 내용이 다르면 서로 다른 그림이다.
    // 버릴 판을 고르게 하지 않고 이 기기 것에 새 이름(_2)을 주어 둘 다 살린다. 그 그림을 가리키는 이 기기의 글도 새 이름으로 (아래 ★새 이름)
    const two = [];
    if (mode === 'sync' && man0 && st.rev) for (const c of changes) {
      const S = (man0.files || {})[c.path];
      if (!c.h || c.b || !S || S.h === c.h || !/^assets\//.test(c.path) || /\((충돌|conflict) /.test(c.path)) continue;
      const [, stem, ext] = /^(.*?)(\.[^.]+)$/.exec(c.path), twin = changes.find(x => x !== c && x.h === c.h && !x.b && x.path.startsWith(stem + '_') && /^\d+$/.test(x.path.slice(stem.length + 1, -ext.length)));
      let to = twin ? twin.path : '', k = 2; // twin: 지난번에 새 이름까지 만들고 끊겼으면 그것을 씀 (같은 그림이 자꾸 늘지 않게)
      while (!to) { const q = `${stem}_${k++}${ext}`; if (!(q in local) && !man0.files[q] && !two.some(x => x.to === q)) to = q; }
      if (safePath(to)) two.push({ path: c.path, to, made: !!twin, f: S });
    }
    // 동기화 전 점검 (12-17 대표님 "동기화 전에 문제점 미리 체크하는 방법 없을까?"): 무엇이든 바꾸기 전에 할 일(올릴 것·받을 것·지울 것·충돌)을
    // precheck 에 넘겨 확인받는다. 여기 계산이 곧 실제로 하는 일이다. false 면 아무것도 바꾸지 않고 멈춘다.
    // 답 { restore: [경로] }: PC에 없는 화를 클라우드에서 지우지 않고 내려받는다 (외장하드 사고처럼 PC에서만 사라진 화)
    let pre = null, restored = false;
    const out = new Set(); // 이번에 손대지 않을 파일 (올리지도 받지도 지우지도 않고, 맞춘 기록도 지난 그대로)
    if (precheck) {
      pre = man0 || await client.manifest(workId);
      // 프리비즈 판(previz/): 예전 판(PC 0.1.79까지)은 이 폴더를 못 보고 '지웠다'고 클라우드에 올린다. 그래서 클라우드에서 사라진 프리비즈는 바로 지우지 않고 묻는다(기본은 남김)
      if (mode === 'sync') for (const p of Object.keys(local)) if (/^previz\//.test(p) && st.files[p] === local[p] && !((pre.files || {})[p]) && keep[p] !== local[p] && !unseen.has(p))
        changes.push({ path: p, h: local[p], b: st.files[p], ...(partsOf[p] ? { p: partsOf[p].slice() } : {}) });
      let plan = syncPlan(mode, local, st, was, changes, pre.files || {}, skipSet, unseen, lazy, keep, tombs, dropLocal);
      // 일부만 동기화 (12-17 대표님 "한작품의 일부만 동기화 하기 기능"): 할 일을 화 단위 묶음(화 파일·그 화의 판·그 화가 쓰는 그림)으로 나눈다.
      // only = [화 파일]: 그 화 묶음만 보여 주고 나머지는 이번에 손대지 않는다 ([이 화만 동기화])
      const textOf = async p => { try { const b = p in local ? await folder.read(R(p)) : pre.files[p] ? await getFile(client, workId, pre.files[p]) : null; return b ? new TextDecoder().decode(b) : ''; } catch { return ''; } };
      for (const c of plan.conflicts) { const w2 = two.find(x => x.path === c.path); if (w2) { c.kind = 'twoNew'; c.to = w2.to; } }
      plan.trash = Array.isArray(pre.trash) ? pre.trash.length : null; plan.groups = await planGroups(plan, Object.keys(local), textOf);
      if (only) { const want = new Set([].concat(only).map(x => GROUP_KEYS.includes(x) ? x : epKey(x))); const r = restrictPlan(plan, g => want.has(g.key)); plan = r.plan; for (const p of r.out) out.add(p); }
      const ans = await precheck(plan);
      if (!ans) throw new CloudError('cancelled', '사용자가 멈췄어요. 아무것도 바뀌지 않았어요.');
      for (const p of (ans && ans.skip) || []) out.add(p); // 점검 창에서 고르지 않은 묶음의 파일: 이번에는 그대로 두고 다음 점검에 다시 나온다
      // 지움·고침 충돌에서 '지움'을 고름: 이 PC에서 고친 것(클라우드는 지움) → 올리지 않고 이 PC에서도 지움 / 이 PC에서 지운 것(클라우드는 고침) → 클라우드에서도 지움
      for (const p of (ans && ans.del) || []) {
        const cf = plan.conflicts.find(x => x.path === p && x.kind === 'delEdit'); if (!cf) continue;
        const i = changes.findIndex(c => c.path === p);
        if (cf.side === 'cloud') { if (i >= 0) changes.splice(i, 1); dropLocal.add(p); }
        else if (i >= 0 && pre.files[p]) changes[i].b = pre.files[p].h; // 서버가 지금 판을 알고 지우게
      }
      const back = new Set((ans && ans.restore) || []);
      for (let i = changes.length - 1; i >= 0; i--) if (!changes[i].h && back.has(changes[i].path) && plan.missing.includes(changes[i].path)) { changes.splice(i, 1); restored = true; }
      allowMassDelete = true; // 지울 것을 목록으로 보고 진행을 골랐다
      for (let i = changes.length - 1; i >= 0; i--) if (out.has(changes[i].path)) changes.splice(i, 1);
    }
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
      const cm = full || pre || await client.manifest(workId);
      const info = emptyRisk(sizeOf, Object.fromEntries(Object.entries(cm.files || {}).map(([p, f]) => [p, f.n || 0])));
      if (info.risky && !(await guard({ ...info, mode }))) throw new CloudError('cancelled', '사용자가 멈췄어요. 아무것도 바뀌지 않았어요.');
    }
    // 동기화 직전 복사본 (12-17): 클라우드·폴더 어느 쪽이든 바꾸기 바로 전에 한 번. 못 만들면(디스크 자리 부족 등) 오류로 멈춘다 (아무것도 안 바뀜)
    if (beforeChange) await beforeChange();
    // ★새 이름: 이 기기 그림을 새 이름으로 쓰고, 이 기기에서 고친 글(작품설정·화) 속 그 그림 이름도 바꾼다. 원래 이름에는 아래 ②에서 다른 기기 그림이 들어온다
    const renamed = [];
    for (const w2 of two) {
      if (out.has(w2.path)) continue;
      const i = changes.findIndex(c => c.path === w2.path); if (i < 0) continue;
      if (!w2.made) { const b = await folder.read(R(w2.path)); if (await sha256(b) !== local[w2.path]) throw new CloudError('changed', '동기화하는 사이에 파일이 바뀌었어요. 다시 동기화해 주세요. 클라우드는 그대로예요.'); await folder.write(R(w2.to), b); local[w2.to] = local[w2.path]; if (partsOf[w2.path]) partsOf[w2.to] = partsOf[w2.path]; changes.push({ ...changes[i], path: w2.to }); }
      changes.splice(i, 1); renamed.push({ path: w2.path, to: w2.to });
    }
    if (renamed.length) for (const p of Object.keys(local)) {
      if (!/\.(ndc|md|json)$/i.test(p) || MASTER_BACKUP.test(p) || local[p] === st.files[p]) continue; // 맞춘 뒤 고치지 않은 글은 새 그림을 가리킬 수 없다
      const old = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await folder.read(R(p))); let tx = old;
      for (const x of renamed) for (const f of new Set([x.path, x.path.normalize('NFD')])) tx = tx.split(f).join(x.to);
      if (tx === old) continue;
      const b = new TextEncoder().encode(tx); if (folder.backup) await folder.backup(R(p)); await folder.write(R(p), b);
      local[p] = await sha256(b); delete partsOf[p]; if (b.length > PART) { partsOf[p] = []; for (const x of splitParts(b)) partsOf[p].push(await sha256(x)); }
      const c = changes.find(x => x.path === p); if (c) { c.h = local[p]; delete c.p; if (partsOf[p]) c.p = partsOf[p].slice(); }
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
      const m = pre || await client.manifest(workId, restored || st.partial ? undefined : st.rev); // 되살릴 화가 있거나 지난번에 일부만 맞췄으면 '같음'으로 끝내지 않고 받는다
      if (m.same) return { check: await verify(st.files, { remote: st.remote, keep }), up: 0, delCloud: 0, rev: st.rev, pushed: 0, pulled: 0, removed: 0, conflicts: [], waiting: Object.keys(st.remote), skipped, pushedPaths: [], pulledPaths: [], removedPaths: [] };
      ({ files, rev } = m);
    }
    // ② 서버 모습대로 받기 (바꾸기 전에 backup)
    let pulled = 0;
    const remote = {}, pulledPaths = [];
    for (const [p, f] of Object.entries(files)) {
      if (!safePath(p) || local[p] === f.h || skipSet.has(p) || unseen.has(p)) continue;
      if (out.has(p)) { if (st.remote[p]) remote[p] = true; continue; }
      if (!(p in local) && lazy(p)) { remote[p] = true; continue; }
      onProgress({ step: 'down', path: p });
      const b = await getFile(client, workId, f, n => onProgress({ step: 'down', path: p, part: n, parts: f.p.length }));
      if (await sha256(b) !== f.h) throw new CloudError('bad_hash', '받은 파일이 깨졌습니다. 다시 동기화해 주세요.');
      if (p in local && folder.backup && !MASTER_BACKUP.test(p)) { await folder.backup(R(p)); onProgress({ step: 'over', path: p }); } // 백업 파일은 바뀌지 않으므로 다시 백업하지 않음
      await folder.write(R(p), b); pulled++; pulledPaths.push(p);
    }
    // 지난번에 맞춘 파일이 서버에서 사라졌으면 지운다 (백업 후). 마스터 백업은 클라우드에서 빠져도 기기에는 남긴다 (솎아 내기는 마스터 엔진 몫)
    // 지우지 못했거나(어댑터가 못 지움) 일부러 남긴 파일은 "맞춘 모습"에 넣어 둔다 → 다음 맞추기 때 새 파일로 다시 올라가 되살아나지 않게
    const kept = {}, gone = [];
    // 이 PC를 클라우드와 똑같이(down): 클라우드에 없는 이 폴더의 파일도 지운다(날짜 폴더에 먼저). 예전엔 남겨 두어 다음 동기화가 '새 파일'로 다시 올렸다(지운 것이 살아남)
    // 점검 창(precheck)을 거친 때만: 물어보지 않고 이 PC에만 있는 파일을 지우는 일은 없다
    const extra = mode === 'down' && precheck ? Object.keys(local).filter(p => !(p in files) && !MASTER_BACKUP.test(p) && !skipSet.has(p) && !out.has(p) && keep[p] !== local[p]) : [];
    for (const p of [...dropLocal, ...extra]) {
      if (out.has(p) || p in files) continue;
      try { if (folder.backup) await folder.backup(R(p)); await folder.remove(R(p)); gone.push(p); onProgress({ step: 'remove', path: p }); }
      catch { if (dropLocal.has(p)) kept[p] = local[p]; }
    }
    if (mode !== 'down') for (const p of Object.keys(local)) if (!(p in files) && p in st.files && !out.has(p) && !gone.includes(p)) {
      if (MASTER_BACKUP.test(p) || keep[p] === local[p]) { kept[p] = local[p]; continue; }
      try { if (folder.backup) await folder.backup(R(p)); await folder.remove(R(p)); gone.push(p); onProgress({ step: 'remove', path: p }); }
      catch { kept[p] = local[p]; }
    }
    if (gone.length) { let still; try { still = new Set((await folder.list()).map(x => String(x).normalize('NFC'))); } catch { still = new Set(gone); } for (const p of gone) if (still.has(p)) kept[p] = local[p]; } // 이미 올린 뒤라 여기서 못 읽으면 멈추지 않고 '남아 있음'으로 적는다
    const removed = gone.filter(p => !(p in kept)).length;
    // keep: 남긴 파일이 그대로일 때만 계속 남긴다 (고치면 보통 파일처럼 다시 올라감)
    const keepNext = Object.fromEntries(Object.entries(keep).filter(([p, h]) => local[p] === h && !(p in files)));
    const stFiles = { ...kept, ...Object.fromEntries(Object.entries(files).map(([p, f]) => [p, unseen.has(p) ? st.files[p] : f.h])) /* 안 보인 파일은 받지 않았으니 지난 기록 그대로 */ };
    for (const p of out) { if (st.files[p] !== undefined) stFiles[p] = st.files[p]; else delete stFiles[p]; } // 이번에 손대지 않은 파일: 지난 기록 그대로 (다음 동기화에 다시 할 일로 나온다)
    const partial = !!out.size; // 일부만 맞춤: 다음에는 '판 번호 같음'으로 건너뛰지 않는다 (전체를 맞추면 지움)
    await folder.saveState({ work: workId, rev, files: stFiles, remote, ...(Object.keys(keepNext).length ? { keep: keepNext } : {}), ...(partial ? { partial: true } : {}) });
    const check = await verify(Object.fromEntries(Object.entries(files).map(([p, f]) => [p, f.h])), { gone, remote, out: new Set([...out, ...unseen]), pulledPaths, keep });
    return { check, up: changes.filter(c => c.h).length, delCloud: mode === 'down' ? 0 : changes.filter(c => !c.h).length, skippedPick: out.size, rev, pushed, pulled, removed, conflicts, renamed, waiting: Object.keys(remote), skipped, keptLocal: Object.keys(kept).filter(p => !MASTER_BACKUP.test(p)),
      pushedPaths: changes.map(c => c.path), pulledPaths, removedPaths: gone.filter(p => !(p in kept)) };
  }

  // 지운 기록 찾기: 클라우드 지금 모습에 없고, 지난 판 기록(changed)이나 휴지통에 있는 경로 = 클라우드에서 지운 것.
  // 지울 때의 내용(해시)은 그 경로가 마지막으로 바뀐 판의 바로 앞 판에서 본다 (받는 판 기록은 많아야 6개). 못 알면 h 없음(→ 충돌로, 기본은 남김)
  async function findTombs(client, workId, paths, local, known = 0) {
    const man = await client.manifest(workId), tombs = {};
    const cand = paths.filter(p => !(man.files || {})[p]);
    if (!cand.length) return { man, tombs };
    const inTrash = new Set((man.trash || []).map(x => x.path));
    let items = [];
    if (typeof client.history === 'function') { try { items = ((await client.history(workId)) || {}).items || []; } catch { items = []; } }
    const lastRev = {}; for (const it of items) for (const p of it.changed || []) if (cand.includes(p) && !(p in lastRev)) lastRev[p] = it.rev; // items: 새 판부터
    const revCache = {}; let fetched = 0;
    for (const p of cand) {
      if (!(p in lastRev) && !inTrash.has(p)) continue; // 클라우드에 있었던 적이 없음 → 정말 새 파일
      let h = null;
      const r = lastRev[p];
      if (r && known >= r) continue; // 이 기기는 그 지움까지 이미 맞췄는데 파일이 다시 있음 = 작가가 되살린 것([동기화 되돌리기]·백업 폴더에서 꺼냄) → 다시 지우지 않고 올린다
      if (r > 1 && typeof client.revFiles === 'function') {
        if (!(r - 1 in revCache) && fetched < 6) { fetched++; try { revCache[r - 1] = ((await client.revFiles(workId, r - 1)) || {}).files || {}; } catch { revCache[r - 1] = null; } }
        const f = revCache[r - 1] && revCache[r - 1][p]; if (f) h = f.h;
      }
      tombs[p] = { h, same: !!h && h === local[p] };
    }
    return { man, tombs };
  }

  // 일부만 동기화: 화 단위 묶음. key = 화 파일(웹툰 판 이름, 소설·영상 꼬리 판도 같은 묶음) · 'master'(마스터·목차와 그 백업) · 'setting'(작품설정) · 'other'
  // 그림·영상·소리(assets/…)는 그것을 쓰는 화(또는 작품설정의 시트)의 묶음에 함께 든다. 여러 화가 같이 쓰면 그 화들 모두에 들고, 아무도 안 쓰면 'other'
  const GROUP_KEYS = ['master', 'setting', 'sheet', 'space', 'delCloud', 'delPc', 'other'];
  const EP_TAIL = /_(소설|novel|영상|video)\.ndc$/i, MASTER_NAME = /^(_(마스터|master)\.ndc|구성\.md|outline\.md)$/i, SETTING_NAME = /^(작품설정|setting)\.md$/i;
  function epKey(p) {
    p = String(p).normalize('NFC');
    if (/^previz\//.test(p)) return 'space'; // 장소마다 하나인 프리비즈 판은 공간·배경 묶음에
    if (MASTER_NAME.test(p) || MASTER_BACKUP.test(p)) return 'master';
    if (SETTING_NAME.test(p)) return 'setting';
    if (!p.includes('/') && /\.ndc$/i.test(p)) return p.replace(EP_TAIL, '.ndc');
    return 'other';
  }
  const assetRefs = tx => { const out = new Set(); for (const re of [/<(assets\/[^>\r\n]+)>/g, /\((assets\/[^)\s<>]+)\)/g, /(?:^|[\s:])(assets\/[^)\]>\s"'|<]+)/g]) for (const m of String(tx).matchAll(re)) out.add(m[1].normalize('NFC')); return out; };
  const planPaths = plan => [...plan.up, ...plan.down, ...plan.cloudDel, ...plan.pcDel, ...plan.conflicts].map(x => x.path);
  async function planGroups(plan, localPaths, textOf) {
    const paths = [...new Set(planPaths(plan))], groups = new Map();
    const add = (key, p) => { if (!groups.has(key)) groups.set(key, { key, kind: GROUP_KEYS.includes(key) ? key : 'ep', paths: [] }); const g = groups.get(key); if (!g.paths.includes(p)) g.paths.push(p); };
    const assets = paths.filter(p => epKey(p) === 'other' && p.startsWith('assets/'));
    const owners = {};
    if (assets.length) {
      const want = new Set(assets);
      const texts = [...new Set([...localPaths, ...paths])].filter(p => { const k = epKey(p); return k !== 'other' && k !== 'master'; });
      for (const p of texts) {
        const tx = await textOf(p); if (!tx) continue;
        const k = epKey(p);
        if (k === 'setting') { // 작품설정: 캐릭터(인물) 칸의 그림 = 캐릭터 시트, '공간·배경·장소:' 줄의 그림 = 공간·배경, 그 밖 = 작품설정
          let sec = '';
          for (const line of tx.split(/\r?\n/)) {
            const hd = /^##\s+(.+)$/.exec(line); if (hd) { sec = hd[1]; continue; }
            for (const a of assetRefs(line)) if (want.has(a)) (owners[a] = owners[a] || new Set()).add(/캐릭터|인물|character/i.test(sec) ? 'sheet' : /^\s*[-*]\s*(공간|배경|장소|space|place|background|location)/i.test(line) ? 'space' : 'setting');
          }
        } else for (const a of assetRefs(tx)) if (want.has(a)) (owners[a] = owners[a] || new Set()).add(k);
      }
    }
    // 화 이름 바꾸기(옛 이름 지움 + 같은 내용 새 이름): 두 파일을 새 이름 묶음 하나로 (따로 고르면 옛 화가 '없어진 화'로 되살아난다)
    const newByHash = {}; for (const x of plan.up) if (x.h && !x.b && epKey(x.path) !== 'other' && !x.path.includes('/')) newByHash[x.h] = epKey(x.path);
    const renamedTo = {}; for (const x of plan.cloudDel) if (x.b && newByHash[x.b]) renamedTo[x.path] = newByHash[x.b];
    // 지움은 따로 두 줄: 이 PC에서 지운 것 → 클라우드·다른 기기에서도 지움 / 다른 기기에서 지운 것 → 이 PC에서도 지움 (이름 바꾸기·PC에 없는 화는 그 화 줄)
    const missing = new Set(plan.missing || []), delOf = {};
    for (const x of plan.cloudDel) if (!renamedTo[x.path] && !missing.has(x.path)) delOf[x.path] = 'delCloud';
    for (const x of plan.pcDel) delOf[x.path] = 'delPc';
    for (const p of paths) { const k = delOf[p] || renamedTo[p] || epKey(p); if (k !== 'other' || !owners[p]) add(k, p); else for (const o of owners[p]) add(o, p); }
    const RANK = { delCloud: 0, delPc: 1, sheet: 2, space: 3, setting: 4, master: 5, ep: 6, other: 7 }, rank = g => RANK[g.kind];
    return [...groups.values()].sort((a, b) => rank(a) - rank(b) || a.key.localeCompare(b.key, 'ko', { numeric: true }));
  }
  // 고른 묶음(keepG)만 남긴 계획과, 이번에 손대지 않을 파일(out). 여러 묶음에 든 그림은 고른 묶음이 하나라도 있으면 남긴다
  function restrictPlan(plan, keepG) {
    const groups = (plan.groups || []).filter(keepG), inn = new Set(groups.flatMap(g => g.paths)), f = a => a.filter(x => inn.has(x.path));
    const out = planPaths(plan).filter(p => !inn.has(p));
    return { plan: { ...plan, up: f(plan.up), down: f(plan.down), cloudDel: f(plan.cloudDel), pcDel: f(plan.pcDel), conflicts: f(plan.conflicts), cloudNewer: f(plan.cloudNewer), missing: plan.missing.filter(p => inn.has(p)), groups }, out };
  }

  // 동기화 전 점검에 보여 줄 계획: syncWork 가 이어서 하는 일과 같은 계산 (바꾸지 않고 세기만)
  // up 올릴 것 · down 내려받을 것(over: PC 파일을 덮음) · cloudDel 클라우드에서 지울 것 · pcDel PC에서 지울 것 · conflicts 양쪽 다 고침(둘 다 남김)
  // cloudNewer 클라우드 판이 더 최근인데 PC 판으로 덮음 · missing 클라우드에 있는데 PC에서만 없어진 화(.ndc) · total 파일 수. 항목의 f = 클라우드 판(백업용)
  function syncPlan(mode, local, st, was, changes, server, skip, unseen, lazy, keep, tombs = {}, dropLocal = new Set()) {
    const up = [], down = [], cloudDel = [], pcDel = [], conflicts = [], cloudNewer = [], missing = [];
    const time = f => (f && (f.m || f.t)) || 0, mine = new Set(changes.map(c => c.path));
    const addedHashes = new Set(changes.filter(c => c.h && !(c.path in st.files)).map(c => c.h)); // 이름만 바꾼 화(같은 내용이 새 이름으로)는 '없어진 화'가 아니다
    for (const c of changes) {
      if (MASTER_BACKUP.test(c.path)) continue;
      const S = server[c.path];
      if (c.h) {
        if (S && S.h === c.h) continue;
        if (S && mode !== 'up' && S.h !== (c.b || undefined)) { conflicts.push({ path: c.path, f: S, pcNewer: (c.m || 0) >= time(S) }); continue; }
        // 지움·고침 충돌: 클라우드(다른 기기)에서 지웠는데 이 PC에서는 그 사이 고침(맞춘 적 있는 파일) 또는 지운 기록이 있는데 내용이 다름 → 기본은 남김(올림)
        if (!S && mode === 'sync' && (c.b || tombs[c.path])) { conflicts.push({ path: c.path, kind: 'delEdit', side: 'cloud', f: null }); continue; }
        up.push({ path: c.path, over: !!S, f: S || null, h: c.h, b: c.b || '' });
        if (S && ((c.m > 0 && time(S) > c.m) || (mode === 'up' && was[c.path] !== S.h))) cloudNewer.push({ path: c.path, f: S });
      } else if (S) {
        if (S.h !== c.b) { if (mode === 'sync') conflicts.push({ path: c.path, kind: 'delEdit', side: 'pc', f: S }); else down.push({ path: c.path, over: false, f: S }); continue; } // PC에서 지웠지만 클라우드에서 고침 → 충돌, 기본은 클라우드 것을 받아 남김
        cloudDel.push({ path: c.path, f: S, b: c.b });
        if (/\.ndc$/i.test(c.path) && !c.path.includes('/') && !addedHashes.has(c.b)) missing.push(c.path);
      }
    }
    if (mode !== 'up') for (const [p, S] of Object.entries(server)) {
      if (mine.has(p) || !safePath(p) || MASTER_BACKUP.test(p) || local[p] === S.h || skip.has(p) || unseen.has(p)) continue;
      if (!(p in local) && lazy(p)) continue;
      down.push({ path: p, over: p in local, f: S });
    }
    if (mode === 'sync') for (const p of Object.keys(local)) if (!(p in server) && p in st.files && !mine.has(p) && !MASTER_BACKUP.test(p) && keep[p] !== local[p]) pcDel.push({ path: p });
    for (const p of dropLocal) if (!(p in server)) pcDel.push({ path: p, tomb: true }); // 다른 기기에서 지운 것(지운 기록과 내용이 같음)
    if (mode === 'down') for (const p of Object.keys(local)) if (!(p in server) && !MASTER_BACKUP.test(p) && !skip.has(p) && keep[p] !== local[p]) pcDel.push({ path: p }); // 이 PC를 클라우드와 똑같이: 클라우드에 없는 파일은 지움
    const total = new Set([...Object.keys(local), ...Object.keys(server)].filter(p => !MASTER_BACKUP.test(p) && !skip.has(p))).size;
    return { mode, up, down, cloudDel, pcDel, conflicts, cloudNewer, missing, total };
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

  /* ===== 동기화 안전장치: 직전 복사본·되돌리기 (12-17 대표님 "작가들의 창작물이라는게 거의 저장강박에 가까워서 무서워") =====
     동기화 직전에 작품 폴더 전체(글·그림·영상·소리. 숨김 폴더 .nado-backup·.nado 빼고)를 한 벌 떠 둔다(.nado-backup/동기화-복사본/).
     같은 내용 파일은 한 번만 보관하고(내용 키), 지난 복사본과 크기·고친 때가 같은 파일은 다시 읽지도 복사하지도 않는다.
     디스크 자리가 모자라면 복사하기 전에 snap_space 로 멈춘다. 최근 30일치 보관(가장 최근 것은 늘 남김).
     되돌리기: 고른 복사본의 모습으로 폴더 전체를 되살린다. 그 전에 지금 모습을 먼저 한 벌 떠 둔다(되돌리기를 되돌릴 수 있게).
     fsx (기기마다 다름): walk() → [{ path, size, mtime, key? }] (key: 읽지 않고 정한 내용 키, 태블릿) · hash(path) · ingest?(path) → 키 (복사하며 해시, 데스크톱) ·
       objHas(h) · objPut(h, path) → 실제 해시(다르면 바뀐 것) · objRestore(h, path) · objList() → [{ h, mtime }] · objDel(h) · remove(path) ·
       metaList() · metaGet(name) · metaPut(name, obj) · metaDel(name) · keepList() → ['동기화-…'] · keepDel(name) · free() → 남은 바이트 | null(모름) */
  const SNAP_DAYS = 30, SNAP_MARGIN = 64 * 1024 * 1024, DAY = 86400000;
  const p2 = n => String(n).padStart(2, '0');
  const snapName = d => `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}-${String(d.getMilliseconds()).padStart(3, '0')}`;
  const keepName = d => `동기화-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}`;
  const nameTime = n => { const m = /^(?:동기화-)?(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)?/.exec(n); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)).getTime() : 0; };
  const SNAP_NAME = /^\d{8}-\d{6}-\d{3}(-\d+)?$/, KEEP_NAME = /^동기화-\d{8}-\d{4}(-\d+)?$/;
  async function snapMetas(fsx) {
    const out = [];
    for (const n of (await fsx.metaList()).filter(x => SNAP_NAME.test(x)).sort().reverse()) { let m = null; try { m = await fsx.metaGet(n); } catch { } if (m && m.files && typeof m.files === 'object') out.push({ name: n, meta: m }); }
    return out;
  }
  async function snapTake(fsx, { reason = 'sync', now = new Date(), protect = [], onProgress = () => { } } = {}) {
    const files = await fsx.walk();
    const metas = await snapMetas(fsx), prev = metas[0] || null, pf = (prev && prev.meta.files) || {};
    const out = {}, todo = [];
    for (const f of files) {
      const o = pf[f.path], k = f.key || (o && o.size === f.size && o.mtime === f.mtime ? o.h : '');
      if (k && await fsx.objHas(k)) out[f.path] = { h: k, size: f.size, mtime: f.mtime };
      else todo.push({ ...f, k });
    }
    // 지난 복사본과 똑같으면 새로 만들지 않는다 (동기화를 여러 번 눌러도 복사본이 늘지 않게)
    if (prev && !todo.length && Object.keys(out).length === Object.keys(pf).length && Object.entries(out).every(([q, o]) => pf[q] && pf[q].h === o.h))
      return { name: prev.name, same: true, count: files.length, added: 0, bytes: 0 };
    const need = todo.reduce((n, f) => n + (f.size || 0), 0);
    const free = await fsx.free();
    if (free != null && free < need + SNAP_MARGIN) throw Object.assign(new CloudError('snap_space', `디스크 자리가 모자라 동기화 직전 복사본을 만들지 못했어요. need=${need};free=${free}`), { need, free });
    let i = 0;
    for (const f of todo) {
      onProgress({ step: 'snap', path: f.path, i: ++i, n: todo.length });
      let h = f.k;
      if (!h && fsx.ingest) h = await fsx.ingest(f.path);
      else {
        if (!h) h = await fsx.hash(f.path);
        if (!(await fsx.objHas(h))) { const got = await fsx.objPut(h, f.path); if (got && got !== h) throw new CloudError('changed', '복사하는 사이에 파일이 바뀌었어요. 다시 해 주세요. 아무것도 바뀌지 않았어요.'); }
      }
      out[f.path] = { h, size: f.size, mtime: f.mtime };
    }
    const taken = new Set(metas.map(m => m.name)), meta = { v: 1, at: +now, reason, count: files.length, bytes: files.reduce((n, f) => n + (f.size || 0), 0), files: out };
    // 이름이 이미 있으면(두 창이 같은 때 뜸) 다음 번호로. metaPut 은 그 이름이 이미 있으면 false (덮지 않음)
    let name = snapName(now), k = 2;
    for (;;) { if (!taken.has(name) && (await fsx.metaPut(name, meta)) !== false) break; taken.add(name); name = snapName(now) + '-' + k++; }
    await snapPrune(fsx, now, [name, ...protect]);
    return { name, count: files.length, added: todo.length, bytes: need };
  }
  // 30일 지난 복사본·보관 폴더 솎기. 가장 최근 복사본과 protect 는 남기고, 아무 복사본도 쓰지 않는 내용은 지운다(방금 만든 것은 하루 동안 남김: 다른 창이 만드는 중일 수 있음)
  async function snapPrune(fsx, now = new Date(), protect = []) {
    const metas = await snapMetas(fsx), keep = new Set(protect), cut = +now - SNAP_DAYS * DAY;
    if (metas[0]) keep.add(metas[0].name);
    const live = [];
    for (const m of metas) { if (keep.has(m.name) || (m.meta.at || nameTime(m.name)) >= cut) live.push(m); else { try { await fsx.metaDel(m.name); } catch { } } }
    const used = new Set(); for (const m of live) for (const o of Object.values(m.meta.files)) used.add(o.h);
    for (const o of await fsx.objList()) if (!used.has(o.h) && !(o.mtime > +now - DAY)) { try { await fsx.objDel(o.h); } catch { } }
    for (const n of await fsx.keepList()) if (KEEP_NAME.test(n) && nameTime(n) < cut) { try { await fsx.keepDel(n); } catch { } }
  }
  async function snapList(fsx) {
    return (await snapMetas(fsx)).map(({ name, meta }) => ({ name, at: meta.at || nameTime(name), reason: meta.reason || 'sync', count: meta.count || Object.keys(meta.files).length, bytes: meta.bytes || 0 }));
  }
  async function snapRestore(fsx, name, { now = new Date(), onWrite = () => { }, onProgress = () => { } } = {}) {
    if (!SNAP_NAME.test(String(name || ''))) throw new CloudError('snap_missing', '그 복사본이 없어요.');
    let m = null; try { m = await fsx.metaGet(name); } catch { }
    if (!m || !m.files) throw new CloudError('snap_missing', '그 복사본이 없어요.');
    for (const o of Object.values(m.files)) if (!(await fsx.objHas(o.h))) throw new CloudError('snap_broken', '복사본의 파일 일부가 없어서 되살리지 않았어요. 폴더는 그대로예요.');
    const pre = await snapTake(fsx, { reason: 'undo', now, protect: [name], onProgress }); // 지금 모습 먼저
    const cur = (await fsx.metaGet(pre.name)).files;
    let restored = 0, removed = 0, i = 0;
    const all = Object.entries(m.files);
    for (const [q, o] of all) {
      onProgress({ step: 'restore', path: q, i: ++i, n: all.length });
      if (cur[q] && cur[q].h === o.h) continue;
      onWrite(q); await fsx.objRestore(o.h, q); restored++;
    }
    for (const q of Object.keys(cur)) if (!(q in m.files)) { onWrite(q); await fsx.remove(q); removed++; }
    return { name, pre: pre.name, restored, removed };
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

  return { createClient, syncWork, syncPlan, planGroups, restrictPlan, epKey, snapTake, snapList, snapRestore, snapPrune, snapName, keepName, emptyRisk, fetchFile, getFile, PART, createMemoryFolder, safePath, pickPaths, sha256, CloudError, MASTER_BACKUPS_KEEP };
});
