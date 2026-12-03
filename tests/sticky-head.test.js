// 콘티 표: 작품명·화·작가 줄과 표 머리(컷|장면|…)가 스크롤해도 위에 붙어 있음, 배경이 비치지 않음
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const rule = sel => (html.match(new RegExp('\\n' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{[^}]*\\}')) || [''])[0];
ok(/position:sticky;top:var\(--top-h,96px\);z-index:6;background:var\(--bg\)/.test(rule('.meta')), '작품명 줄: 머리 막대 바로 아래에 붙음, 바탕색으로 덮음');
ok(/position:sticky;top:0;z-index:3/.test(rule('thead th')) && /background:var\(--rail\)/.test(rule('thead th')), '표 머리: 표 맨 위에 붙음, 바탕색으로 덮음');
ok(/overflow:auto;max-height:calc\(100vh - var\(--top-h,96px\) - var\(--meta-h,64px\)/.test(rule('.sheet')) && html.includes('body.narrow .sheet{max-height:none}'), '표가 화면 높이 안에서 스스로 스크롤 (좁은 화면은 그대로)');
ok(/thead th\{position:sticky;top:0;z-index:3;border-top:0;box-shadow:inset 0 1px 0 var\(--soft\),inset 0 -1px 0 var\(--soft\)/.test(html), '표 머리 위 틈(붙은 테두리) 없음: 위 선은 그림자로');
{
  const { JSDOM } = require('jsdom');
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
  const w = dom.window; w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  setTimeout(() => {
    const b = w.document.getElementById('b-check2');
    ok(b && b.closest('#pane-conti .meta') && b === b.parentElement.lastElementChild && b.textContent === 'AI 일관성 검사' && b.dataset.tip.startsWith('AI 일관성 검사\n') && /\.meta-check\{margin-left:auto/.test(html), '고정 줄(작품명·화·작가) 오른쪽 끝에 [ AI 일관성 검사] (말풍선)');
    b.click();
    ok(!w.document.getElementById('check-body').hidden, '누르면 홈 메뉴의 [AI 일관성 검사]와 같은 검사 칸 (미리보기 칸)');
  }, 200);
}
ok(html.includes("r.setProperty('--meta-h', m.offsetHeight + 'px')"), '작품명 줄 높이를 재어 표 높이에 반영');
// 모든 테마의 --bg·--rail 은 불투명 색 (비치지 않음)
const themes = [...html.matchAll(/--bg:(#[0-9a-f]{6});[^}]*?--rail:(#[0-9a-f]{6})/gi)];
ok(themes.length >= 8, `테마 ${themes.length}개 모두 바탕색이 불투명(#rrggbb)`);
ok(html.includes('@media (pointer:coarse){.meta-check{min-height:44px}}'), '터치 화면: [🔍 AI 일관성 검사] 높이 44px');
