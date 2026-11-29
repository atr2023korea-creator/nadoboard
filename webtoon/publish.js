#!/usr/bin/env node
// 나도웹툰 게시: 나도보드 작품 폴더(.ndc) → webtoon/works/<id>/ (정적 호스팅용)
// 실행: node webtoon/publish.js <작품 폴더> [id]
//   예: node webtoon/publish.js samples/나도웹툰 nado-webtoon
// 만드는 것
//   works/<id>/work.json  작품 정보(제목·작가·시놉시스·표지·화 목록)
//   works/<id>/<화>.js    화 하나 (NADO_EP(id, 화, ndc 원문)) — file://로 열어도 읽히게 script로 싣는다
//   works/<id>/assets/    그 화들이 쓰는 그림만 복사
//   works/catalog.js      모든 작품 목록 (NADO_CATALOG({...}))
'use strict';
const fs = require('fs');
const path = require('path');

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

function readIf(p) { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } }

function slug(name) {
  const s = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (s) return s;
  let h = 0; for (const c of name) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return 'w' + h.toString(36);
}

function publish(src, id) {
  src = path.resolve(src);
  if (!fs.statSync(src).isDirectory()) throw new Error('작품 폴더가 아니에요: ' + src);
  id = id || slug(path.basename(src));
  // 주소 #<id>--<화> 에 쓰이므로 '--'와 claude.ai가 쓰는 이름은 피한다
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || /^(settings|sidebar|customize|upgrade|downloads|comment)$/.test(id)) throw new Error('id는 영어 소문자·숫자와 - 하나씩만: ' + id);
  const setting = readIf(path.join(src, '작품설정.md')) || readIf(path.join(src, 'setting.md'));
  const outline = readIf(path.join(src, '구성.md')) || readIf(path.join(src, 'outline.md'));
  const titles = episodeTitles(outline);
  const files = fs.readdirSync(src).filter(f => f.endsWith('.ndc'));
  const eps = [];
  for (const f of files) {
    const text = fs.readFileSync(path.join(src, f), 'utf8');
    const fm = frontMatter(text);
    const n = +fm.episode || +(/(\d+)\D*\.ndc$/.exec(f) || [])[1];
    if (!n) continue;
    eps.push({ n, text, fm });
  }
  if (!eps.length) throw new Error('.ndc 화가 없어요: ' + src);
  eps.sort((a, b) => a.n - b.n);
  const fm1 = eps[0].fm;
  const sfm = frontMatter(setting);

  const out = path.join(WORKS, id);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'assets'), { recursive: true });
  const used = new Set();
  for (const e of eps) {
    images(e.text).forEach(a => used.add(a));
    fs.writeFileSync(path.join(out, e.n + '.js'), `NADO_EP(${JSON.stringify(id)},${e.n},${JSON.stringify(e.text)});\n`);
  }
  const settingImgs = images(setting);
  // 표지: 1화의 첫 그림, 없으면 작품설정의 첫 그림
  const cover = images(eps[0].text)[0] || settingImgs[0] || '';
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
    episodes: eps.map(e => ({ n: e.n, title: titles[e.n] || '' })),
  };
  fs.writeFileSync(path.join(out, 'work.json'), JSON.stringify(work, null, 1) + '\n');
  writeCatalog();
  return work;
}

// works/*/work.json → works/catalog.js
function writeCatalog() {
  fs.mkdirSync(WORKS, { recursive: true });
  const works = fs.readdirSync(WORKS, { withFileTypes: true }).filter(d => d.isDirectory())
    .map(d => readIf(path.join(WORKS, d.name, 'work.json'))).filter(Boolean).map(t => JSON.parse(t))
    .sort((a, b) => a.title.localeCompare(b.title, 'ko'));
  fs.writeFileSync(path.join(WORKS, 'catalog.js'), `NADO_CATALOG(${JSON.stringify({ v: 1, works })});\n`);
  return works;
}

module.exports = { publish, writeCatalog, frontMatter, synopsis, episodeTitles, images, slug };

if (require.main === module) {
  const [src, id] = process.argv.slice(2);
  if (!src) { console.log('사용법: node webtoon/publish.js <작품 폴더> [id]'); process.exit(1); }
  const w = publish(src, id);
  console.log(`게시함: ${w.title} (${w.id}) — ${w.episodes.length}화 → webtoon/works/${w.id}/`);
}
