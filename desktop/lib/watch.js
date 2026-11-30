// 바깥 변경 감시: 지금 연 작품 폴더 맨 위의 .ndc·.md가 다른 곳(커넥터로 Claude, 다른 프로그램)에서 바뀌면 알린다.
// - 나도보드가 방금 쓴 파일은 알리지 않는다 (markOwn).
// - 여러 번 연달아 바뀌면 잠깐 모았다가 한 번에 (debounce).
'use strict';
const fs = require('fs');

function createWatcher(onChange, { debounce = 600, ownMs = 3000, now = () => Date.now() } = {}) {
  let w = null, dir = '', timer = null;
  const changed = new Set(), own = new Map();
  const flush = () => { timer = null; const names = [...changed]; changed.clear(); if (names.length) onChange(names, dir); };
  function note(name) {
    if (!name || name.startsWith('.') || !/\.(ndc|md)$/i.test(name)) return;
    const t = own.get(name);
    if (t && now() - t < ownMs) return;
    changed.add(name);
    clearTimeout(timer); timer = setTimeout(flush, debounce);
  }
  return {
    watch(d) {
      if (d === dir && w) return;
      this.close(); dir = d;
      try { w = fs.watch(d, { persistent: false }, (_ev, f) => note(f ? String(f) : '')); w.on('error', () => this.close()); } catch { w = null; }
    },
    markOwn(name) { own.set(name, now()); },
    note, // 시험용
    close() { if (w) { try { w.close(); } catch { } } w = null; clearTimeout(timer); timer = null; changed.clear(); },
    get dir() { return dir; },
  };
}
module.exports = { createWatcher };
