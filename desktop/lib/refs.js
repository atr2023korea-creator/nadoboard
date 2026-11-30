// 레퍼런스 보관함 읽기 (그림체 고르기 📚 에 쓰임): <보관함>/library.json 의 items + 작은 그림 thumbs/<id>.jpg
// - 읽기만 한다. 보관함은 레퍼런스 수집기(tools/ref-collector)가 채우는 폴더이고, 설치 파일에는 넣지 않는다(팀 안에서만 쓰는 그림).
// - 보관함 위치는 데스크톱 설정 파일(desktop.json)의 refsDir — 메뉴 "레퍼런스 보관함 폴더…"로 고른다. NADO_REFS 환경 변수가 먼저.
// - 작은 그림은 data: 주소로 바꿔 넘긴다(화면은 디스크 경로를 모른다).
'use strict';
const fs = require('fs');
const path = require('path');

const MAX_ITEMS = 2000, MAX_THUMB = 512 * 1024;
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return null; } };

function getRefsDir(prefsFile, env = process.env) {
  if (env.NADO_REFS) return env.NADO_REFS;
  const o = readJson(prefsFile);
  return o && typeof o.refsDir === 'string' ? o.refsDir : '';
}
function setRefsDir(prefsFile, dir) {
  const o = readJson(prefsFile) || {};
  o.refsDir = dir;
  fs.mkdirSync(path.dirname(prefsFile), { recursive: true });
  fs.writeFileSync(prefsFile, JSON.stringify(o));
}
// 보관함 폴더처럼 보이는지 (library.json 이 있는지)
const isRefsDir = dir => !!dir && fs.existsSync(path.join(dir, 'library.json'));

let cache = null; // { key, value }
function loadRefs(dir) {
  if (!isRefsDir(dir)) return { items: [] };
  const lib = path.join(dir, 'library.json');
  const key = dir + '|' + fs.statSync(lib).mtimeMs;
  if (cache && cache.key === key) return cache.value;
  const raw = readJson(lib);
  const list = Array.isArray(raw) ? raw : Array.isArray(raw && raw.items) ? raw.items : [];
  const items = list.slice(0, MAX_ITEMS).filter(x => x && typeof x === 'object').map(x => {
    const it = { ...x };
    delete it.thumb; delete it.lineThumb;
    const id = typeof x.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(x.id) ? x.id : '';
    if (id) {
      const f = path.join(dir, 'thumbs', id + '.jpg');
      try { const s = fs.statSync(f); if (s.isFile() && s.size <= MAX_THUMB) it.thumb = 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64'); } catch { /* 작은 그림 없음 */ }
      // 선 확대 그림 (수집기가 lines/<id>.jpg 로 잘라 둠, 항목의 lineImage) → [선 확대]
      if (x.lineImage) { const lf = path.join(dir, 'lines', id + '.jpg'); try { const s = fs.statSync(lf); if (s.isFile() && s.size <= MAX_THUMB) it.lineThumb = 'data:image/jpeg;base64,' + fs.readFileSync(lf).toString('base64'); } catch { /* 없음 */ } }
    }
    return it;
  });
  cache = { key, value: { items } };
  return cache.value;
}

module.exports = { getRefsDir, setRefsDir, isRefsDir, loadRefs };
