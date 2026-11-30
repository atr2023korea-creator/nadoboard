// 레퍼런스 분류기: 보관함(library.json)의 자유 낱말을 분류 기준(taxonomy.js) 값으로 모으고,
// 사람이 확인한 결과를 편집기·아티팩트 db 가 읽는 형식 그대로 내보낸다.
// - 보관함 원본은 읽기만 한다. 바꿀 때(export --apply)는 먼저 library.backup-<시각>.json 으로 백업한다
// - 작업 파일은 <보관함>/sort/ 에: proposals.json(제안), review.json(사람이 고친 것)
'use strict';
const fs = require('fs');
const path = require('path');
const T = require('./taxonomy');

const ROOT = path.join(__dirname, '..', '..');
const refsDir = (env = process.env) => env.NADO_REFS_DIR || path.join(ROOT, 'refs');
const paths = dir => ({ lib: path.join(dir, 'library.json'), work: path.join(dir, 'sort'), proposals: path.join(dir, 'sort', 'proposals.json'), review: path.join(dir, 'sort', 'review.json'), thumbs: path.join(dir, 'thumbs') });
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^﻿/, '')); } catch { return d; } };
const writeJson = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); const tmp = f + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(v, null, 1)); fs.renameSync(tmp, f); };
function readLibrary(dir) {
  const raw = readJson(paths(dir).lib, null);
  if (!raw) throw new Error('보관함(library.json)을 읽지 못했어요: ' + paths(dir).lib);
  return { raw, items: Array.isArray(raw) ? raw : Array.isArray(raw.items) ? raw.items : [] };
}

const KEYS = T.FACETS.map(f => f.key);
const OLD_KEYS = ['style', 'pose', 'expression', 'camera', 'place', 'time', 'costume', 'props', 'lighting']; // time: 새 수집기부터
const MEDIA = ['webtoon', 'comic', 'anime', 'live', 'short'];
const MEDIUM_ALIAS = { shortform: 'short' };
const IDX = T.buildIndex();

// 낱말 하나 → 기준 값. 같은 분야에서 먼저 찾고, 없으면 다른 분야(잘못 들어간 것 옮기기)
function lookup(word, facet) {
  const hits = IDX.get(T.norm(word)) || [];
  return hits.find(h => h.facet === facet) || hits[0] || null;
}
// 글 안에서 같은 뜻 낱말 찾기 (낱말 경계가 없는 한국어라 3글자 이상 낱말만, 잘못 걸림을 줄이려고)
function scanText(text, only) {
  const t = T.norm(text), out = [];
  if (!t) return out;
  for (const [w, hits] of IDX) if (w.length >= 3 && t.includes(w)) for (const h of hits) if (!only || only.includes(h.facet)) out.push(h);
  return out;
}

function guessRating(item, picked) {
  const g = item.genres || [], has = (f, k) => (picked[f] || []).includes(k);
  if (has('costume', 'bare')) return '15';
  if (['horror', 'psycho', 'noir', 'thriller', 'survival'].some(k => g.includes(k)) || has('expression', 'mad')) return '15';
  if (has('props', 'gun') || has('pose', 'aim') || has('pose', 'slash') || ['action', 'sword', 'martial', 'fist', 'gun'].some(k => g.includes(k))) return '12';
  return 'all';
}

