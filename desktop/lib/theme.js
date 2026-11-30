// 화면 테마(편집기 설정 'nadoboard-prefs'.theme)를 창에도 맞춘다: 창 바탕색(켜질 때 흰 화면 번쩍임 방지), 운영체제 메뉴·대화상자 밝기.
// 값과 색은 편집기와 같다: system(운영체제 따름) | light | dark, 밝게 #efeeea, 어둡게 #1c1d1f
'use strict';
const fs = require('fs');
const path = require('path');
const THEMES = ['system', 'light', 'dark'];
const BG = { light: '#efeeea', dark: '#1c1d1f' };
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
module.exports = { THEMES, BG, normalize, bgFor, loadTheme, saveTheme };
