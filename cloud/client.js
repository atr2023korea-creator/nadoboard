// 나도 클라우드 클라이언트 모듈 (편집기·데스크톱·태블릿 공용, DESIGN.md 11장)
// 브라우저: <script src="cloud/client.js"> → window.NadoCloud / Node: require('./cloud/client')
// 파일 읽고 쓰기는 기기마다 다르므로 "폴더 어댑터"를 넘긴다:
//   { list() → ['작품설정.md', 'assets/a.webp', …], read(path) → Uint8Array, write(path, bytes), remove(path),
//     backup?(path) (바꾸거나 지우기 전 이전 내용 남기기), loadState() → 객체|null, saveState(obj) }
// 맞추기 순서: ① 내가 바꾼 것 올리기(서버가 충돌을 "둘 다 남기기"로 처리) → ② 서버 모습대로 받기. 받은 파일은 해시를 확인한다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NadoCloud = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const EXT = /\.(ndc|md|png|jpe?g|webp|gif|svg|mp4|webm|json)$/i;
  // 서버와 같은 경로 규칙 (서버를 믿지 않고 기기에서도 다시 본다)
  function safePath(p) {
    if (typeof p !== 'string' || !p || p.length > 200 || p !== p.normalize('NFC')) return false;
    if (/[\\:\x00-\x1f*?"<>|]/.test(p) || p.startsWith('/')) return false;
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
      restore: (id, rev) => call('POST', w(id) + '/restore', { rev }),
      removeWork: id => call('DELETE', w(id)),
      undelete: id => call('POST', w(id) + '/undelete', {}),
    };
  }

  // 작품 하나 맞추기. lazy(path)가 참이면 그 파일은 지금 받지 않고 나중에 fetchFile로 (태블릿: 그림 원본은 열 때)
  // 결과: { rev, pushed, pulled, removed, conflicts:[{ path, savedAs? , kept? }], waiting:[나중에 받을 경로] }
  async function syncWork(client, workId, folder, { lazy = () => false, onProgress = () => { } } = {}) {
    const st = (await folder.loadState()) || { work: workId, rev: 0, files: {}, remote: {} };
    if (st.work && st.work !== workId) throw new CloudError('other_work', '이 폴더는 다른 클라우드 작품과 이어져 있습니다.');
    st.remote = st.remote || {};
    // 내 기기의 지금 모습
    const local = {}, bytesOf = {};
    for (const p of await folder.list()) {
      if (!safePath(p)) continue;
      const b = await folder.read(p);
      local[p] = await sha256(b); bytesOf[p] = b;
    }
    // ① 내가 바꾼 것
    const changes = [];
    for (const [p, h] of Object.entries(local)) if (st.files[p] !== h) changes.push({ path: p, h });
    for (const p of Object.keys(st.files)) if (!(p in local) && !st.remote[p]) changes.push({ path: p, h: null });
    let files, rev, conflicts = [], pushed = 0;
    if (changes.length) {
      const want = [...new Set(changes.filter(c => c.h).map(c => c.h))];
      const { missing } = want.length ? await client.missing(want) : { missing: [] };
      for (const h of missing) {
        const p = changes.find(c => c.h === h).path;
        onProgress({ step: 'up', path: p });
        await client.put(h, bytesOf[p]);
      }
      const r = await client.commit(workId, st.rev, changes);
      ({ files, rev } = r); conflicts = r.conflicts || []; pushed = changes.length;
    } else {
      const m = await client.manifest(workId, st.rev);
      if (m.same) return { rev: st.rev, pushed: 0, pulled: 0, removed: 0, conflicts: [], waiting: Object.keys(st.remote) };
      ({ files, rev } = m);
    }
    // ② 서버 모습대로 받기 (바꾸기 전에 backup)
    let pulled = 0, removed = 0;
    const remote = {};
    for (const [p, f] of Object.entries(files)) {
      if (!safePath(p) || local[p] === f.h) continue;
      if (!(p in local) && lazy(p)) { remote[p] = true; continue; }
      onProgress({ step: 'down', path: p });
      const b = await client.file(workId, f.h);
      if (await sha256(b) !== f.h) throw new CloudError('bad_hash', '받은 파일이 깨졌습니다. 다시 맞춰 주세요.');
      if (p in local && folder.backup) await folder.backup(p);
      await folder.write(p, b); pulled++;
    }
    for (const p of Object.keys(local)) if (!(p in files)) {
      if (folder.backup) await folder.backup(p);
      await folder.remove(p); removed++;
    }
    await folder.saveState({ work: workId, rev, files: Object.fromEntries(Object.entries(files).map(([p, f]) => [p, f.h])), remote });
    return { rev, pushed, pulled, removed, conflicts, waiting: Object.keys(remote) };
  }

  // 나중에 받기로 한 파일 하나 받기 (컷을 열 때)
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

  return { createClient, syncWork, fetchFile, createMemoryFolder, safePath, sha256, CloudError };
});
