// 앱을 만들기 전에 편집기와 그리기 화면을 tablet/www/ 로 모은다. 편집기 원본은 고치지 않는다.
// - www/index.html = nadoboard.html + <head> 바로 뒤에 태블릿 연결 코드·설치형 웹앱 정보
// - 편집기가 cdnjs에서 받는 zip 라이브러리는 같이 넣은 vendor/jszip 으로 바꿔 인터넷 없이도 저장·열기가 되게 한다
// - 그리기(draw.html, Klecks), 펜(pen.html), 말풍선(balloon.html)과 그 부품(vendor/, ndx-core.js)
// NADO_EDITOR: 아직 main에 안 합친 다른 브랜치 편집기로 시험판을 만들 때 (데스크톱판과 같음)
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const T = path.join(__dirname, '..');
const ROOT = path.join(T, '..');
const WWW = path.join(T, 'www');
const WEB = path.join(T, 'web');
const JSZIP_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
const HEAD = [
  '<link rel="manifest" href="manifest.webmanifest">',
  '<meta name="theme-color" content="#1c1d1f">',
  '<link rel="icon" href="icons/icon-192.png">',
  '<link rel="apple-touch-icon" href="icons/icon-192.png">',
  // 마스터 콘티 엔진(ndc-master.js, NDC-SPEC v0.3): 있으면 연결 코드보다 먼저 (백업 이름·솎아 내기에 씀)
  ...(fs.existsSync(path.join(ROOT, 'ndc-master.js')) ? ['<script src="ndc-master.js"></script>'] : []),
  // 나도 클라우드 공용 모듈(cloud/client.js → window.NadoCloud): 있으면 함께 (PC에서 하던 작품을 이어 하기)
  ...(fs.existsSync(path.join(ROOT, 'cloud', 'client.js')) ? ['<script src="cloud/client.js"></script>'] : []),
  '<script src="tablet-shim.js"></script>',
].join('\n');
// 영상편집기(video/, 편집기 [영상 편집] 탭이 video/editor.html 을 창 안에 연다. 빠지면 하얀 빈칸 — 2026-12-04 실기기에서 찾음)
const VIDEO = ['video/editor.html', 'video/editor-core.js', 'video/animatic.html', 'video/animatic-core.js'];
const OPTIONAL = ['ndc-master.js', 'cloud/client.js', ...VIDEO]; // 다른 세션 작업: main에 들어와 있으면 함께 넣는다
const EXTRA = ['draw.html', 'pen.html', 'balloon.html', 'ndx-core.js', ...OPTIONAL].filter(f => !OPTIONAL.includes(f) || fs.existsSync(path.join(ROOT, f)));

// 편집기 html → 앱용 index.html (시험에서도 쓴다)
function transform(html) {
  if (!/<head[^>]*>/i.test(html)) throw new Error('편집기에 <head>가 없어요.');
  let out = html.replace(/<head[^>]*>/i, m => m + '\n' + HEAD);
  out = out.split(JSZIP_CDN).join('vendor/jszip/jszip.min.js');
  return out;
}

function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (e.isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d);
  }
}
function listFiles(dir, base = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? listFiles(path.join(dir, e.name), base + e.name + '/') : [base + e.name]);
}

// NADO_VIEWER > 다른 브랜치 편집기(NADO_EDITOR) 옆의 viewer.html > 저장소의 viewer.html
function viewerSrc(editor) {
  return [process.env.NADO_VIEWER, process.env.NADO_EDITOR && path.join(path.dirname(editor), 'viewer.html'), path.join(ROOT, 'viewer.html')].filter(Boolean).find(p => fs.existsSync(p)) || null;
}

function prepare() {
  const src = process.env.NADO_EDITOR || path.join(ROOT, 'nadoboard.html');
  const html = fs.readFileSync(src, 'utf8');
  fs.rmSync(WWW, { recursive: true, force: true });
  fs.mkdirSync(WWW, { recursive: true });
  fs.writeFileSync(path.join(WWW, 'index.html'), transform(html));
  for (const f of EXTRA) { fs.mkdirSync(path.dirname(path.join(WWW, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), path.join(WWW, f)); }
  // 웹툰뷰어: 편집기 [보기 → 웹툰뷰어로 보기]가 같은 폴더의 viewer.html 을 창 안에 연다 (같은 출처여야 폴더 핸들을 넘길 수 있음)
  const viewer = viewerSrc(src);
  if (viewer) fs.copyFileSync(viewer, path.join(WWW, 'viewer.html'));
  copyDir(path.join(ROOT, 'vendor'), path.join(WWW, 'vendor'));
  if (!fs.existsSync(path.join(WEB, 'icons', 'icon-512.png'))) require('./icon.js');
  for (const f of ['tablet-shim.js', 'manifest.webmanifest']) fs.copyFileSync(path.join(WEB, f), path.join(WWW, f));
  copyDir(path.join(WEB, 'icons'), path.join(WWW, 'icons'));
  // 서비스 워커: 판 번호 = 편집기 내용의 해시 (편집기가 바뀌면 보관본도 새로)
  const files = ['./', ...listFiles(WWW)].filter(f => !/\.map$/.test(f));
  const ver = crypto.createHash('sha1').update(html).update(viewer ? fs.readFileSync(viewer) : '').digest('hex').slice(0, 10);
  fs.writeFileSync(path.join(WWW, 'sw.js'), fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8').replace('__VERSION__', ver).replace('__FILES__', JSON.stringify(files)));
  const size = listFiles(WWW).reduce((n, f) => n + fs.statSync(path.join(WWW, f)).size, 0);
  console.log(`태블릿 앱 파일 준비: www/ (${files.length - 1}개, ${(size / 1048576).toFixed(1)}MB, 편집기 ${path.relative(ROOT, src)}${viewer ? ', 웹툰뷰어 포함' : ''}, 판 ${ver})`);
  return { ver, files };
}

if (require.main === module) prepare();
module.exports = { transform, prepare, viewerSrc, HEAD, JSZIP_CDN, EXTRA };
