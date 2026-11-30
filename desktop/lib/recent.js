// 최근 작품 목록 (순수 함수 + JSON 파일 하나). 작품 폴더 경로와 마지막으로 연 화 파일 이름만 기억한다.
'use strict';
const fs = require('fs');
const path = require('path');
const MAX = 10;

const same = (a, b) => process.platform === 'win32' || process.platform === 'darwin' ? a.toLowerCase() === b.toLowerCase() : a === b;
// 맨 앞에 넣고, 같은 폴더는 하나만, 최대 MAX개
function add(list, item) {
  const rest = (list || []).filter(r => !same(r.path, item.path));
  return [{ path: item.path, name: item.name || path.basename(item.path), file: item.file || '', at: item.at || Date.now() }, ...rest].slice(0, MAX);
}
function load(file) {
  try {
    const v = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(v) ? v.filter(r => r && typeof r.path === 'string').slice(0, MAX) : [];
  } catch { return []; }
}
function save(file, list) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(list, null, 1));
}
// 지금 없는 폴더는 뺀다
const existing = list => list.filter(r => { try { return fs.statSync(r.path).isDirectory(); } catch { return false; } });

module.exports = { add, load, save, existing, MAX };
