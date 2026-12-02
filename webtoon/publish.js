#!/usr/bin/env node
// 나도웹툰 게시: 나도보드 작품 폴더(.ndc) → webtoon/works/<id>/ (정적 호스팅용)
// 실행: node webtoon/publish.js <작품 폴더> [id] [--days 월,목] [--done] [--genre 일상] [--rating all|12|15|19]
//   --rating: 작품 단위 등급(안 주면 작품설정.md 머리말 rating:, 없으면 all). 19는 성인 인증 전까지 독자 목록(catalog.js)·배포에 안 나간다 (adult/운영안.md)
//   예: node webtoon/publish.js samples/나도웹툰 nado-webtoon --days 월,목
//   --days: 연재 요일(홈의 요일 탭), --done: 완결. 안 주면 지난번 게시 값을 그대로 쓴다
//   (게시 정보라서 .ndc 형식에는 넣지 않는다)
// 만드는 것
//   works/<id>/work.json  작품 정보(제목·작가·시놉시스·표지·화 목록)
//   works/<id>/<화>.js    화 하나 (NADO_EP(id, 화, ndc 원문)) — file://로 열어도 읽히게 script로 싣는다
//   works/<id>/assets/    그 화들이 쓰는 그림만 복사
//   works/catalog.js      모든 작품 목록 (NADO_CATALOG({...}))
'use strict';
const fs = require('fs');
const path = require('path');
const M = require('../ndc-master.js');

const HERE = __dirname;
const WORKS = path.join(HERE, 'works');

// 머리말(--- … ---)을 읽는다
function frontMatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const o = {};
  if (m) for (const l of m[1].split(/\r?\n/)) { const i = l.indexOf(':'); if (i > 0) o[l.slice(0, i).trim()] = l.slice(i + 1).trim(); }
  return o;
}

// 작품설정.md에서 시놉시스 (한/영)
function synopsis(text) {
  const m = /^## (?:시놉시스|Synopsis)\s*\r?\n([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(text || '');
  return m ? m[1].trim() : '';
}

// 구성.md에서 화 제목: "### 1화 · 빈 원고" / "### Ep. 1 · Title"
function episodeTitles(text) {
  const o = {};
  for (const m of (text || '').matchAll(/^### (?:(\d+)화|Ep\.?\s*(\d+))\s*[·:-]\s*(.+)$/gm)) o[+(m[1] || m[2])] = m[3].trim();
  return o;
}

// 글 안의 그림 경로 (assets/…)
function images(text) {
  return [...text.matchAll(/!\[[^\]]*\]\((assets\/[^)\s]+)\)/g)].map(m => m[1]);
}
// 표지·썸네일은 그림만 (영상 .mp4·.webm 빼고)
const pics = text => images(text).filter(a => !/\.(mp4|webm)$/i.test(a));

function readIf(p) { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } }

function slug(name) {
  const s = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (s) return s;
  let h = 0; for (const c of name) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return 'w' + h.toString(36);
}

// 요일: 월,화… 또는 mon,tue… → ['mon','thu']
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
function parseDays(str) {
  if (!str) return [];
  return [...new Set(String(str).split(/[\s,·/]+/).map(x => {
    const k = '월화수목금토일'.indexOf(x[0]); if (k >= 0 && x.length <= 3) return DAYS[k];
    const e = x.toLowerCase().slice(0, 3); return DAYS.includes(e) ? e : null;
  }).filter(Boolean))].sort((a, b) => DAYS.indexOf(a) - DAYS.indexOf(b));
}

// 매체 판 (NDC-SPEC 5절): 같은 화의 소설·영상 판은 같은 폴더의 꼬리 파일 작품_1화_소설.ndc · _영상.ndc (영어 _novel · _video)
const TAIL_RE = /_(소설|novel|영상|video)\.ndc$/i;
const tailOf = f => { const m = TAIL_RE.exec(f); return !m ? '' : /소설|novel/i.test(m[1]) ? 'novel' : 'video'; };
const baseOf = f => f.replace(TAIL_RE, '.ndc');

