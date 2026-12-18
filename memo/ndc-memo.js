/*
  나도 메모(ndc-memo) 공용 엔진 — 규격: phone/DESIGN.md 10.0절
  - 메모 하나 = 작품 폴더 메모/(영어 memo/) 안의 .md 파일 하나. 적용한 메모는 메모/적용함/(memo/applied/)
  - 무엇에 붙는 메모인지는 머리말 to: 만 믿는다(파일 이름은 사람용·겹치지 않게)
  - 화 파일에서 씬·컷 목차 뽑기, 컷 번호가 밀렸을 때 hint(장면 첫 20자)로 다시 찾기, 보이는 제목 만들기
  - 핸드폰 앱·나도보드(PC·태블릿)·커넥터·시험이 함께 쓴다. 의존성 없음. 디스크는 만지지 않는다(순수 함수).
  - 만든 사람: 나도콘티 개발자 (Atrnova). All rights reserved
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NadoMemo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DIR = { ko: '메모', en: 'memo' };
  const APPLIED = { ko: '적용함', en: 'applied' };
  // 적용한 방법: 메모 칸에 넣음 / AI로 적용 / 다 봤음
  const DONE = { field: { ko: '메모칸', en: 'memo' }, ai: { ko: 'AI', en: 'ai' }, seen: { ko: '봄', en: 'seen' } };
  const HINT_LEN = 20;
  const PATH_RE = /^(메모|memo)\/(?:(적용함|applied)\/)?([^/]+\.md)$/;

  // 메모 파일 경로인가 → { applied, lang, name } | null
  function isMemoPath(p) {
    const m = PATH_RE.exec(String(p || '').normalize('NFC'));
    return m ? { applied: !!m[2], lang: m[1] === 'memo' ? 'en' : 'ko', name: m[3] } : null;
  }
  const normHint = s => String(s || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\s+/g, ' ').trim().slice(0, HINT_LEN);

  /* ---------- to: 읽기·쓰기 ---------- */
  // 대상 종류: work(작품 전체) · part(부) · ep(화) · scene(씬·소설 장면) · cut(컷)
  // '_마스터.ndc' / '_마스터.ndc 부1' / '나도웹툰_1화.ndc' / '나도웹툰_1화.ndc 씬2' / '… 장면2' / '… scene2' / '나도웹툰_1화.ndc #2-3'
  const isMasterFile = f => /^_(마스터|master)\.ndc$/i.test(String(f || ''));
  function parseTo(s) {
    const m = /^(.*?\.ndc)(?:\s+(.*))?$/i.exec(String(s || '').trim());
    if (!m || !m[1]) return null;
    const rest = (m[2] || '').trim();
    let k;
    if (isMasterFile(m[1])) {
      if (!rest) return { file: m[1], kind: 'work', n: 0, m: 0 };
      if ((k = /^(부|part)\s*(\d+)$/i.exec(rest))) return { file: m[1], kind: 'part', n: +k[2], m: 0 };
      return null;
    }
    if (!rest) return { file: m[1], kind: 'ep', n: 0, m: 0 };
    if ((k = /^#(\d+)-(\d+)$/.exec(rest))) return { file: m[1], kind: 'cut', n: +k[1], m: +k[2] };
    if ((k = /^(씬|장면|scene)\s*(\d+)$/i.exec(rest))) return { file: m[1], kind: 'scene', n: +k[2], m: 0, novel: k[1] === '장면' };
    return null;
  }
  function formatTo(to, lang = 'ko') {
    if (!to || !to.file) return '';
    if (to.kind === 'cut') return `${to.file} #${to.n}-${to.m}`;
    if (to.kind === 'scene') return `${to.file} ${lang === 'en' ? 'scene' : to.novel ? '장면' : '씬'}${to.n}`;
    if (to.kind === 'part') return `${to.file} ${lang === 'en' ? 'part' : '부'}${to.n}`;
    return to.file;
  }

  /* ---------- 메모 파일 읽기·쓰기 ---------- */
  function frontMatter(text) {
    const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text || '');
    const fm = {};
    if (m) for (const line of m[1].split(/\r?\n/)) { const k = /^([\w-]+):\s*(.*)$/.exec(line); if (k) fm[k[1]] = k[2].replace(/^"(.*)"$/, '$1').trim(); }
    return { fm, body: m ? text.slice(m[0].length) : null };
  }
  const doneKey = v => { const s = String(v || '').trim(); for (const k in DONE) if (s === DONE[k].ko || s.toLowerCase() === DONE[k].en) return k; return ''; };
  // → { to:{file,kind,n,m}, hint, done:'field'|'ai'|'seen'|'', body } | null(메모 형식이 아님)
  function parse(text) {
    const { fm, body } = frontMatter(String(text || '').replace(/\r\n?/g, '\n'));
    if (body === null || fm.format !== 'ndc-memo') return null;
    const to = parseTo(fm.to);
    if (!to) return null;
    return { to, hint: fm.hint || '', done: doneKey(fm.done), body: body.replace(/^\n+/, '').replace(/\s+$/, '') };
  }
  // 빈 칸은 줄째 생략 (철칙 3)
  function serialize(memo, lang = 'ko') {
    const L = lang === 'en' ? 'en' : 'ko';
    const lines = ['---', 'format: ndc-memo', 'to: ' + formatTo(memo.to, L)];
    if (memo.to.kind !== 'ep' && memo.to.kind !== 'work' && memo.hint) lines.push('hint: ' + normHint(memo.hint));
    if (memo.done && DONE[memo.done]) lines.push('done: ' + DONE[memo.done][L]);
    lines.push('---');
    const body = String(memo.body || '').replace(/\r\n?/g, '\n').replace(/\s+$/, '');
    return lines.join('\n') + '\n' + (body ? body + '\n' : '');
  }

  /* ---------- 이름 ---------- */
  const two = n => String(n).padStart(2, '0');
  const stamp = d => `${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}`;
  // 새 메모 경로. taken: 이미 있는 경로들(배열·Set)
  function fileName({ file, kind = 'ep', n = 0, m = 0, novel = false, date = new Date(), lang = 'ko', taken = [] }) {
    const L = lang === 'en' ? 'en' : 'ko';
    const has = new Set(Array.from(taken || [], p => String(p).normalize('NFC')));
    const base = String(file).replace(/\.ndc$/i, '').replace(/[\\/:*?"<>|#\x00-\x1f]/g, '-');
    const tgt = kind === 'cut' ? `_${n}-${m}` : kind === 'scene' ? `_${L === 'en' ? 'scene' : novel ? '장면' : '씬'}${n}` : kind === 'part' ? `_${L === 'en' ? 'part' : '부'}${n}` : '';
    const head = `${DIR[L]}/${base}${tgt}_${stamp(date)}`;
    const taken2 = name => has.has(name) || has.has(appliedPath(name));
    let p = `${head}.md`, k = 2;
    while (taken2(p)) p = `${head}-${k++}.md`;
    return p.normalize('NFC');
  }
  // 메모/x.md → 메모/적용함/x.md (폴더 언어는 그대로)
  function appliedPath(p) {
    const i = isMemoPath(p);
    if (!i) return null;
    return `${DIR[i.lang]}/${APPLIED[i.lang]}/${i.name}`;
  }

  /* ---------- 화 파일 목차 ---------- */
  // 화 파일(.ndc) → { novel, scenes:[{ n, title, hint, line, cuts:[{ n, m, hint, line }] }] }
  // 씬: '## 씬 N · 장소 · 시간' (소설 '## 장면 N', 영어 '## Scene N'). 컷: '### #N-M'. 컷 hint = '#### 장면' 칸 첫 줄
  function outline(text) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    let i = 0;
    if (/^﻿?---$/.test(lines[0])) { i = 1; while (i < lines.length && lines[i] !== '---') i++; i++; }
    const { fm } = frontMatter(String(text || '').replace(/\r\n?/g, '\n'));
    const scenes = [];
    let sc = null, cut = null, field = '', novelBody = false;
    for (; i < lines.length; i++) {
      const L = lines[i];
      let k;
      if ((k = /^##\s+(씬|장면|scene)\s*(\d+)?\s*(?:[·•|:\-–]\s*(.*))?$/i.exec(L))) {
        const word = k[1];
        sc = { n: k[2] ? +k[2] : scenes.length + 1, word, title: (k[3] || '').trim(), hint: '', line: i, cuts: [] };
        scenes.push(sc); cut = null; field = ''; novelBody = true;
        continue;
      }
      if (/^#{1,2}\s/.test(L)) { sc = null; cut = null; continue; } // 씬 밖의 다른 제목(마스터 꼴 등)
      if (!sc) continue;
      if ((k = /^###\s+#(\d+)-(\d+)\s*$/.exec(L))) { cut = { n: +k[1], m: +k[2], hint: '', line: i }; sc.cuts.push(cut); field = ''; novelBody = false; continue; }
      if (/^###\s/.test(L)) { cut = null; field = ''; novelBody = false; continue; } // 소설의 ### 메모 등
      if ((k = /^####\s+(.*)$/.exec(L))) { field = k[1].trim().toLowerCase(); continue; }
      if (!L.trim() || /^<!--.*-->\s*$/.test(L)) continue;
      if (cut && !cut.hint && (field === '장면' || field === 'scene')) cut.hint = normHint(L);
      else if (!cut && novelBody && !sc.hint) sc.hint = normHint(L);
    }
    const novel = String(fm.medium || '').toLowerCase() === 'novel' || (scenes.length > 0 && scenes.every(s => !s.cuts.length) && scenes.some(s => s.word === '장면'));
    if (!novel) for (const s of scenes) s.hint = normHint(s.title); // 웹툰 씬의 hint = 장소·시간, 소설 장면은 첫 문단
    return { novel, scenes };
  }
  // 마스터의 부 목록 → [{ n, title, hint }] (## 복선 제외). master: 마스터 글 또는 NadoMaster.parse 결과({ parts })
  function partsOf(master) {
    let titles;
    if (typeof master === 'string') titles = master.replace(/\r\n?/g, '\n').split('\n').map(l => /^##[ \t]+(.*?)\s*$/.exec(l)).filter(Boolean).map(m => m[1]).filter(x => !/^(복선|foreshadow)/i.test(x));
    else titles = ((master && master.parts) || []).map(p => p.title || '');
    return titles.map((title, i) => ({ n: i + 1, title, hint: normHint(title) }));
  }
  // 그 대상의 hint. 부는 마스터(글·읽은 것), 씬·컷은 화 파일(글·outline)
  function hintOf(epText, to) {
    if (!to || to.kind === 'ep' || to.kind === 'work') return '';
    if (to.kind === 'part') { const p = partsOf(epText)[to.n - 1]; return p ? p.hint : ''; }
    const o = typeof epText === 'string' ? outline(epText) : epText;
    const sc = o.scenes.find(s => s.n === to.n);
    if (to.kind === 'scene') return sc ? sc.hint : '';
    const c = sc && sc.cuts.find(x => x.m === to.m) || o.scenes.flatMap(s => s.cuts).find(x => x.n === to.n && x.m === to.m);
    return c ? c.hint : '';
  }
  // 화 파일 안에서 대상 찾기 → { kind, n, m, status: ok | moved | changed | missing }
  // 부 메모는 epText 자리에 마스터(글·읽은 것)를 준다. 부를 못 찾으면 작품 전체 메모로
  function locate(memo, epText) {
    const to = memo.to;
    if (to.kind === 'ep' || to.kind === 'work') return { kind: to.kind, n: 0, m: 0, status: 'ok' };
    const hint = normHint(memo.hint);
    const same = h => !!hint && !!h && (h === hint || h.startsWith(hint) || hint.startsWith(h));
    if (to.kind === 'part') {
      const ps = partsOf(epText), p = ps[to.n - 1];
      if (p && (!hint || same(p.hint))) return { kind: 'part', n: p.n, m: 0, status: 'ok' };
      const hit = hint && ps.find(x => same(x.hint));
      if (hit) return { kind: 'part', n: hit.n, m: 0, status: 'moved' };
      if (p) return { kind: 'part', n: p.n, m: 0, status: 'changed' };
      return { kind: 'work', n: 0, m: 0, status: 'missing' };
    }
    const o = typeof epText === 'string' ? outline(epText) : epText;
    if (to.kind === 'cut') {
      const all = o.scenes.flatMap(s => s.cuts);
      const c = all.find(x => x.n === to.n && x.m === to.m);
      if (c && (!hint || same(c.hint))) return { kind: 'cut', n: c.n, m: c.m, status: 'ok' };
      const hit = hint && all.find(x => same(x.hint));
      if (hit) return { kind: 'cut', n: hit.n, m: hit.m, status: 'moved' };
      if (c) return { kind: 'cut', n: c.n, m: c.m, status: 'changed' };
      return { kind: 'ep', n: 0, m: 0, status: 'missing' };
    }
    const hs = s => s.hint;
    const s = o.scenes.find(x => x.n === to.n);
    if (s && (!hint || same(hs(s)))) return { kind: 'scene', n: s.n, m: 0, status: 'ok' };
    const hit = hint && o.scenes.find(x => same(hs(x)));
    if (hit) return { kind: 'scene', n: hit.n, m: 0, status: 'moved' };
    if (s) return { kind: 'scene', n: s.n, m: 0, status: 'changed' };
    return { kind: 'ep', n: 0, m: 0, status: 'missing' };
  }

  /* ---------- 매체 판 파일 (nado-pc 37bdd66) ---------- */
  // 같은 화의 소설·영상 판은 같은 폴더의 꼬리 파일: 작품_1화_소설.ndc(영어 _novel), 작품_1화_영상.ndc(_video). 마스터는 하나, 판은 차례에 넣지 않는다
  const VARIANT_RE = /^(.+)_(소설|novel|영상|video)\.ndc$/i;
  const VARIANT_TAIL = { novel: { ko: '_소설', en: '_novel' }, video: { ko: '_영상', en: '_video' } };
  const VARIANT_NAME = { novel: { ko: '소설 판', en: '(novel)' }, video: { ko: '영상 판', en: '(video)' } };
  // → { base: '작품_1화.ndc', medium: 'novel'|'video' } | null
  function variantOf(f) {
    const m = VARIANT_RE.exec(String(f || ''));
    return m ? { base: m[1] + '.ndc', medium: /^(소설|novel)$/i.test(m[2]) ? 'novel' : 'video' } : null;
  }
  // 화 파일의 판 파일들 (files: 작품 폴더의 경로들) → [{ file, medium }]
  function variantsOf(epFile, files) {
    const base = String(epFile).replace(/\.ndc$/i, ''), set = new Set(files || []), out = [];
    for (const medium of ['novel', 'video']) for (const L of ['ko', 'en']) { const f = base + VARIANT_TAIL[medium][L] + '.ndc'; if (set.has(f) && !out.some(x => x.file === f)) out.push({ file: f, medium }); }
    return out;
  }

  /* ---------- 보이는 제목 ---------- */
  // eps: NadoMaster.episodes(resolveFiles(parse(마스터), 파일들)) — 차례(order)·제목(title)·파일(file)
  // → '1화 · 씬 2 · #2-3' / '1화 · 장면 2' / 영어 'Ep 1 · Scene 2 · #2-3'. 마스터에 없는 화는 파일 이름
  // 부: o.parts(마스터의 부)가 있으면 그 제목('1부 · 시작'), 없으면 '1부'. 작품 전체: '작품 전체'
  // 매체 판(같은 폴더의 꼬리 파일 작품_1화_소설.ndc·_영상.ndc): '1화 소설 판' (마스터 차례에는 없고 원래 화를 따른다)
  function title(to, eps, lang = 'ko', o = { novel: !!to.novel }) {
    const en = lang === 'en';
    if (to.kind === 'work') return en ? 'Whole work' : '작품 전체';
    if (to.kind === 'part') { const p = o && o.parts && o.parts[to.n - 1]; return (p && p.title) || (en ? `Part ${to.n}` : `${to.n}부`); }
    const v = variantOf(to.file);
    const e = (eps || []).find(x => x.file === (v ? v.base : to.file));
    let ep = e ? (en ? `Ep ${e.order}` : `${e.order}화`) : String(v ? v.base : to.file).replace(/\.ndc$/i, '');
    if (v) ep += ' ' + VARIANT_NAME[v.medium][en ? 'en' : 'ko'];
    if (v && v.medium === 'novel') o = Object.assign({}, o, { novel: true });
    const parts = [ep];
    if (to.kind === 'scene' || to.kind === 'cut') parts.push(en ? `Scene ${to.n}` : `${o.novel ? '장면' : '씬'} ${to.n}`);
    if (to.kind === 'cut') parts.push(`#${to.n}-${to.m}`);
    return parts.join(' · ');
  }

  return { DIR, APPLIED, DONE, HINT_LEN, isMemoPath, isMasterFile, partsOf, variantOf, variantsOf, VARIANT_NAME, normHint, parseTo, formatTo, parse, serialize, stamp, fileName, appliedPath, outline, hintOf, locate, title };
});