// 보관함 항목 하나 → 제안 { id, facets: {분야: [값 키]}, free: {분야: [목록 밖 낱말]}, rating, conf(0~1), notes: [] }
function propose(item) {
  const picked = Object.fromEntries(KEYS.map(k => [k, []])), free = {}, notes = [];
  const put = (f, k) => { if (!picked[f].includes(k)) picked[f].push(k); };
  const old = item.facets && typeof item.facets === 'object' ? item.facets : null;
  let total = 0, mapped = 0, moved = 0;
  if (old) for (const f of OLD_KEYS) for (const w of Array.isArray(old[f]) ? old[f] : []) {
    if (typeof w !== 'string' || !w.trim()) continue;
    total++;
    const h = lookup(w, f);
    if (h) { mapped++; if (h.facet !== f) moved++; put(h.facet, h.key); continue; }
    if (T.facetOf(f).open) { (free[f] = free[f] || []).push(w.trim().slice(0, 20)); mapped += 0.5; } else notes.push(`목록 밖: ${w}`);
  }
  // 시간·날씨(새 분야)와 분야가 없던 항목: 낱말 표(tags·분위기·연출 이름)에서 정확히 같은 것 + 제목·그림체 요약에서 긴 낱말
  const words = [...(item.tags || []), ...(item.mood || []), ...(item.directing || []).map(d => d && d.name)].filter(w => typeof w === 'string');
  const want = old ? ['time'] : KEYS;
  for (const w of words) { const h = lookup(w); if (h && want.includes(h.facet)) put(h.facet, h.key); }
  for (const h of scanText([item.title, item.style && item.style.summary, ...(item.directing || []).map(d => d && d.name)].join(' '), want)) put(h.facet, h.key);
  // 단색 배경이면 시간·날씨는 보이지 않는다
  if (picked.place.length === 1 && picked.place[0] === 'plain') picked.time = [];
  for (const f of T.FACETS) {
    picked[f.key] = T.limitGroups(f, picked[f.key]);
    if (picked[f.key].length > f.max) { notes.push(`${f.ko} ${picked[f.key].length}개 → ${f.max}개로 줄임`); picked[f.key] = picked[f.key].slice(0, f.max); }
    if (free[f.key]) free[f.key] = [...new Set(free[f.key])].slice(0, Math.max(0, f.max - picked[f.key].length));
  }
  const medium = [...new Set((old && Array.isArray(old.medium) ? old.medium : []).map(m => MEDIUM_ALIAS[m] || m).filter(m => MEDIA.includes(m)))].slice(0, 2);
  // 새 수집기는 등급을 함께 받는다 (없으면 추정)
  const rating = T.RATINGS.some(x => x[0] === item.rating) ? item.rating : guessRating(item, picked);
  // 확신: 예전 낱말이 기준에 얼마나 들어맞았나. 그림(미리보기)이 없으면 눈으로 확인할 수 없어 낮게
  let conf = old ? (total ? mapped / total : 0.3) : 0.2;
  if (moved) conf -= Math.min(0.15, moved * 0.03);
  if (!item.thumb) conf = Math.min(conf, 0.35), notes.push('미리보기 없음: 글로만 추정');
  if (!old) notes.push('분야 없음: 제목·태그로 추정');
  if (!item.audience) conf -= 0.1, notes.push('독자층 비어 있음');
  if (!medium.length) conf -= 0.1, notes.push('매체 비어 있음');
  if (rating !== 'all' && rating !== item.rating) conf -= 0.05;
  return { id: item.id, medium, facets: picked, free, rating, conf: Math.max(0, Math.round(conf * 100) / 100), from: 'map', notes };
}

function proposeAll(items) { return Object.fromEntries(items.filter(x => x && x.id).map(x => [x.id, propose(x)])); }

// 사람이 고친 것(review) 이 제안보다 먼저. review[id] = { medium, facets, free, rating, genres, audience, ok: true, at }
function decide(item, prop, rev) {
  const r = rev || {}, p = prop || propose(item);
  return {
    medium: r.medium || p.medium, facets: Object.fromEntries(T.FACETS.map(f => [f.key, T.limitGroups(f, ((r.facets || p.facets) || {})[f.key] || [])])), free: r.free || p.free, rating: r.rating || p.rating,
    genres: r.genres || (item.genres && item.genres.length ? item.genres : p.genres || []),
    audience: r.audience != null ? r.audience : item.audience || p.audience || '',
  };
}

// 내보내기: 편집기·데스크톱판·아티팩트 db 가 읽는 형식 그대로 (facets 는 분야별 한국어 낱말 배열, medium 은 매체 키)
function exportItem(item, d) {
  const facets = {};
  if (d.medium.length) facets.medium = d.medium;
  for (const f of T.FACETS) {
    const ko = (d.facets[f.key] || []).map(k => (T.valueOf(f.key, k) || [])[1]).filter(Boolean);
    const all = [...new Set([...ko, ...((d.free || {})[f.key] || [])])].slice(0, f.max);
    if (all.length) facets[f.key] = all;
  }
  const out = { ...item, genres: d.genres, facets, rating: d.rating };
  if (d.audience) out.audience = d.audience; else delete out.audience;
  return out;
}
function exportLibrary(raw, items, props, review) {
  const list = items.map(x => (x && x.id ? exportItem(x, decide(x, props[x.id], review[x.id])) : x));
  return Array.isArray(raw) ? list : { ...raw, items: list, sorted: new Date().toISOString().slice(0, 10) };
}
// 아티팩트 db refs 문서: 글만 (출처 주소는 남기고, 내 파일 이름·원본 그림 주소는 뺀다). thumb 는 아티팩트 세션이 assets 주소로 넣는다
function dbDocs(items) {
  return items.filter(x => x && x.id).map(x => {
    const { image, images, thumb, ...rest } = x;
    if (rest.kind === 'file') delete rest.url;
    return { id: x.id, data: rest };
  });
}

