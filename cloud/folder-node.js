// 나도 클라우드: 데스크톱(Node·Electron)용 작품 폴더 어댑터
// 커넥터와 같은 안전장치: 작품 폴더 밖은 읽지도 쓰지도 않고, 바꾸거나 지우기 전에 .nado-backup/ 에 이전 내용을 남긴다.
// 마지막으로 맞춘 모습은 작품 폴더 안 .nado-cloud.json (점으로 시작하므로 동기화 대상이 아님)
'use strict';
const fs = require('fs');
const path = require('path');
const { safePath } = require('./client');

function createNodeFolder(dir) {
  const base = path.resolve(dir);
  const full = p => {
    if (!safePath(p)) throw new Error('작품 폴더 안의 파일만 쓸 수 있어요: ' + p);
    const f = path.resolve(base, ...p.split('/'));
    if (!f.startsWith(base + path.sep)) throw new Error('작품 폴더 밖의 파일은 쓸 수 없어요.');
    return f;
  };
  const stateFile = path.join(base, '.nado-cloud.json');
  function walk(rel, depth, out) {
    if (depth > 4) return;
    for (const d of fs.readdirSync(path.join(base, rel), { withFileTypes: true })) {
      if (d.name.startsWith('.') || d.isSymbolicLink()) continue; // 숨김·바로 가기는 건너뜀
      const r = rel ? rel + '/' + d.name : d.name;
      if (d.isDirectory()) walk(r, depth + 1, out);
      else if (d.isFile() && safePath(r.normalize('NFC'))) out.push(r.normalize('NFC'));
    }
    return out;
  }
  return {
    list: async () => fs.existsSync(base) ? walk('', 1, []) : [],
    read: async p => new Uint8Array(fs.readFileSync(full(p))),
    async write(p, bytes) { const f = full(p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, bytes); },
    async remove(p) { const f = full(p); if (fs.existsSync(f)) fs.unlinkSync(f); },
    async backup(p) {
      const f = full(p);
      if (!fs.existsSync(f)) return '';
      const bdir = path.join(base, '.nado-backup');
      fs.mkdirSync(bdir, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const name = `${stamp}_${p.replace(/\//g, '_')}`;
      fs.copyFileSync(f, path.join(bdir, name));
      return path.join('.nado-backup', name);
    },
    loadState: async () => { try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return null; } },
    async saveState(s) { fs.mkdirSync(base, { recursive: true }); fs.writeFileSync(stateFile, JSON.stringify(s)); },
  };
}

module.exports = { createNodeFolder };
