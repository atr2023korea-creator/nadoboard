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

function createKvStore(kv) {
  const get = k => { const v = kv.get(k); return v === undefined ? null : JSON.parse(v); };
  const put = (k, v) => kv.put(k, JSON.stringify(v));
  const push = (k, row, cap = Infinity) => { const a = get(k) || []; a.push(row); put(k, a.length > cap ? a.slice(-cap) : a); };
  const all = prefix => kv.list(prefix).map(([k, v]) => [k.slice(prefix.length), JSON.parse(v)]);

  return {
    // 계정
    getUser: email => get('u:' + email),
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
    // 결과물 (AI 그림. 실제로 큰 파일이 많아지면 R2로 옮긴다)
    putAsset(id, rec) { put('a:' + id, rec); },
    getAsset: id => get('a:' + id),
    putJob(id, rec) { put('j:' + id, rec); },
    getJob: id => get('j:' + id),
    // 정책 거절 기록 (요청 ID·계정·사유만)
    addPolicyLog(row) { push('p:' + row.email, row, 1000); },
    policyLogOf: email => get('p:' + email) || [],
    // LoRA
    putLora(id, rec) { put('lo:' + id, rec); },
    getLora: id => get('lo:' + id),
    delLora(id) { kv.del('lo:' + id); },
    lorasOf: email => all('lo:').filter(([, l]) => l.email === email).map(([id, l]) => ({ id, ...l })),
  };
}

module.exports = { createKvStore, memKv, sqlKv };
