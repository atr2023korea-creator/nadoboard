// 실제 서버용 저장소: 동기 키-값(kv) 위에 store.js와 같은 함수 모양을 만든다.
// Cloudflare에서는 Durable Object의 SQLite(ctx.storage.sql, 동기 API)를 kv로 쓴다 → core.js를 고치지 않고 그대로 돈다.
// Durable Object는 요청을 한 줄로 처리하므로 크레딧 차감·판 번호 올리기가 꼬이지 않는다.
// 장부(ledger)는 더하기만 한다. 잔액 = 장부 합계.
'use strict';

// 시험용 메모리 kv
function memKv() {
  const m = new Map();
  return {
    get: k => m.get(k),
    put: (k, v) => { m.set(k, v); },
    del: k => { m.delete(k); },
    list: prefix => [...m.entries()].filter(([k]) => k.startsWith(prefix)),
    size: () => m.size,
  };
}

// Durable Object SQLite → kv (모든 호출이 동기)
function sqlKv(sql) {
  sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  return {
    get: k => { const r = sql.exec('SELECT v FROM kv WHERE k = ?', k).toArray(); return r.length ? r[0].v : undefined; },
    put: (k, v) => { sql.exec('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, v); },
    del: k => { sql.exec('DELETE FROM kv WHERE k = ?', k); },
    // 앞머리가 같은 키: k >= prefix AND k < prefix + U+FFFF
    list: prefix => sql.exec('SELECT k, v FROM kv WHERE k >= ? AND k < ?', prefix, prefix + '￿').toArray().map(r => [r.k, r.v]),
  };
}

// blobs: 결과 파일 보관함 (Cloudflare R2, cloud/store-kv.js의 r2Blobs 모양: put/get/delete). 없으면 kv에 둔다
function createKvStore(kv, blobs = null) {
  const who = email => require('crypto').createHash('sha256').update('nado-asset:' + email).digest('hex').slice(0, 32);
  const get = k => { const v = kv.get(k); return v === undefined ? null : JSON.parse(v); };
  const put = (k, v) => kv.put(k, JSON.stringify(v));
  const push = (k, row, cap = Infinity) => { const a = get(k) || []; a.push(row); put(k, a.length > cap ? a.slice(-cap) : a); };
  const all = prefix => kv.list(prefix).map(([k, v]) => [k.slice(prefix.length), JSON.parse(v)]);

  return {
    // 계정
    getUser: email => get('u:' + email),
    // 운영용 작은 값 (잔액 감시 등)
    getMeta: k => get('m:' + k),
    setMeta(k, v) { if (v === null) kv.del('m:' + k); else put('m:' + k, v); },
    users: () => all('u:').map(([, u]) => u),
    upsertUser(email, patch = {}) {
      const u = get('u:' + email) || { email, plan: 'free', periodEnd: 0, createdAt: Date.now() };
      const n = { ...u, ...patch }; put('u:' + email, n); return n;
    },
    // 확인 코드 (해시만)
    setCode(email, rec) { put('c:' + email, rec); },
    getCode: email => get('c:' + email),
    delCode(email) { kv.del('c:' + email); },
    // 세션 (토큰 해시만). 계정별 목록은 si:<email> 에 해시를 모아 둔다
    setSession(hash, rec) {
      put('s:' + hash, rec);
      const ids = get('si:' + rec.email) || [];
      if (!ids.includes(hash)) { ids.push(hash); put('si:' + rec.email, ids); }
    },
    getSession: hash => get('s:' + hash),
    delSession(hash) {
      const s = get('s:' + hash);
      kv.del('s:' + hash);
      if (s) put('si:' + s.email, (get('si:' + s.email) || []).filter(h => h !== hash));
    },
    sessionsOf(email) {
      const out = [];
      for (const h of get('si:' + email) || []) { const s = get('s:' + h); if (s) out.push([h, s]); }
      return out;
    },
    // 보안 기록 (계정마다 최근 500줄)
    addAudit(row) { push('au:' + row.email, row, 500); },
    auditOf: (email, limit = 100) => (get('au:' + email) || []).slice(-limit).reverse(),
    // 이용권 (코드 해시 → 기록)
    putPass(hash, rec) { put('ps:' + hash, rec); },
    getPass: hash => get('ps:' + hash),
    passes: () => all('ps:'),
    // 결제 주문 (주문 ID = 대행사 결제 ID). 계정별 목록은 oi:<email> · 돈 기록(더하기만)은 계정마다 pl:<email>
    putOrder(id, rec) {
      put('o:' + id, rec);
      const ids = get('oi:' + rec.email) || [];
      if (!ids.includes(id)) { ids.push(id); put('oi:' + rec.email, ids); }
    },
    getOrder: id => get('o:' + id),
    ordersOf: email => (get('oi:' + email) || []).map(id => get('o:' + id)).filter(Boolean).sort((a, b) => b.createdAt - a.createdAt),
    addPayLog(row) { push('pl:' + row.email, row); },
    payLogOf: email => get('pl:' + email) || [],
    // 독자 포인트 장부 (계정마다 pt:<email>, 더하기만). 정산용 전체 목록은 실제 D1판에서 기간 색인으로 바꾼다
    addPointRow(row) { push('pt:' + row.email, row); return row; },
    pointRows: email => get('pt:' + email) || [],
    allPointRows: () => all('pt:').flatMap(([, a]) => a),
    // 장부 (계정마다 한 줄 목록)
    addLedger(row) { push('l:' + row.email, row); return row; },
    balance: email => (get('l:' + email) || []).reduce((s, r) => s + r.amount, 0),
    ledgerOf: (email, limit = 50) => (get('l:' + email) || []).slice(-limit).reverse(),
    // 같은 요청 ID는 한 번만
    getRequest: key => get('rq:' + key),
    setRequest(key, rec) { if (rec === null) kv.del('rq:' + key); else put('rq:' + key, rec); },
    requestsWith: prefix => all('rq:' + prefix), // 예: 'hold:' 진행 중 예약 표시
    // 결과물 (AI 그림. 실제로 큰 파일이 많아지면 R2로 옮긴다)
    // 결과물(그림·영상). blobs(R2)가 있으면 파일은 R2('as/<계정 해시>/<id>'), kv('a:<id>')에는 메타데이터만.
    // R2가 없으면(시험) 예전처럼 kv에 두되 1MB씩 나눈다. 예전 방식으로 저장된 결과도 그대로 읽는다
    async putAsset(id, rec) {
      const data = String(rec.data || '');
      if (blobs) {
        const key = 'as/' + who(rec.email) + '/' + id, bytes = Buffer.from(data, 'base64');
        await blobs.put(key, bytes);
        put('a:' + id, { ...rec, data: '', r2: key, size: bytes.length });
      } else {
        const N = 1000000;
        if (data.length <= N) put('a:' + id, rec);
        else {
          const parts = Math.ceil(data.length / N);
          for (let k = 0; k < parts; k++) kv.put('ac:' + id + ':' + k, data.slice(k * N, (k + 1) * N));
          put('a:' + id, { ...rec, data: '', parts });
        }
      }
      const ids = get('ai:' + rec.email) || [];
      ids.push([id, rec.at || 0]); put('ai:' + rec.email, ids);
    },
    async getAsset(id) {
      const a = get('a:' + id);
      if (!a) return null;
      if (a.r2) { const b = blobs && await blobs.get(a.r2); return b ? { ...a, data: Buffer.from(b).toString('base64') } : null; }
      if (!a.parts) return a;
      let data = '';
      for (let k = 0; k < a.parts; k++) data += kv.get('ac:' + id + ':' + k) || '';
      return { ...a, data };
    },
    // 결과물 메타데이터만 (그림 데이터 없이): 내 AI 결과물 목록용
    assetMeta(id) { const a = get('a:' + id); if (!a) return null; const { data, ...m } = a; return { ...m, size: a.size || (a.parts ? null : Math.floor(String(data || '').length * 3 / 4)) }; },
    // 계정의 결과물 목록 (보관 기간 지우기용)
    assetsOf: email => (get('ai:' + email) || []).map(([id, at]) => ({ id, at })),
    async delAsset(id) {
      const a = get('a:' + id);
      if (!a) return;
      if (a.r2 && blobs) await blobs.delete(a.r2);
      for (let k = 0; k < (a.parts || 0); k++) kv.del('ac:' + id + ':' + k);
      kv.del('a:' + id);
      put('ai:' + a.email, (get('ai:' + a.email) || []).filter(([x]) => x !== id));
    },
    putJob(id, rec) { put('j:' + id, rec); },
    getJob: id => get('j:' + id),
    // 정책 거절 기록 (요청 ID·계정·사유만)
    addPolicyLog(row) { push('p:' + row.email, row, 1000); },
    policyLogOf: email => get('p:' + email) || [],
    clearPolicyLog(email, at) { const a = get('p:' + email); if (a) put('p:' + email, a.map(r => r.cleared ? r : { ...r, cleared: at })); },
    // LoRA
    putLora(id, rec) { put('lo:' + id, rec); },
    getLora: id => get('lo:' + id),
    delLora(id) { kv.del('lo:' + id); },
    lorasOf: email => all('lo:').filter(([, l]) => l.email === email).map(([id, l]) => ({ id, ...l })),
  };
}

module.exports = { createKvStore, memKv, sqlKv };
