#!/usr/bin/env node
// 나도메모(핸드폰 앱) 묶기: phone/ + 공용 엔진(ndc-master.js, ndc-memo.js, cloud/client.js) → dist/phone/
//   node phone/build.js   → 이 폴더를 그대로 정적 호스팅(https)에 올린다. 제안 주소: nadotool.com/memo/
//   서버 NADO_ORIGINS 와 구글 콘솔 "승인된 JavaScript 출처"에 그 주소의 출처를 넣어야 로그인·클라우드가 된다 (DESIGN.md 10.1)
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const FILES = [['phone/index.html', 'index.html'], ['phone/manifest.webmanifest', 'manifest.webmanifest'], ['phone/icon.svg', 'icon.svg'],
  ['ndc-master.js', 'ndc-master.js'], ['ndc-memo.js', 'ndc-memo.js'], ['cloud/client.js', 'client.js']];

// 안드로이드 설치용 PNG 아이콘 (의존성 없이 단색 바탕 + 흰 메모지 사각형만 그린 PNG)
function png(size) {
  const zlib = require('zlib');
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const inBox = (x, y) => x > size * .23 && x < size * .77 && y > size * .19 && y < size * .81;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const o = y * (size * 4 + 1) + 1 + x * 4, w = inBox(x, y);
      raw[o] = w ? 255 : 0x1f; raw[o + 1] = w ? 255 : 0x6f; raw[o + 2] = w ? 255 : 0x5c; raw[o + 3] = 255;
    }
  }
  const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function build(out = path.join(ROOT, 'dist', 'phone')) {
  // 안전장치: 비어 있지 않은 폴더는 예전 나도메모 묶음(sw.js 에 nadomemo-)일 때만 지운다 (site 같은 폴더를 잘못 줘도 안 지움)
  if (fs.existsSync(out) && fs.readdirSync(out).length) {
    const sw = path.join(out, 'sw.js');
    if (!fs.existsSync(sw) || !fs.readFileSync(sw, 'utf8').includes("'nadomemo-")) throw new Error('나도메모 묶음 폴더가 아니라서 지우지 않아요: ' + out);
  }
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const h = crypto.createHash('sha256');
  for (const [from, to] of FILES) { const b = fs.readFileSync(path.join(ROOT, from)); h.update(b); fs.writeFileSync(path.join(out, to), b); }
  for (const s of [192, 512]) fs.writeFileSync(path.join(out, `icon-${s}.png`), png(s));
  // 서비스 워커 판 번호 = 내용 해시 → 고치면 저절로 새 판
  const sw = fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8').replace("'nadomemo-v0'", `'nadomemo-${h.digest('hex').slice(0, 10)}'`);
  fs.writeFileSync(path.join(out, 'sw.js'), sw);
  return out;
}
// node phone/build.js [폴더]  — 폴더를 주면 거기로 (예: 홈페이지 배포 때 site/memo)
if (require.main === module) console.log('만듦: ' + path.relative(ROOT, build(process.argv[2] ? path.resolve(process.argv[2]) : undefined)));
module.exports = { build, FILES };
