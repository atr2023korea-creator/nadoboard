// 나도보드 앱 아이콘 만들기: design/app-icon/nadoboard-1024.png(원본, 대표님 GPT 아이콘) → 크기별 PNG·ICO
//   node tools/build-icons.js   편집기 favicon · PC판(desktop/build/icon.ico·icon.png, desktop/lib/app-icon.png) · 태블릿(web/icons, 안드로이드 mipmap·적응형)
// 줄이기는 Electron(크롬 엔진)으로 한다. 나도컷·홈페이지 아이콘은 여기서 만들지 않는다 (각자 것).
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');
const { execFileSync } = require('child_process');
const S = require('../design/app-icon/icon-source.js');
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
// 편집기 탭 아이콘: 파일 하나로 다니게 64px PNG를 글자로 넣는다
const FAV = path.join(ROOT, 'design/app-icon/favicon-64.png');
const favicon = () => `<link rel="icon" href="data:image/png;base64,${fs.readFileSync(FAV).toString('base64')}">`;

function build() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-icon-'));
  const jobs = [], add = (svg, size, out) => jobs.push({ svg, size, out });
  const full = S.svg();
  add(full, 64, FAV);
  // PC판: ICO(16~256) + 창 아이콘 + 맥
  const ICO = [16, 24, 32, 48, 64, 128, 256];
  for (const s of ICO) add(full, s, path.join(tmp, `ico-${s}.png`));
  add(full, 512, path.join(ROOT, 'desktop/build/icon.png'));
  add(full, 256, path.join(ROOT, 'desktop/lib/app-icon.png'));
  // 태블릿: 설치형 웹앱 (maskable = 가장자리가 잘려도 되게 민트 네모 바탕·그림 작게)
  const web = path.join(ROOT, 'tablet/web/icons');
  add(full, 192, path.join(web, 'icon-192.png'));
  add(full, 512, path.join(web, 'icon-512.png'));
  add(S.svg({ square: true, scale: 0.84 }), 512, path.join(web, 'icon-maskable.png'));
  // 태블릿: 안드로이드 (예전 런처 = 원본 그대로·원, 적응형 = 글자만 앞면 + 민트 바탕색)
  const res = path.join(ROOT, 'tablet/android/app/src/main/res');
  if (fs.existsSync(res)) {
    const D = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
    for (const [d, s] of Object.entries(D)) {
      add(full, s, path.join(res, `mipmap-${d}/ic_launcher.png`));
      add(S.svg({ square: true, scale: 0.8 }).replace('<rect width="1024" height="1024"', '<rect width="1024" height="1024" rx="512"'), s, path.join(res, `mipmap-${d}/ic_launcher_round.png`));
      // 앞면 108dp 중 가운데 지름 66dp 원만 늘 보인다 → 글자 끝이 원 안에 들게 0.58배로
      add(S.svg({ glyph: true, scale: 0.58 }), Math.round(s * 108 / 48), path.join(res, `mipmap-${d}/ic_launcher_foreground.png`));
    }
    fs.writeFileSync(path.join(res, 'values/ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${S.C.bg}</color>\n</resources>\n`);
  }
  raster(jobs);
  fs.writeFileSync(path.join(ROOT, 'desktop/build/icon.ico'), ico(ICO.map(size => ({ size, buf: fs.readFileSync(path.join(tmp, `ico-${size}.png`)) }))));
  fs.rmSync(tmp, { recursive: true, force: true });
  // 편집기 favicon
  const ed = path.join(ROOT, 'nadoboard.html'), html = fs.readFileSync(ed, 'utf8'), fav = favicon();
  const next = /<link rel="icon"[^>]*>/.test(html) ? html.replace(/<link rel="icon"[^>]*>/, () => fav) : html.replace(/(<title>[^<]*<\/title>)/, `$1\n${fav}`);
  if (next !== html) fs.writeFileSync(ed, next);
  console.log('아이콘 만듦: 편집기 favicon, desktop/build/icon.ico·icon.png, desktop/lib/app-icon.png, tablet/web/icons, 안드로이드 mipmap');
}

if (require.main !== module) module.exports = { favicon, ico };
else build();