// 작품 폴더 하나 → 웹툰관 작품. 소설 판 꼬리 파일이 있으면 웹소설 작품(<id>-novel)도 함께 게시한다
//   (웹툰 판이 하나도 없고 소설 판만 있으면 그 소설이 <id>). 예전 소설 작품(작품설정 medium: novel, 꼬리 없는 화)은 그대로 웹소설로.
//   영상 판(_영상.ndc)은 웹툰관에 올리지 않는다 (영상편집기·나도컷 영상관 몫)
function publish(src, id, opt = {}) {
  src = path.resolve(src);
  if (!fs.statSync(src).isDirectory()) throw new Error('작품 폴더가 아니에요: ' + src);
  id = id || slug(path.basename(src));
  // 주소 #<id>--<화> 에 쓰이므로 '--'와 claude.ai가 쓰는 이름은 피한다
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || /^(settings|sidebar|customize|upgrade|downloads|comment)$/.test(id)) throw new Error('id는 영어 소문자·숫자와 - 하나씩만: ' + id);
  const setting = readIf(path.join(src, '작품설정.md')) || readIf(path.join(src, 'setting.md'));
  const files = fs.readdirSync(src).filter(f => f.endsWith('.ndc') && !M.isMasterName(f));
  const baseFiles = files.filter(f => !tailOf(f)), novelFiles = files.filter(f => tailOf(f) === 'novel');
  // 마스터(_마스터.ndc)가 있으면 화 순서·제목은 마스터의 차례 (화 파일 이름은 순서를 바꿔도 그대로). 판 파일은 웹툰 판 이름으로 차례를 찾는다
  const masterText = M.MASTER_FILES.map(f => readIf(path.join(src, f))).find(Boolean);
  const order = {};
  let titles;
  if (masterText) {
    titles = {};
    for (const e of M.episodes(M.resolveFiles(M.parse(masterText), [...new Set([...baseFiles, ...novelFiles.map(baseOf)])]))) { titles[e.order] = e.title; if (e.file) order[e.file] = e.order; }
  } else titles = episodeTitles(readIf(path.join(src, '구성.md')) || readIf(path.join(src, 'outline.md')));
  const read = list => {
    const eps = [];
    for (const f of list) {
      const text = fs.readFileSync(path.join(src, f), 'utf8');
      const fm = frontMatter(text);
      const n = masterText ? order[baseOf(f)] : +fm.episode || +(/(\d+)\D*\.ndc$/.exec(baseOf(f)) || [])[1];
      if (n) eps.push({ n, text, fm });
    }
    return eps.sort((a, b) => a.n - b.n);
  };
  const sfm = frontMatter(setting);
  const oldNovel = String(sfm.medium || '').trim() === 'novel';   // 예전 소설 작품: 꼬리 없는 화가 소설
  const baseEps = read(baseFiles), novelEps = read(novelFiles);
  if (!baseEps.length && !novelEps.length) throw new Error('.ndc 화가 없어요: ' + src);
  const make = (wid, eps, novel) => writeWork(src, wid, eps, { novel, setting, sfm, titles, opt });
  let main = baseEps.length ? make(id, baseEps, oldNovel) : null;
  if (novelEps.length) {
    const nw = make(main ? id + '-novel' : id, novelEps, true);
    if (main) { main.pair = nw.id; nw.pair = main.id; saveWork(main); saveWork(nw); }   // 웹툰 ↔ 웹소설 서로 가리키기
    else main = nw;
  }
  writeCatalog();
  return main;
}
const saveWork = w => fs.writeFileSync(path.join(WORKS, w.id, 'work.json'), JSON.stringify(w, null, 1) + '\n');
function writeWork(src, id, eps, { novel, setting, sfm, titles, opt }) {
  const fm1 = eps[0].fm;
  const out = path.join(WORKS, id);
  let before = {}; try { before = JSON.parse(fs.readFileSync(path.join(out, 'work.json'), 'utf8')); } catch {}
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
  const used = new Set();
  // 소설: 작가 메모(### 메모)는 독자에게 내보내지 않는다 (NDC-SPEC 2-1절)
  if (novel) for (const e of eps) e.text = novelPublic(e.text);
  for (const e of eps) {
    images(e.text).forEach(a => used.add(a));
    fs.writeFileSync(path.join(out, e.n + '.js'), `NADO_EP(${JSON.stringify(id)},${e.n},${JSON.stringify(e.text)});\n`);
  }
  const settingImgs = pics(setting);
  // 표지: 1화의 첫 그림, 없으면 작품설정의 첫 그림
  const cover = pics(eps[0].text)[0] || settingImgs[0] || '';
  if (cover) used.add(cover);
  for (const a of used) {
    const from = path.join(src, a);
    if (fs.existsSync(from)) fs.copyFileSync(from, path.join(out, a));
  }
  const work = {
    id,
    title: fm1.title || sfm.title || path.basename(src),
    author: fm1.author || '',
    lang: fm1.lang || sfm.lang || 'ko',
    synopsis: synopsis(setting),
    cover,
    days: opt.days != null ? parseDays(opt.days) : (before.days || []),
    done: opt.done != null ? !!opt.done : !!before.done,
    genre: opt.genre != null ? String(opt.genre).trim() : (before.genre || ''),   // 나도컷 첫 화면의 장르 거르기
    // 등급(작품 단위): --rating > 작품설정.md 머리말 rating:/등급: > 없으면 all (화 파일의 rating은 무시, NDC-SPEC)
    rating: rating(opt.rating != null ? opt.rating : (sfm.rating || sfm['등급'] || 'all')),
    // 회차 목록 썸네일: 그 화의 첫 그림. 소설은 글자 수·첫 문장
    episodes: eps.map(e => novel ? { n: e.n, title: titles[e.n] || '', ...novelInfo(e.text) } : { n: e.n, title: titles[e.n] || '', thumb: pics(e.text)[0] || undefined }),
  };
  if (novel) work.medium = 'novel';
  saveWork(work);
  return work;
}

