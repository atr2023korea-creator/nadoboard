// 나도 클라우드 실제 저장소: 작품·매니페스트·키는 동기 kv(Durable Object SQLite), 암호화된 파일 덩어리는 R2(비동기).
// R2 안의 이름에는 이메일 대신 이메일 해시를 쓴다 (관리 화면에서도 누구의 파일인지 바로 보이지 않게).
'use strict';
const crypto = require('crypto');

// blobs: { put(key, bytes), get(key) → Uint8Array|null, delete(key) } — R2 또는 시험용 메모리
function memBlobs() {
  const m = new Map();
  return { m, put: async (k, b) => { m.set(k, Buffer.from(b)); }, get: async k => m.get(k) || null, delete: async k => { m.delete(k); } };
}
// Cloudflare R2 버킷 → blobs
function r2Blobs(bucket) {
  return {
    put: (k, b) => bucket.put(k, b),
    async get(k) { const o = await bucket.get(k); return o ? Buffer.from(await o.arrayBuffer()) : null; },
    delete: k => bucket.delete(k),
  };
}

function createKvCloudStore(kv, blobs) {
  const get = k => { const v = kv.get(k); return v === undefined ? null : JSON.parse(v); };
  const put = (k, v) => kv.put(k, JSON.stringify(v));
  const who = email => crypto.createHash('sha256').update('nado-cloud:' + email).digest('hex').slice(0, 32);
  const objKey = (email, h) => who(email) + '/' + h;

  return {
    getKey: email => get('ck:' + email),
    setKey(email, wrapped) { put('ck:' + email, wrapped); },
    delKey(email) { kv.del('ck:' + email); },
    // 덩어리: 크기는 kv(cb:<email>:<hash>), 암호문은 R2
    hasBlob: (email, h) => kv.get('cb:' + email + ':' + h) !== undefined,
    blobSize: (email, h) => get('cb:' + email + ':' + h) || 0,
    async putBlob(email, h, rec) { await blobs.put(objKey(email, h), rec.box); put('cb:' + email + ':' + h, rec.size); },
    async getBlob(email, h) {
      const size = get('cb:' + email + ':' + h);
      if (size === null) return null;
      const box = await blobs.get(objKey(email, h));
      return box ? { size, box } : null;
    },
    async delBlob(email, h) { kv.del('cb:' + email + ':' + h); await blobs.delete(objKey(email, h)); },
    blobsOf: email => kv.list('cb:' + email + ':').map(([k, v]) => ({ h: k.slice(k.lastIndexOf(':') + 1), size: JSON.parse(v) })),
    // 작품 (계정별 목록 cw:<email>)
    putWork(id, w) {
      put('cw:' + id, w);
      const ids = get('cwi:' + w.email) || [];
      if (!ids.includes(id)) { ids.push(id); put('cwi:' + w.email, ids); }
    },
    getWork: id => get('cw:' + id),
    delWork(id) {
      const w = get('cw:' + id);
      kv.del('cw:' + id);
      if (w) put('cwi:' + w.email, (get('cwi:' + w.email) || []).filter(x => x !== id));
    },
    worksOf: email => (get('cwi:' + email) || []).map(id => [id, get('cw:' + id)]).filter(([, w]) => w).map(([id, w]) => ({ id, ...w })),
    // 탈퇴: 키부터 지워 즉시 못 읽게 한 뒤 나머지
    async purgeUser(email) {
      kv.del('ck:' + email);
      for (const b of this.blobsOf(email)) await this.delBlob(email, b.h);
      for (const w of this.worksOf(email)) this.delWork(w.id);
    },
  };
}

module.exports = { createKvCloudStore, memBlobs, r2Blobs };