// REF-TAXONOMY.md 의 값 표 부분 (문서 앞뒤 설명은 손으로 쓴 것을 그대로 둔다)
function taxonomyTable() {
  const lines = [];
  for (const f of T.FACETS) {
    lines.push(`### ${f.ko} \`${f.key}\` — ${f.en}`, `최대 ${f.max}개. ${f.hint}${f.open ? '. 목록에 없는 낱말도 짧게 남길 수 있음' : ''}`, '', '| 묶음 | 키 | 한국어 | English |', '|---|---|---|---|');
    for (const [g, vals] of f.groups) for (const [k, ko, en] of vals) lines.push(`| ${g} | \`${k}\` | ${ko} | ${en} |`);
    lines.push('');
  }
  lines.push('### 등급 `rating`', '', '| 키 | 한국어 | English |', '|---|---|---|', ...T.RATINGS.map(([k, ko, en]) => `| \`${k}\` | ${ko} | ${en} |`), '');
  return lines.join('\n');
}
const DOC_START = '<!-- 값 표: tools/ref-sort/taxonomy.js 에서 만듦 (node tools/ref-sort/sort.js doc) -->', DOC_END = '<!-- 값 표 끝 -->';
function updateDoc(text) {
  const a = text.indexOf(DOC_START), b = text.indexOf(DOC_END);
  if (a < 0 || b < a) throw new Error('REF-TAXONOMY.md 에 값 표 자리 표시가 없어요');
  return text.slice(0, a + DOC_START.length) + '\n' + taxonomyTable() + text.slice(b);
}

// 편집기 [🔎 추천]용 같은 뜻 낱말 표 { 한국어 이름: [같은 뜻 낱말] } (작게: 띄어쓰기만 다른 것·영어·이름이나 더 짧은 같은 뜻 말을 이미 품은 말·7글자 넘는 말은 뺌. 편집기는 띄어쓰기를 무시하고 찾으므로)
function aliasTable() {
  const out = {};
  for (const f of T.FACETS) for (const [, ko, , ...al] of T.values(f)) {
    const seen = new Set([T.norm(ko)]), list = [];
    for (const w of [...al].sort((x, y) => T.norm(x).length - T.norm(y).length)) { const n = T.norm(w); if ([...seen].some(k => n.includes(k)) || !/[가-힣]/.test(w) || n.length < 2 || n.length > 6) continue; seen.add(n); list.push(w); }
    if (list.length) out[ko] = [...new Set([...(out[ko] || []), ...list])];
  }
  return out;
}

// 지금 분류의 문제점 세기 (REF-TAXONOMY.md 의 표와 sort.js stats)
function stats(items) {
  const out = { items: items.length, noFacets: 0, noThumb: 0, noAudience: 0, words: {}, mapped: 0, total: 0 };
  for (const x of items) {
    if (!x.facets) out.noFacets++;
    if (!x.thumb) out.noThumb++;
    if (!x.audience) out.noAudience++;
    for (const f of OLD_KEYS) for (const w of (x.facets && x.facets[f]) || []) {
      const s = (out.words[f] = out.words[f] || { kinds: new Set(), once: 0, n: 0 }); s.kinds.add(w); s.n++;
      out.total++; if (lookup(w, f)) out.mapped++;
    }
  }
  for (const s of Object.values(out.words)) { s.kinds = s.kinds.size; }
  return out;
}

module.exports = { aliasTable, refsDir, paths, readJson, writeJson, readLibrary, lookup, scanText, propose, proposeAll, decide, exportItem, exportLibrary, dbDocs, taxonomyTable, updateDoc, DOC_START, DOC_END, stats, KEYS, MEDIA };
