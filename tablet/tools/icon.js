// 임시 앱 아이콘 만들기 (디자인 아이콘이 나오기 전까지): 어두운 바탕에 콘티 칸 세 개.
// 의존성 없이 PNG를 직접 만든다. 쓰는 곳: 설치형 웹앱(web/icons) + 안드로이드(android/.../res/mipmap-*).
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const BG = [0x1c, 0x1d, 0x1f], PANEL = [0xf4, 0xf1, 0xea], ACCENT = [0xf0, 0x8a, 0x3c];
// 칸 배치 (0~1 비율): 위 두 칸, 아래 넓은 칸 하나 (아래 칸 왼쪽에 주황 띠 = 연출 표시)
const RECTS = [
  { x: 0.20, y: 0.20, w: 0.27, h: 0.27, c: PANEL },
  { x: 0.53, y: 0.20, w: 0.27, h: 0.27, c: PANEL },
  { x: 0.20, y: 0.53, w: 0.60, h: 0.27, c: PANEL },
  { x: 0.20, y: 0.53, w: 0.08, h: 0.27, c: ACCENT },
];

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) { c = (crc ^ buf[n]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
// size: 픽셀, opt.bg=false 면 투명 바탕(안드로이드 적응형 아이콘 앞면), opt.scale: 그림 크기 비율, opt.round: 둥근 아이콘
function png(size, opt = {}) {
  const { bg = true, scale = 1, round = false } = opt;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const off = (1 - scale) / 2;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size, v = (y + 0.5) / size;
      let px = bg ? [...BG, 255] : [0, 0, 0, 0];
      if (round && Math.hypot(u - 0.5, v - 0.5) > 0.5) px = [0, 0, 0, 0];
      else for (const r of RECTS) {
        const rx = off + r.x * scale, ry = off + r.y * scale;
        if (u >= rx && u < rx + r.w * scale && v >= ry && v < ry + r.h * scale) px = [...r.c, 255];
      }
      raw.set(px, y * (size * 4 + 1) + 1 + x * 4);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const T = path.join(__dirname, '..');
const out = (p, b) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, b); };
out(path.join(T, 'web/icons/icon-192.png'), png(192));
out(path.join(T, 'web/icons/icon-512.png'), png(512));
out(path.join(T, 'web/icons/icon-maskable.png'), png(512, { scale: 0.8 }));
const res = path.join(T, 'android/app/src/main/res');
if (fs.existsSync(res)) {
  const D = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [d, s] of Object.entries(D)) {
    out(path.join(res, `mipmap-${d}/ic_launcher.png`), png(s));
    out(path.join(res, `mipmap-${d}/ic_launcher_round.png`), png(s, { round: true }));
    // 적응형 아이콘 앞면: 108dp 중 가운데 72dp만 늘 보이므로 그림을 2/3로
    out(path.join(res, `mipmap-${d}/ic_launcher_foreground.png`), png(Math.round(s * 108 / 48), { bg: false, scale: 0.62 }));
  }
  const bgXml = path.join(res, 'values/ic_launcher_background.xml');
  out(bgXml, '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#1C1D1F</color>\n</resources>\n');
}
console.log('아이콘 만듦');
