// 나도보드 앱 아이콘 만들기: design/app-icon/icon-shapes.js(원본 모양) → SVG·PNG·ICO
//   node tools/build-icons.js            편집기 favicon·PC판(desktop/build/icon.ico, desktop/lib/app-icon.png)·태블릿(web/icons, 안드로이드 mipmap)·원본 SVG
//   node tools/build-icons.js --drafts <폴더>   시안 모음(시안-모음.png, 시안-a/b/c.png)만
// 그리기는 Electron(크롬 엔진)으로 한다. 나도컷·홈페이지 아이콘은 여기서 만들지 않는다 (각자 것).
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const S = require('../design/app-icon/icon-shapes.js');
const ROOT = path.join(__dirname, '..');

function electronExe() {
  if (process.env.ELECTRON_EXE) return process.env.ELECTRON_EXE;
  const exe = process.platform === 'win32' ? 'electron.exe' : 'electron';
  for (let d = ROOT; ; d = path.dirname(d)) {
    for (const p of [path.join(d, 'node_modules/electron/dist', exe), path.join(d, 'desktop/node_modules/electron/dist', exe)]) if (fs.existsSync(p)) return p;
    if (path.dirname(d) === d) throw new Error('Electron을 찾지 못했어요. npm install 후 다시 하거나 ELECTRON_EXE를 정해 주세요.');
  }
}
function raster(jobs) {
  const f = path.join(os.tmpdir(), `nado-icon-jobs-${process.pid}.json`);
  fs.writeFileSync(f, JSON.stringify(jobs));
  try { execFileSync(electronExe(), [path.join(__dirname, 'svg-raster.js'), f], { stdio: ['ignore', 'ignore', 'inherit'] }); } finally { fs.rmSync(f, { force: true }); }
}
// PNG 여러 장 → ICO (윈도우 비스타부터 PNG를 그대로 담을 수 있음)
function ico(pngs) {
  const head = Buffer.alloc(6 + 16 * pngs.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
  let off = head.length;
  pngs.forEach(({ size, buf }, i) => {
    const e = 6 + 16 * i;
    head[e] = size >= 256 ? 0 : size; head[e + 1] = size >= 256 ? 0 : size;
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(buf.length, e + 8); head.writeUInt32LE(off, e + 12);
    off += buf.length;
  });
  return Buffer.concat([head, ...pngs.map(p => p.buf)]);
}

const favicon = () => `<link rel="icon" href="data:image/svg+xml,${S.svg().replace(/"/g, "'").replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}">`;
function drafts(dir) {
  const parts = []; let x = 40;
  for (const k of Object.keys(S.DRAFTS)) {
    const inner = S.svg(k).replace(/^<svg[^>]*>|<\/svg>$/g, '');
    parts.push(`<g transform="translate(${x},40) scale(0.25)">${inner}</g>`);
    let y = 320;
    for (const bg of ['#f3f3f3', '#202020']) {
      parts.push(`<rect x="${x}" y="${y}" width="256" height="96" fill="${bg}"/>`);
      let xx = x + 16;
      for (const s of [64, 32, 16]) { parts.push(`<g transform="translate(${xx},${y + 48 - s / 2}) scale(${s / 1024})">${inner}</g>`); xx += s + 24; }
      y += 96;
    }
    parts.push(`<text x="${x + 128}" y="548" font-size="22" text-anchor="middle" font-family="Malgun Gothic, sans-serif">${k.toUpperCase()} · ${S.DRAFTS[k].name}</text>`);
    x += 300;
  }
  const sheet = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 940 570"><rect width="940" height="570" fill="#fff"/>${parts.join('')}</svg>`;
  raster([{ svg: sheet, w: 1880, h: 1140, out: path.join(dir, '시안-모음.png') }, ...Object.keys(S.DRAFTS).map(k => ({ svg: S.svg(k), size: 512, out: path.join(dir, `시안-${k}.png`) }))]);
}

function build() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-icon-'));
  const jobs = [];
  const add = (svg, size, out) => { jobs.push({ svg, size, out }); return out; };
  // 원본 SVG
  fs.writeFileSync(path.join(ROOT, 'design/app-icon/nadoboard.svg'), S.svg() + '\n');
  fs.writeFileSync(path.join(ROOT, 'design/app-icon/nadoboard-glyph.svg'), S.svg(S.CHOSEN, { bg: false }) + '\n');
  // 편집기 탭 아이콘 (favicon): 파일 하나로 다니게 SVG를 글자로 넣는다
  const ed = path.join(ROOT, 'nadoboard.html'), html = fs.readFileSync(ed, 'utf8'), fav = favicon();
  const next = /<link rel="icon"[^>]*>/.test(html) ? html.replace(/<link rel="icon"[^>]*>/, fav) : html.replace(/(<title>[^<]*<\/title>)/, `$1
${fav}`);
  if (next !== html) fs.writeFileSync(ed, next);
  // PC판: ICO(16~256) + 창 아이콘
  const ICO = [16, 24, 32, 48, 64, 128, 256];
  for (const s of ICO) add(S.svg(), s, path.join(tmp, `ico-${s}.png`));
  add(S.svg(), 512, path.join(ROOT, 'desktop/build/icon.png'));
  add(S.svg(), 256, path.join(ROOT, 'desktop/lib/app-icon.png'));
  // 태블릿: 설치형 웹앱
  const web = path.join(ROOT, 'tablet/web/icons');
  add(S.svg(), 192, path.join(web, 'icon-192.png'));
  add(S.svg(), 512, path.join(web, 'icon-512.png'));
  add(S.svg(S.CHOSEN, { radius: 0, scale: 0.8 }), 512, path.join(web, 'icon-maskable.png')); // 가장자리가 잘려도 되게 네모 바탕·글자 작게
  // 태블릿: 안드로이드 (예전 런처 = 둥근 네모·원, 적응형 = 투명 앞면 + 색 바탕)
  const res = path.join(ROOT, 'tablet/android/app/src/main/res');
  if (fs.existsSync(res)) {
    const D = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
    for (const [d, s] of Object.entries(D)) {
      add(S.svg(S.CHOSEN, { scale: 0.92 }), s, path.join(res, `mipmap-${d}/ic_launcher.png`));
      add(S.svg(S.CHOSEN, { radius: 512, scale: 0.84 }), s, path.join(res, `mipmap-${d}/ic_launcher_round.png`));
      // 앞면 108dp 중 가운데 지름 66dp 원만 늘 보인다 → 글자를 0.6배로
      add(S.svg(S.CHOSEN, { bg: false, scale: 0.6 }), Math.round(s * 108 / 48), path.join(res, `mipmap-${d}/ic_launcher_foreground.png`));
    }
    fs.writeFileSync(path.join(res, 'values/ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${S.DRAFTS[S.CHOSEN].bg.toUpperCase()}</color>\n</resources>\n`);
  }
  raster(jobs);
  fs.writeFileSync(path.join(ROOT, 'desktop/build/icon.ico'), ico(ICO.map(size => ({ size, buf: fs.readFileSync(path.join(tmp, `ico-${size}.png`)) }))));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log('아이콘 만듦: design/app-icon, desktop/build/icon.ico, desktop/lib/app-icon.png, tablet/web/icons, 안드로이드 mipmap');
}

if (require.main !== module) module.exports = { favicon, ico };
else {
const i = process.argv.indexOf('--drafts');
if (i > 0) drafts(path.resolve(process.argv[i + 1] || '.')); else build();
}
