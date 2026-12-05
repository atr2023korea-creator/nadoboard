// PC판 자동 복구 초안 (2026-12-05 점검: 워드 자동 복구와 비교).
// 편집기 localStorage 는 Chromium이 몇 초 모아 디스크에 쓰므로, 정전·강제 종료 때 초안이 사라졌다(실제로 꺼 보고 확인).
// 그래서 PC판은 초안을 기록 폴더(userData/drafts)에 파일로 바로 쓴다: 임시 파일에 쓰고 디스크까지 내린(fsync) 뒤 이름을 바꾼다.
// 작품 파일과는 관계없다(작품 폴더에는 쓰지 않음).
'use strict';
const fs = require('fs');
const path = require('path');
const KEY_RE = /^[A-Za-z0-9:_-]{1,80}$/, MAX = 32 * 1024 * 1024;

function createDrafts(dir) {
  const file = k => { if (!KEY_RE.test(String(k))) throw Object.assign(new Error('초안 이름이 올바르지 않아요'), { code: 'NotAllowed' }); return path.join(dir, String(k).replace(/:/g, '_') + '.json'); };
  function put(k, data) {
    const f = file(k), s = String(data ?? '');
    if (s.length > MAX) throw Object.assign(new Error('초안이 너무 커요'), { code: 'TooBig' });
    fs.mkdirSync(dir, { recursive: true });
    const tmp = f + '.tmp', fd = fs.openSync(tmp, 'w');
    try { fs.writeSync(fd, s); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, f);
    return true;
  }
  function del(k) { try { fs.unlinkSync(file(k)); } catch { /* 없으면 그만 */ } return true; }
  function all() {
    let names = []; try { names = fs.readdirSync(dir).filter(n => n.endsWith('.json')); } catch { return []; }
    const out = [];
    for (const n of names) { try { out.push({ key: n.slice(0, -5).replace(/_/g, ':'), data: fs.readFileSync(path.join(dir, n), 'utf8') }); } catch { /* 못 읽으면 건너뜀 */ } }
    return out;
  }
  return { put, del, all, dir };
}
module.exports = { createDrafts };