// 소설 화: 머리말·본문은 그대로, '### 메모'(작가만 보는 말)는 다음 '## 장면' 앞까지 뺀다
function novelPublic(text) {
  let memo = false;
  return text.replace(/\r\n?/g, '\n').split('\n').filter(l => {
    if (/^##(?!#)/.test(l)) { memo = false; return true; }
    if (/^###/.test(l)) { memo = true; return false; }
    return !memo;
  }).join('\n');
}
// 소설 화의 본문 줄(머리말·주석·제목 줄 빼고)
const novelBodyLines = text => text.replace(/^---\n[\s\S]*?\n---\n?/, '').replace(/<!--[\s\S]*?-->/g, '').split('\n').filter(l => l.trim() && !/^#/.test(l)).map(l => l.replace(/^\\/, ''));
// 회차 목록에 보일 글자 수(공백 포함, 줄바꿈 뺌)와 첫 문장(40자)
function novelInfo(text) {
  const ls = novelBodyLines(text), first = ls[0] || '';
  return { chars: ls.join('').length, first: first.length > 40 ? first.slice(0, 40) + '…' : first };
}

const RATINGS = ['all', '12', '15', '19'];
// "전체"·"15세"·"19+"도 받는다
function rating(r) { r = String(r).trim().toLowerCase().replace(/^전체$/, 'all').replace(/(세|\+)$/, ''); if (!RATINGS.includes(r)) throw new Error('등급은 all·12·15·19 중 하나: ' + r); return r; }
const isAdult = w => String(w.rating || 'all') === '19';

// works/*/work.json → works/catalog.js (19세 작품은 독자 목록에서 뺀다)
function writeCatalog() {
  fs.mkdirSync(WORKS, { recursive: true });
  const works = fs.readdirSync(WORKS, { withFileTypes: true }).filter(d => d.isDirectory())
    .map(d => readIf(path.join(WORKS, d.name, 'work.json'))).filter(Boolean).map(t => JSON.parse(t))
    .filter(w => !isAdult(w))
    .sort((a, b) => a.title.localeCompare(b.title, 'ko'));
  fs.writeFileSync(path.join(WORKS, 'catalog.js'), `NADO_CATALOG(${JSON.stringify({ v: 1, works })});\n`);
  return works;
}

module.exports = { publish, writeCatalog, tailOf, baseOf, frontMatter, synopsis, episodeTitles, images, slug, parseDays, rating, isAdult, novelPublic, novelInfo };

if (require.main === module) {
  const args = process.argv.slice(2), opt = {}, pos = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--days') opt.days = args[++i] || '';
    else if (args[i] === '--done') opt.done = true;
    else if (args[i] === '--genre') opt.genre = args[++i] || '';
    else if (args[i] === '--ongoing') opt.done = false;
    else if (args[i] === '--rating') opt.rating = args[++i] || '';
    else pos.push(args[i]);
  }
  const [src, id] = pos;
  if (!src) { console.log('사용법: node webtoon/publish.js <작품 폴더> [id] [--days 월,목] [--done]'); process.exit(1); }
  const w = publish(src, id, opt);
  console.log(`게시함: ${w.title} (${w.id}) — ${w.episodes.length}화${w.done ? ', 완결' : w.days.length ? ', 연재 ' + w.days.join(',') : ''} → webtoon/works/${w.id}/`);
}
