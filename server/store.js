// 시험판 저장소: 메모리 + (선택) JSON 파일. 실제 서버는 같은 함수 모양으로 D1(SQLite)판을 만든다.
// 장부(ledger)는 더하기만 한다. 잔액 = 장부 합계.
'use strict';
const fs = require('fs');

function createStore({ file } = {}) {
  let db = { users: {}, codes: {}, sessions: {}, ledger: [], requests: {}, assets: {}, jobs: {}, loras: {}, policyLog: [], audit: [], passes: {}, orders: {}, payLog: [], points: [] };
  if (file && fs.existsSync(file)) db = { ...db, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  const save = () => { if (file) fs.writeFileSync(file, JSON.stringify(db)); };

  return {
    // 계정
    getUser: email => db.users[email] || null,
    // 운영용 작은 값 (잔액 감시 등)
    getMeta: k => (db.meta || {})[k] ?? null,
    setMeta(k, v) { db.meta = db.meta || {}; if (v === null) delete db.meta[k]; else db.meta[k] = v; save(); },
    users: () => Object.values(db.users),
    upsertUser(email, patch = {}) {
      const u = db.users[email] || { email, plan: 'free', periodEnd: 0, createdAt: Date.now() };
      db.users[email] = { ...u, ...patch }; save(); return db.users[email];
    },
    // 확인 코드
    setCode(email, rec) { db.codes[email] = rec; save(); },
    getCode: email => db.codes[email] || null,
    delCode(email) { delete db.codes[email]; save(); },
    // 세션 (토큰 해시만 저장)
    setSession(hash, rec) { db.sessions[hash] = rec; save(); },
    getSession: hash => db.sessions[hash] || null,
    delSession(hash) { delete db.sessions[hash]; save(); },
    sessionsOf: email => Object.entries(db.sessions).filter(([, s]) => s.email === email),
    // 보안 기록 (사용자에게 보여 줌): 로그인·기기 해제·작품 지우기 등. IP·위치는 남기지 않는다
    addAudit(row) { db.audit.push(row); save(); },
    auditOf: (email, limit = 100) => db.audit.filter(r => r.email === email).slice(-limit).reverse(),
    // 이용권 (코드 해시 → 기록)
    putPass(hash, rec) { db.passes[hash] = rec; save(); },
    getPass: hash => db.passes[hash] || null,
    passes: () => Object.entries(db.passes),
    // 결제 주문 (주문 ID = 대행사 결제 ID) · 돈 기록(더하기만)
    putOrder(id, rec) { db.orders[id] = rec; save(); },
    getOrder: id => db.orders[id] || null,
    ordersOf: email => Object.values(db.orders).filter(o => o.email === email).sort((a, b) => b.createdAt - a.createdAt),
    addPayLog(row) { db.payLog.push(row); save(); },
    payLogOf: email => db.payLog.filter(r => r.email === email),
    // 독자 포인트 장부 (더하기만, server/points.js)
    addPointRow(row) { db.points.push(row); save(); return row; },
    pointRows: email => db.points.filter(r => r.email === email),
    allPointRows: () => db.points,
    // 장부
    addLedger(row) { db.ledger.push(row); save(); return row; },
    balance: email => db.ledger.reduce((s, r) => s + (r.email === email ? r.amount : 0), 0),
    ledgerOf: (email, limit = 50) => db.ledger.filter(r => r.email === email).slice(-limit).reverse(),
    // 같은 요청 ID는 한 번만 (결과를 기억해 두고 다시 돌려준다)
    getRequest: key => db.requests[key] || null,
    setRequest(key, rec) { if (rec === null) delete db.requests[key]; else db.requests[key] = rec; save(); },
    requestsWith: prefix => Object.entries(db.requests).filter(([k, v]) => v && k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v]), // 예: 'hold:' 진행 중 예약 표시
    // 결과물 (시험판은 메모리에 base64. 실제는 R2)
    putAsset(id, rec) { db.assets[id] = rec; save(); },
    getAsset: id => db.assets[id] || null,
    assetMeta(id) { const a = db.assets[id]; if (!a) return null; const { data, ...m } = a; return { ...m, size: Math.floor(String(data || '').length * 3 / 4) }; },
    assetsOf: email => Object.entries(db.assets).filter(([, a]) => a.email === email).map(([id, a]) => ({ id, at: a.at || 0 })),
    delAsset(id) { delete db.assets[id]; save(); },
    // 오래 걸리는 작업 (영상). 실제는 D1 + Queue
    putJob(id, rec) { db.jobs[id] = rec; save(); },
    getJob: id => db.jobs[id] || null,
    // 정책 거절 기록 (요청 ID·계정·사유. 프롬프트 원문은 남기지 않음). 공급사·수사 요청 대응용
    addPolicyLog(row) { db.policyLog.push(row); save(); },
    policyLogOf: email => db.policyLog.filter(r => r.email === email),
    clearPolicyLog(email, at) { for (const r of db.policyLog) if (r.email === email && !r.cleared) r.cleared = at; save(); },
    // 익힌 LoRA (작가 계정에만 묶임. 파일과 학습 그림을 함께 둔다. 실제는 R2)
    putLora(id, rec) { db.loras[id] = rec; save(); },
    getLora: id => db.loras[id] || null,
    delLora(id) { delete db.loras[id]; save(); },
    lorasOf: email => Object.entries(db.loras).filter(([, l]) => l.email === email).map(([id, l]) => ({ id, ...l })),
  };
}

module.exports = { createStore };
