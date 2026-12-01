/*
  나도콘티 마스터 파일(_마스터.ndc) 공용 엔진 — 규격: NDC-SPEC.md 3절 (v0.3)
  - 마스터 읽기·쓰기, 화 순서 바꾸기(복선 번호도 따라감), 화 파일 찾기, 예전 구성.md 바꾸기
  - 백업 이름 만들기(시각_바꾼내용_마스터.ndc), 바뀐 점 말하기, 백업 솎아 내기(최근 50개 + 30일은 하루 1개 + 그 뒤는 한 달 1개)
  - 브라우저(나도보드)와 Node(커넥터·데스크톱·시험)에서 함께 쓴다. 의존성 없음. 디스크는 만지지 않는다(순수 함수).
  - 만든 사람: 나도콘티 개발자 (Atrnova). MIT License
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NadoMaster = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const VERSION = '0.3';
  const MASTER_FILES = ['_마스터.ndc', '_master.ndc'];
  const LEGACY_FILES = ['구성.md', 'outline.md'];
  const BACKUP_DIR = '.nado-backup';
  const KEEP_RECENT = 50, DAILY_DAYS = 30;
  const DAY = 86400000;

  const L = {
    ko: { part: '부', fs: '복선', sum: '요약', hook: '끝 훅', when: '때', file: '파일', ep: n => `${n}화`, master: '마스터',
      comment: '<!-- 나도콘티 마스터: 먼저 읽기. 화 순서 = 이 차례. ## 부 > ### 화(요약, 끝 훅, 때, 파일) > ## 복선 -->' },
    en: { part: 'Part', fs: 'Foreshadowing', sum: 'Summary', hook: 'Hook', when: 'When', file: 'File', ep: n => `${n}`, master: 'master',
      comment: '<!-- NadoConti master: read first. Episode order = this order. ## Part > ### Episode (summary, hook, when, file) > ## Foreshadowing -->' },
  };

  /* ---------- 읽기 ---------- */
  function frontMatter(text) {
    const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text || '');
    const fm = {};
    if (m) for (const line of m[1].split(/\r?\n/)) { const k = /^([\w-]+):\s*(.*)$/.exec(line); if (k) fm[k[1]] = k[2].replace(/^"(.*)"$/, '$1').trim(); }
    return { fm, body: m ? (text || '').slice(m[0].length) : String(text || '').replace(/^﻿/, '') };
  }
  const isMasterName = n => MASTER_FILES.includes(n);
  const isLegacyName = n => LEGACY_FILES.includes(n);
  // 마스터(또는 예전 구성.md) 텍스트 → { title, lang, format, parts:[{title, summary, eps:[{no,title,summary,hook,when,file,extra}]}], foreshadow:[] }
  function parse(text) {
    const { fm, body } = frontMatter(text);
    const out = { title: fm.title || '', lang: fm.lang === 'en' ? 'en' : (fm.lang === 'ko' ? 'ko' : ''), format: fm.format || '', version: fm.version || '', parts: [], foreshadow: [] };
    let part = null, ep = null, inFs = false;
    for (const line of body.replace(/\r\n?/g, '\n').split('\n')) {
      let m;
      if (/^<!--.*-->\s*$/.test(line)) continue;
      if ((m = /^##[ \t]+(.*?)\s*$/.exec(line))) {
        ep = null; inFs = /^(복선|foreshadow)/i.test(m[1]);
        if (!inFs) { part = { title: m[1], summary: '', eps: [] }; out.parts.push(part); }
        continue;
      }
      if ((m = /^###[ \t]+(?:ep\.?\s*|episode\s*)?(\d+)\s*(?:화)?\s*[·:\-–.]?\s*(.*?)\s*$/i.exec(line))) {
        if (!part) { part = { title: '', summary: '', eps: [] }; out.parts.push(part); }
        inFs = false; ep = { no: +m[1], title: m[2], summary: '', hook: '', when: '', file: '', extra: [] }; part.eps.push(ep); continue;
      }
      if (inFs) { if (/^\s*[-*]\s+/.test(line)) out.foreshadow.push(line.replace(/^\s*[-*]\s+/, '').trim()); continue; }
      if (ep) {
        if ((m = /^\s*[-*]\s*(요약|summary)\s*[:：]\s*(.*)$/i.exec(line))) ep.summary = m[2].trim();
        else if ((m = /^\s*[-*]\s*(끝 훅|끝훅|훅|hook|ending hook)\s*[:：]\s*(.*)$/i.exec(line))) ep.hook = m[2].trim();
        else if ((m = /^\s*[-*]\s*(때|when)\s*[:：]\s*(.*)$/i.exec(line))) ep.when = m[2].trim();
        else if ((m = /^\s*[-*]\s*(파일|file)\s*[:：]\s*(.*)$/i.exec(line))) ep.file = m[2].trim();
        else if (line.trim() && !ep.summary) ep.summary = line.replace(/^\s*[-*]\s*/, '').trim();
        else if (line.trim()) ep.extra.push(line);
        continue;
      }
      if (part && line.trim() && !/^#/.test(line)) part.summary += (part.summary ? '\n' : '') + line.trim();
    }
    return out;
  }
  // 독자가 읽는 차례대로 화 목록 (no = 보이는 화 번호 = 차례에서 계산)
  function episodes(m) {
    const out = [];
    m.parts.forEach((p, pi) => p.eps.forEach(e => out.push(Object.assign({}, e, { order: out.length + 1, part: pi, label: e.no }))));
    return out;
  }
  // 화 파일 이름의 번호 (나도웹툰_3화.ndc → 3, x_ep3.ndc → 3)
  function fileNo(f) { const m = /_(?:(\d+)화|ep(\d+))\.ndc$/i.exec(f || ''); return m ? +(m[1] || m[2]) : 0; }
  // - 파일: 이 없는 화는 폴더의 *_N화.ndc (N = 제목의 번호) 로 찾는다. 다른 화가 - 파일: 로 이미 가리킨 파일은 빼고.
  // files: 작품 폴더의 .ndc 이름들
  function resolveFiles(m, files) {
    const all = m.parts.flatMap(p => p.eps);
    const claimed = new Set(all.map(e => e.file).filter(Boolean));
    const ndc = (files || []).filter(f => /\.ndc$/i.test(f) && !isMasterName(f) && !claimed.has(f));
    for (const e of all) {
      if (e.file) continue;
      const hit = ndc.find(f => fileNo(f) === e.no);
      if (hit) { e.file = hit; claimed.add(hit); ndc.splice(ndc.indexOf(hit), 1); }
    }
    return m;
  }
  // 새 화 파일 이름에 쓸 번호: 폴더에 없는 번호 (차례 번호가 비어 있으면 그것, 아니면 가장 큰 번호 + 1)
  function freeFileNo(files, want) {
    const used = new Set((files || []).map(fileNo).filter(Boolean));
    if (want && !used.has(want)) return want;
    return Math.max(0, ...used) + 1;
  }

  /* ---------- 쓰기 ---------- */
  function yamlVal(v) { v = String(v == null ? '' : v); return /^[\s"'#&*!|>%@`{[\-?:]|[:#]\s|\s$/.test(v) ? JSON.stringify(v) : v; }
  // 화 번호는 차례대로 다시 매긴다. - 파일: 은 파일 이름의 번호가 차례와 다를 때만 쓴다 (토큰 최소)
  function serialize(m, opt) {
    opt = opt || {};
    const lang = opt.lang || m.lang || 'ko', w = L[lang] || L.ko;
    const out = ['---', `format: ndc-master`, `version: ${VERSION}`, `title: ${yamlVal(m.title)}`, `lang: ${lang}`, '---', '', w.comment];
    let n = 0;
    for (const p of m.parts) {
      if (p.title || n === 0 && !m.parts[0].title && p.eps.length) {
        if (p.title) { out.push('', `## ${p.title}`); if (p.summary) out.push(...p.summary.split('\n')); }
      }
      for (const e of p.eps) {
        n++;
        out.push('', `### ${w.ep(n)}${e.title ? ' · ' + e.title : ''}`);
        if (e.summary) out.push(`- ${w.sum}: ${e.summary}`);
        if (e.hook) out.push(`- ${w.hook}: ${e.hook}`);
        if (e.when) out.push(`- ${w.when}: ${e.when}`);
        if (e.file && fileNo(e.file) !== n) out.push(`- ${w.file}: ${e.file}`);
        for (const x of e.extra || []) out.push(x);
      }
    }
    if (m.foreshadow.length) out.push('', `## ${w.fs}`, ...m.foreshadow.map(f => '- ' + f));
    return out.join('\n') + '\n';
  }
  const fileNameFor = lang => (lang === 'en' ? '_master.ndc' : '_마스터.ndc');
  // 예전 구성.md → 마스터. files 를 주면 화 파일 이름을 찾아 둔다 (순서를 바꿔도 파일이 따라가게)
  function fromLegacy(text, files) {
    const m = resolveFiles(parse(text), files);
    if (!m.lang) m.lang = /^##\s+Part\b/m.test(text) ? 'en' : 'ko';
    return { name: fileNameFor(m.lang), text: serialize(m) };
  }

  /* ---------- 순서 바꾸기 ---------- */
  function clone(m) { return JSON.parse(JSON.stringify(m)); }
  // 복선의 화 번호를 새 차례로 (map: 옛 번호 → 새 번호)
  function renumberLine(line, map) {
    const f = n => (map[n] != null ? map[n] : n);
    if (/\d+화/.test(line)) return line.replace(/(\d+)화/g, (_, n) => f(+n) + '화');
    return line.replace(/^(?:ep\.?\s*)?(\d+)(?=\s*:)/i, (_, n) => String(f(+n)))
      .replace(/(:\s*)((?:(?:ep\.?\s*)?\d+\s*,?\s*)+)$/i, (s, a, list) => a + list.replace(/\d+/g, n => f(+n)));
  }
  // from 화를 to 번째 자리로 (둘 다 보이는 화 번호, 1부터). 앞으로 옮기면 to 화의 앞, 뒤로 옮기면 to 화의 뒤.
  // files(작품 폴더의 .ndc 이름들)를 꼭 넘긴다: 이미 있는 화 파일을 찾아 - 파일: 로 따라가게 한다
  // toPart: 넣을 부(0부터). 없으면 옆에 선 화(앞으로면 바로 뒤 화, 뒤로면 바로 앞 화)의 부. 목차 나무에서 끌어 놓을 땐 놓은 부를 넘긴다
  function moveEpisode(m, from, to, files, toPart) {
    m = resolveFiles(clone(m), files);
    const flat = [];
    m.parts.forEach((p, pi) => p.eps.forEach(e => flat.push({ e, pi })));
    const n = flat.length;
    if (!(from >= 1 && from <= n && to >= 1 && to <= n)) throw new Error('화 번호가 범위 밖이에요');
    if (from === to) return m;
    flat.forEach((x, i) => { x.old = i + 1; });
    const [mv] = flat.splice(from - 1, 1);
    const anchor = flat[to - 1 - (to > from ? 1 : 0)];   // 앞으로: 지금 to 화의 앞 / 뒤로: to 화(옮긴 뒤 to-1 자리)의 뒤
    const pi = toPart != null && m.parts[toPart] ? toPart : (anchor ? anchor.pi : mv.pi);
    flat.splice(to - 1, 0, Object.assign(mv, { pi }));
    for (const p of m.parts) p.eps = [];
    const map = {};
    flat.forEach((x, i) => { map[x.old] = i + 1; m.parts[x.pi].eps.push(x.e); });
    // 파일이 아직 없는 화(펼치기 전)는 새 번호로 펼치면 된다. 이미 있는 화는 - 파일: 로 따라간다
    flat.forEach(x => { x.e.no = map[x.old]; });
    m.foreshadow = m.foreshadow.map(f => renumberLine(f, map));
    return m;
  }

  /* ---------- 바뀐 점 ---------- */
  // 두 마스터의 화를 짝짓는다: 1) 같은 화 파일 2) 같은 제목 3) 같은 요약 4) 같은 번호(*_N화.ndc)
  const fileKey = e => (e.file ? (fileNo(e.file) ? 'n:' + fileNo(e.file) : 'f:' + e.file) : 'n:' + e.no);
  function pair(ea, eb) {
    const map = new Map(), used = new Set();
    const realFile = e => (e.file ? 'f:' + e.file : '');
    for (const by of [realFile, e => 't:' + e.title, e => 's:' + e.summary, fileKey])
      for (const a of ea) {
        if (map.has(a)) continue;
        const b = eb.find(x => !used.has(x) && by(x) === by(a) && by(a).length > 2);
        if (b) { map.set(a, b); used.add(b); }
      }
    return map;
  }
  // 사람이 읽는 차이 목록 (되돌리기 전에 보여 줌): a = 예전, b = 새것
  // files 를 주면 화 파일을 찾아 더 정확히 짝짓는다
  function diff(aText, bText, lang, files) {
    const a = resolveFiles(typeof aText === 'string' ? parse(aText) : clone(aText), files), b = resolveFiles(typeof bText === 'string' ? parse(bText) : clone(bText), files);
    const en = (lang || b.lang || a.lang) === 'en';
    const ea = episodes(a), eb = episodes(b), out = [];
    const ab = pair(ea, eb), matchedB = new Set(ab.values());
    const ep = n => (en ? `ep${n}` : `${n}화`);
    for (const e of eb) if (!matchedB.has(e)) out.push({ kind: 'add', no: e.order, text: en ? `${ep(e.order)} added: ${e.title}` : `${ep(e.order)} 추가: ${e.title}` });
    for (const e of ea) if (!ab.has(e)) out.push({ kind: 'del', no: e.order, text: en ? `${ep(e.order)} removed: ${e.title}` : `${ep(e.order)} 삭제: ${e.title}` });
    // 짝이 있는 화들의 차례가 바뀌었나
    const common = ea.filter(e => ab.has(e)), commonB = eb.filter(e => matchedB.has(e));
    const same = (xs, ys) => xs.length === ys.length && xs.every((x, i) => ab.get(x) === ys[i]);
    if (!same(common, commonB)) {
      const moved = common.find(k => same(common.filter(x => x !== k), commonB.filter(y => y !== ab.get(k))));
      if (moved) {
        const q = moved.order, p = ab.get(moved).order, ref = ea[p - 1]; // 앞으로면 그 화의 앞, 뒤로면 그 화의 뒤에 섰다
        out.push({ kind: 'move', from: q, to: p, text: en ? `ep${q} moved ${p < q ? 'before' : 'after'} ep${ref.order}` : `${q}화를 ${ref.order}화 ${p < q ? '앞으로' : '뒤로'}` });
      } else out.push({ kind: 'order', text: en ? 'episode order changed' : '화 순서 바뀜' });
    }
    const F = en ? { title: 'title', summary: 'summary', hook: 'hook', when: 'when' } : { title: '제목', summary: '요약', hook: '끝 훅', when: '때' };
    for (const o of ea) {
      const e = ab.get(o);
      if (!e) continue;
      const ch = Object.keys(F).filter(f => (o[f] || '') !== (e[f] || ''));
      if (ch.length) out.push({ kind: 'edit', no: e.order, fields: ch, text: `${ep(e.order)} ${ch.map(f => F[f]).join('·')}${en ? ' edited' : ' 고침'}` });
    }
    const pa = a.parts.map(p => p.title + '\n' + p.summary).join('\n'), pb = b.parts.map(p => p.title + '\n' + p.summary).join('\n');
    if (pa !== pb) out.push({ kind: 'parts', text: en ? 'parts edited' : '부 고침' });
    if (a.foreshadow.join('\n') !== b.foreshadow.join('\n') && !out.some(x => x.kind === 'move'))
      out.push({ kind: 'fs', text: en ? 'foreshadowing edited' : '복선 고침' });
    if (a.title !== b.title) out.push({ kind: 'title', text: en ? 'title edited' : '작품 제목 고침' });
    return out;
  }
  // 백업 이름에 넣을 짧은 말 (예: 3화를-1화-앞으로)
  function describeChange(oldText, newText, lang, files) {
    const d = diff(oldText, newText, lang, files);
    if (!d.length) return '';
    const s = d[0].text + (d.length > 1 ? (lang === 'en' ? ` +${d.length - 1}` : ` 외 ${d.length - 1}`) : '');
    return safeNote(s);
  }
  function safeNote(s) { return String(s || '').replace(/[\\/:*?"<>|_\r\n\t]+/g, '-').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40); }

  /* ---------- 백업 이름 ---------- */
  const pad = n => String(n).padStart(2, '0');
  function stamp(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`; }
  // 원래 파일 이름 → 백업 이름. 마스터는 시각_바꾼내용_마스터.ndc, 화 파일은 시각_파일이름 (바꾼내용을 주면 시각_바꾼내용_파일이름)
  // taken: 이미 있는 이름인지 묻는 함수 (같은 분에 또 저장하면 시각 뒤에 -2, -3)
  function backupName(file, note, now, taken) {
    now = now || new Date();
    const flat = String(file).split(/[\\/]+/).join('_');
    const tail = isMasterName(flat) ? (flat === '_master.ndc' ? 'master.ndc' : '마스터.ndc') : flat;
    const n = safeNote(note);
    let k = 1, name;
    do { name = `${stamp(now)}${k > 1 ? '-' + k : ''}_${n ? n + '_' : ''}${tail}`; k++; } while (taken && taken(name));
    return name;
  }
  // 백업 이름 → { time(ms), note, target(원래 파일 이름) }. 예전 이름(20261201-143200_x, 2026-12-01T14-32-00-000Z_x)도 읽는다
  function parseBackupName(name) {
    let m, time = 0, rest = '';
    if ((m = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})(?:-(\d+))?_(.+)$/.exec(name))) { time = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], 0, +(m[6] || 1) - 1).getTime(); rest = m[7]; }
    else if ((m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})_(?:(\d+)_)?(.+)$/.exec(name))) { time = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6], +(m[7] || 1) - 1).getTime(); rest = m[8]; }
    else if ((m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z_(.+)$/.exec(name))) { time = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7]); rest = m[8]; }
    else return null;
    let note = '', target = rest;
    const mm = /^(?:(.*)_)?(마스터|master)\.ndc$/.exec(rest);
    if (mm) { note = mm[1] || ''; target = mm[2] === 'master' ? '_master.ndc' : '_마스터.ndc'; }
    return { name, time, note, target };
  }
  // 한 파일의 백업 목록 (새것부터). names: .nado-backup 안의 이름들. 마스터는 두 언어 이름을 함께 본다
  function listBackups(names, target) {
    const want = isMasterName(target) ? MASTER_FILES : [target];
    return (names || []).map(parseBackupName).filter(b => b && want.includes(b.target)).sort((a, b) => b.time - a.time || (b.name > a.name ? 1 : -1));
  }
  // 솎아 낼 이름들: 파일마다 최근 50개는 모두, 그보다 오래된 것은 30일 안이면 하루에 1개, 그 뒤로는 한 달에 1개(가장 새것)만 남긴다
  // 이름을 못 읽는 파일은 건드리지 않는다
  function prune(names, now, opt) {
    opt = opt || {};
    const keep = opt.keep || KEEP_RECENT, days = opt.days || DAILY_DAYS;
    now = (now instanceof Date ? now : new Date(now || Date.now())).getTime();
    const groups = {};
    for (const n of names || []) { const b = parseBackupName(n); if (b) (groups[isMasterName(b.target) ? '\0master' : b.target] = groups[isMasterName(b.target) ? '\0master' : b.target] || []).push(b); }
    const del = [];
    for (const list of Object.values(groups)) {
      list.sort((a, b) => b.time - a.time || (b.name > a.name ? 1 : -1));
      const seen = new Set();
      list.forEach((b, i) => {
        if (i < keep) return;
        const d = new Date(b.time);
        const slot = now - b.time <= days * DAY ? `d${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : `m${d.getFullYear()}-${d.getMonth()}`;
        if (seen.has(slot)) del.push(b.name); else seen.add(slot);
      });
    }
    return del;
  }

  return { VERSION, MASTER_FILES, LEGACY_FILES, BACKUP_DIR, KEEP_RECENT, DAILY_DAYS, isMasterName, isLegacyName, frontMatter, parse, episodes, fileNo, resolveFiles, freeFileNo, serialize, fileNameFor, fromLegacy, moveEpisode, renumberLine, diff, describeChange, safeNote, stamp, backupName, parseBackupName, listBackups, prune };
});
