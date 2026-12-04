// 나도보드 앱 아이콘 원본 모양 (1024 격자). 이 파일 하나가 원본이고 SVG·PNG·ICO는 tools/build-icons.js 가 만든다.
// '나' 한 글자를 굵은 직선(ㄴ + ㅏ)으로 그린다. ㅏ의 곁가지는 강조색: 대본 줄 옆에 붙은 콘티 칸 하나라는 뜻.
'use strict';
const C = { dark: '#1c1d1f', paper: '#f4f1ea', accent: '#f08a3c' };
// 획: [x, y, 너비, 높이, 색 이름]
const NA = [
  [176, 280, 120, 480, 'ink'],   // ㄴ 세로
  [176, 640, 320, 120, 'ink'],   // ㄴ 가로
  [560, 216, 120, 592, 'ink'],   // ㅏ 세로
  [680, 452, 168, 120, 'mark'],  // ㅏ 곁가지 (강조)
];
// 시안: 바탕·글자·곁가지 색
const DRAFTS = {
  a: { name: '어두운 바탕', bg: C.dark, ink: C.paper, mark: C.accent },
  b: { name: '주황 바탕', bg: C.accent, ink: C.dark, mark: C.paper },
  c: { name: '종이 바탕', bg: C.paper, ink: C.dark, mark: C.accent },
};
const CHOSEN = 'b'; // 2026-12-04: 밝은·어두운 작업 표시줄 모두에서 16px까지 가장 또렷함
// opt.bg=false: 바탕 없이 글자만 (안드로이드 적응형 앞면), opt.scale: 글자 크기, opt.radius: 바탕 모서리(0=네모, 512=원)
function svg(key = CHOSEN, opt = {}) {
  const d = DRAFTS[key], { bg = true, scale = 1, radius = 224 } = opt;
  const k = scale, o = 512 * (1 - k);
  const strokes = NA.map(([x, y, w, h, c]) => `<rect x="${+(o + x * k).toFixed(1)}" y="${+(o + y * k).toFixed(1)}" width="${+(w * k).toFixed(1)}" height="${+(h * k).toFixed(1)}" rx="${+(14 * k).toFixed(1)}" fill="${d[c]}"/>`).join('');
  const back = bg ? `<rect width="1024" height="1024" rx="${radius}" fill="${d.bg}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${back}${strokes}</svg>`;
}
module.exports = { C, NA, DRAFTS, CHOSEN, svg };
