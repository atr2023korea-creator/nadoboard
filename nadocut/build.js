#!/usr/bin/env node
// 나도컷 묶기: 첫 화면(nadocut/) + 웹툰관(webtoon/)을 배포할 폴더 하나로
//   node nadocut/build.js            → dist/nadocut/ (index.html, webtoon/…) — 이 폴더를 그대로 정적 호스팅에 올린다
//   node nadocut/build.js --single 파일.html → 첫 화면 한 파일판 (작품 목록·표지를 안에 넣어 휴대폰에 보내 보기용)
// 주소: nadocut.com/ = 첫 화면, nadocut.com/webtoon/ = 웹툰관
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const SRC = __dirname, TOON = path.join(ROOT, 'webtoon');
// 웹툰관에서 올리지 않는 것: 문서·게시 도구·한 파일판
const SKIP = /\.(md|test\.js)$|^(publish|build-single)\.js$|^\.gitignore$|^나도웹툰\.html$/;

// 19세 작품(work.json rating 19): 성인 인증이 생기기 전까지 배포 파일에도 넣지 않는다
function adult(dir) { try { return String(JSON.parse(fs.readFileSync(path.join(dir, 'work.json'), 'utf8')).rating) === '19'; } catch { return false; } }

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const d of fs.readdirSync(from, { withFileTypes: true })) {
    if (SKIP.test(d.name)) continue;
    if (d.isDirectory() && adult(path.join(from, d.name))) continue;   // 19세 작품 폴더는 올리지 않는다
    const a = path.join(from, d.name), b = path.join(to, d.name);
    d.isDirectory() ? copyDir(a, b) : fs.copyFileSync(a, b);
  }
}

function build(out = path.join(ROOT, 'dist', 'nadocut')) {
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  fs.copyFileSync(path.join(SRC, 'index.html'), path.join(out, 'index.html'));
  for (const f of ['manifest.webmanifest', 'sw.js']) fs.copyFileSync(path.join(SRC, f), path.join(out, f));   // 앱 설치
  fs.copyFileSync(path.join(SRC, 'points.html'), path.join(out, 'points.html'));   // 독자 포인트 충전 (server/PAYMENT.md 9장)
  fs.copyFileSync(path.join(SRC, '404.html'), path.join(out, '404.html'));   // 없는 주소 (GitHub Pages가 보여 줌)
  for (const f of ['robots.txt', 'sitemap.xml']) fs.copyFileSync(path.join(SRC, f), path.join(out, f));   // 검색엔진 안내
  for (const f of ['author.html', 'author-link.js']) fs.copyFileSync(path.join(SRC, f), path.join(out, f));   // 작가 페이지 (작가만, 서버가 독자에게 403)
  copyDir(path.join(SRC, 'assets'), path.join(out, 'assets'));   // 첫 화면 그림 (대표작·시연용 표지)
  copyDir(TOON, path.join(out, 'webtoon'));
  // nadocut.com/novel/ = 웹툰관 앱의 웹소설 (같은 앱, 목록만 웹소설)
  fs.mkdirSync(path.join(out, 'novel'), { recursive: true });
  fs.writeFileSync(path.join(out, 'novel', 'index.html'), '<!doctype html><meta charset="utf-8"><title>나도컷 웹소설</title><meta http-equiv="refresh" content="0;url=../webtoon/#novel"><a href="../webtoon/#novel">나도컷 웹소설</a>\n');
  // GitHub Pages: 사용자 도메인, 밑줄 파일도 그대로 (nadocut/DEPLOY.md)
  fs.writeFileSync(path.join(out, 'CNAME'), 'nadocut.com\n');
  fs.writeFileSync(path.join(out, '.nojekyll'), '');
  return out;
}

// 한 파일판: 웹툰관의 build-single이 모으는 목록·그림(NADO_PRE)을 첫 화면에 넣고, 아이콘도 안에 넣는다
function single() {
  const html = require(path.join(TOON, 'build-single.js')).build();
  const pre = /<script>window\.NADO_PRE=(.*?);<\/script>/s.exec(html);
  let page = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8');
  const icon = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(TOON, 'icon.svg')).toString('base64');
  page = page.split('webtoon/icon.svg').join(icon).replace(/<link rel="(?:manifest|apple-touch-icon)"[^>]*>\r?\n?/g, '');
  // 첫 화면 그림도 안에 넣는다 (assets/이름.jpg → data:)
  const A = path.join(SRC, 'assets');
  for (const f of fs.readdirSync(A)) page = page.split('assets/' + f).join('data:image/jpeg;base64,' + fs.readFileSync(path.join(A, f)).toString('base64'));
  return page.replace(/<script>(\r?\n)'use strict';/, m => (pre ? `<script>window.NADO_PRE=${pre[1]};</script>\n` : '') + m);
}

module.exports = { build, single };
if (require.main === module) {
  const i = process.argv.indexOf('--single');
  if (i > 0) {
    const out = process.argv[i + 1] || path.join(SRC, '나도컷.html');
    fs.writeFileSync(out, single());
    console.log('만듦: ' + out);
  } else console.log('만듦: ' + build());
}
