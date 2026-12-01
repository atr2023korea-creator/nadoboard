// 화면 테마(편집기 설정 'nadoboard-prefs'.theme)를 창에도 맞춘다: 창 바탕색(켜질 때 흰 화면 번쩍임 방지), 운영체제 메뉴·대화상자 밝기.
// 값과 색은 편집기와 같다: system(운영체제 따름) | light | dark | forest(어둡게·적녹) | spring summer(계절, 밝게) autumn winter(계절, 어둡게), 밝게 #edf0f3, 어둡게 #1d222a, 적녹 #0f1512
'use strict';
const fs = require('fs');
const path = require('path');
const THEMES = ['system', 'light', 'dark', 'forest', 'spring', 'summer', 'autumn', 'winter'];
const BG = { light: '#edf0f3', dark: '#1d222a', forest: '#0f1512', spring: '#f6eef1', summer: '#eaf4fa', autumn: '#080605', winter: '#030605' };
// 운영체제 메뉴·대화상자 밝기 (nativeTheme.themeSource 는 system|light|dark 만 받는다)
const DARK = ['forest', 'autumn', 'winter'], LIGHT = ['spring', 'summer']; // 계절 테마: 봄·여름 밝게, 가을·겨울 어둡게
const nativeOf = v => (DARK.includes(normalize(v)) ? 'dark' : LIGHT.includes(normalize(v)) ? 'light' : normalize(v));
const normalize = v => (THEMES.includes(v) ? v : 'system');
const bgFor = (theme, systemDark) => BG[normalize(theme) === 'system' ? (systemDark ? 'dark' : 'light') : normalize(theme)];
// 다음에 켤 때 편집기가 뜨기 전에 바탕색을 알 수 있게 데스크톱 설정 파일에 기억한다
function loadTheme(file) { try { return normalize(JSON.parse(fs.readFileSync(file, 'utf8')).theme); } catch { return 'system'; } }
function saveTheme(file, theme) {
  let o = {}; try { o = JSON.parse(fs.readFileSync(file, 'utf8')) || {}; } catch { }
  o.theme = normalize(theme);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(o));
}
module.exports = { THEMES, BG, normalize, nativeOf, bgFor, loadTheme, saveTheme };
