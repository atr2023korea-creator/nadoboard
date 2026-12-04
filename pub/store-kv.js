// 나도컷 게시 저장소 — 실제 서버판. pub/store.js(메모리)와 같은 함수 모양.
// 작품·화·조회수·그날 본 사람: Durable Object의 SQLite kv(server/store-kv.js의 sqlKv, 동기 API — 계정·장부와 같은 곳, 요청을 한 줄로 처리)
// 그림 바이트: R2(나도 서버가 이미 쓰는 버킷 NADO_BLOBS의 'pub/<해시>' 칸). 그래서 배포 때 새로 만들 D1·버킷이 없다.
// 그림 바이트만 비동기(getBlob·putBlob은 Promise). 나머지는 동기라 pub/server.js의 흐름이 메모리판과 같다.
'use strict';

const P = 'pub:';   // 다른 표(u:·s:·ps: …)와 섞이지 않게 앞머리
const pad = n => String(n).padStart(5, '0');

// kv: { get, put, del, list(prefix) → [[k, v]] } (값은 JSON 글). blobs: { put(k, buf, type), get(k) → Buffer|null, delete(k) }
function createKvPubStore(kv, blobs) {
  const get = k => { const v = kv.get(k); return v === undefined ? null : JSON.parse(v); };
  const put = (k, v) => kv.put(k, JSON.stringify(v));
  const vals = prefix => kv.list(prefix).map(([, v]) => JSON.parse(v));
  const W = id => P + 'w:' + id, E = (id, n) => P + 'e:' + id + '/' + pad(n), B = h => P + 'b:' + h;

  const store = {
    getWork: id => get(W(id)),
    putWork: (id, w) => put(W(id), { ...w, id }),
    delWork(id) { kv.del(W(id)); for (const [k] of kv.list(P + 'e:' + id + '/')) kv.del(k); },
    allWorks: () => vals(P + 'w:'),
    getEp: (id, n) => get(E(id, n)),
    putEp: (id, n, e) => put(E(id, n), { ...e, n }),
    delEp: (id, n) => kv.del(E(id, n)),
    epsOf: id => vals(P + 'e:' + id + '/').sort((a, b) => a.n - b.n),
    // 그림: 정보(종류·크기·올린 때)는 kv, 바이트는 R2. 바이트를 먼저 넣어야 '있음'이 된다
    hasBlob: h => kv.get(B(h)) !== undefined,
    async getBlob(h) {
      const meta = get(B(h)); if (!meta) return null;
      const data = await blobs.get('pub/' + h);
      return data ? { ...meta, data } : null;
    },
    async putBlob(h, b) {
      const { data, ...meta } = b;
      await blobs.put('pub/' + h, data, b.type);
      put(B(h), meta);
    },
    // 지우기는 기다리지 않는다(tidy는 동기). 정보부터 지워 바로 '없음'
    delBlob(h) { kv.del(B(h)); Promise.resolve(blobs.delete('pub/' + h)).catch(e => console.warn('[게시 그림 지우기 실패]', h, e && e.message)); },
    allBlobs: () => kv.list(P + 'b:').map(([k, v]) => ({ h: k.slice(P.length + 2), ...JSON.parse(v) })),
    // 조회수: pub:v:<작품>/<화>/<날짜> → { v, p }
    addView(id, n, d, paid) { const k = P + 'v:' + id + '/' + n + '/' + d, r = get(k) || { v: 0, p: 0 }; r.v++; if (paid) r.p++; put(k, r); },
    viewsOf: id => kv.list(P + 'v:' + id + '/').map(([k, v]) => { const [n, d] = k.slice((P + 'v:' + id + '/').length).split('/'); const r = JSON.parse(v); return { n: +n, d, views: r.v, paidViews: r.p }; }),
    // 오늘 이미 센 사람 (그날 해시만). 날이 바뀌면 지난날 것을 지운다
    seen(d, k) { const x = P + 's:' + d + ':' + k; if (kv.get(x) !== undefined) return true; kv.put(x, '1'); return false; },
    // 계정별 하루 올린 그림: pub:u:<날짜>:<이메일> → { n, bytes }. add 없이 부르면 읽기만. 지난날 것은 tidy가 지운다
    uploadsOf(d, email, add) { const k = P + 'u:' + d + ':' + email, r = get(k) || { n: 0, bytes: 0 }; if (add) { r.n++; r.bytes += add; put(k, r); } return r; },
    clearUploads(d) { for (const [k] of kv.list(P + 'u:')) if (!k.startsWith(P + 'u:' + d + ':')) kv.del(k); },
    clearSeen(d) { for (const [k] of kv.list(P + 's:')) if (!d || !k.startsWith(P + 's:' + d + ':')) kv.del(k); },
  };
  return store;
}

// Cloudflare R2 버킷 → blobs (그림 종류를 함께 적어 둔다)
function r2PubBlobs(bucket) {
  return {
    put: (k, buf, type) => bucket.put(k, buf, type ? { httpMetadata: { contentType: type } } : undefined),
    async get(k) { const o = await bucket.get(k); return o ? Buffer.from(await o.arrayBuffer()) : null; },
    delete: k => bucket.delete(k),
  };
}

module.exports = { createKvPubStore, r2PubBlobs };
