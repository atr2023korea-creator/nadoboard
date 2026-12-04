// 나도보드 앱 아이콘 원본: nadoboard-1024.png (대표님이 GPT로 만든 것을 그대로, 2026-12-04). 민트 바탕·짙은 초록 '나도', 둥근 모서리 사각.
// 크기별 그림(PC .ico·창, 태블릿 mipmap·웹앱, 편집기 favicon)은 tools/build-icons.js 가 이 PNG에서 만든다.
'use strict';
const fs = require('fs'), path = require('path');
const PNG = path.join(__dirname, 'nadoboard-1024.png');
const C = { bg: '#58DAB7', ink: '#103D35' }; // 원본에서 잰 색 (바탕 민트·글자 짙은 초록)
const href = () => 'data:image/png;base64,' + fs.readFileSync(PNG).toString('base64');
// SVG로 감싸 크기·여백을 맞춘다. opt.scale: 그림 크기 비율, opt.square: 민트 네모 바탕 위(maskable), opt.glyph: 바탕 빼고 글자만(안드로이드 적응형 앞면)
function svg(opt = {}) {
  const { scale = 1, square = false, glyph = false } = opt, s = 1024 * scale, o = (1024 - s) / 2;
  // 글자만: 초록(G) 값이 낮을수록 진하게 → 민트는 투명, 글자는 짙은 초록. 원래 투명한 모서리는 그대로 투명
  const f = glyph ? `<defs><filter id="g" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 0.063 0 0 0 0 0.239 0 0 0 0 0.208 0 -1.624 0 0 1.388"/><feComposite in2="SourceAlpha" operator="in"/></filter></defs>` : '';
  const back = square ? `<rect width="1024" height="1024" fill="${C.bg}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${f}${back}<image x="${o}" y="${o}" width="${s}" height="${s}" href="${href()}"${glyph ? ' filter="url(#g)"' : ''}/></svg>`;
}
module.exports = { PNG, C, svg };
