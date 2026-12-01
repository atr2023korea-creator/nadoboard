// 콘티 표: 작품명·화·작가 줄과 표 머리(컷|장면|…)가 스크롤해도 위에 붙어 있음, 배경이 비치지 않음
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const rule = sel => (html.match(new RegExp('\\n' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{[^}]*\\}')) || [''])[0];
ok(/position:sticky;top:var\(--top-h,96px\);z-index:6;background:var\(--bg\)/.test(rule('.meta')), '작품명 줄: 머리 막대 바로 아래에 붙음, 바탕색으로 덮음');
ok(/position:sticky;top:0;z-index:3/.test(rule('thead th')) && /background:var\(--rail\)/.test(rule('thead th')), '표 머리: 표 맨 위에 붙음, 바탕색으로 덮음');
ok(/overflow:auto;max-height:calc\(100vh - var\(--top-h,96px\) - var\(--meta-h,64px\)/.test(rule('.sheet')) && html.includes('body.narrow .sheet{max-height:none}'), '표가 화면 높이 안에서 스스로 스크롤 (좁은 화면은 그대로)');
ok(html.includes("r.setProperty('--meta-h', m.offsetHeight + 'px')"), '작품명 줄 높이를 재어 표 높이에 반영');
// 모든 테마의 --bg·--rail 은 불투명 색 (비치지 않음)
const themes = [...html.matchAll(/--bg:(#[0-9a-f]{6});[^}]*?--rail:(#[0-9a-f]{6})/gi)];
ok(themes.length >= 8, `테마 ${themes.length}개 모두 바탕색이 불투명(#rrggbb)`);
