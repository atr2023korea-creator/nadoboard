// 실행할 때 받은 인자(파일 두 번 누르기·"연결 프로그램")에서 열 작품을 찾는다.
// .ndc 파일이면 {dir, file}, 작품 폴더면 {dir, file: ''}. 없으면 null.
'use strict';
const fs = require('fs');
const path = require('path');

function findOpenTarget(argv, cwd = process.cwd()) {
  for (const a of (argv || []).slice(1)) {
    if (typeof a !== 'string' || !a || a.startsWith('-')) continue;
    const p = path.resolve(cwd, a);
    let s; try { s = fs.statSync(p); } catch { continue; }
    if (s.isFile() && /\.ndc$/i.test(p)) return { dir: path.dirname(p), file: /^_(마스터|master)\.ndc$/i.test(path.basename(p)) ? '' : path.basename(p) };
    if (s.isDirectory() && fs.readdirSync(p).some(f => /\.ndc$|^(작품설정|setting)\.md$/i.test(f))) return { dir: p, file: '' };
  }
  return null;
}
module.exports = { findOpenTarget };
