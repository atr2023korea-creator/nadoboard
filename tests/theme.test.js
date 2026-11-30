// 화면 테마: 차분한 밝은·어두운 색, 설정에서 고르기 (prefs.theme = system | light | dark), 펜·말풍선 화면도 같은 값
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
setTimeout(() => {
  const root = w.document.documentElement;
  ok(run('prefs.theme') === 'system' && !root.hasAttribute('data-theme'), '기본은 컴퓨터 설정 따라가기');
  const sel = $('#p-theme');
  ok([...sel.options].map(o => o.textContent).join() === '컴퓨터 설정 따라가기,밝게,어둡게,어둡게 · 적녹 (짙은 녹색 + 적색)' && sel.dataset.tip.startsWith('화면 테마\n'), '설정에 화면 테마 고르기 (말풍선)');
  sel.value = 'dark'; sel.dispatchEvent(new w.Event('change'));
  ok(root.getAttribute('data-theme') === 'dark' && JSON.parse(w.localStorage.getItem('nadoboard-prefs')).theme === 'dark', '어둡게: 화면에 바로, 설정에 저장 (theme: dark)');
  sel.value = 'light'; sel.dispatchEvent(new w.Event('change'));
  ok(root.getAttribute('data-theme') === 'light', '밝게');
  sel.value = 'system'; sel.dispatchEvent(new w.Event('change'));
  ok(!root.hasAttribute('data-theme'), '다시 컴퓨터 설정 따라가기');
  const css = html.replace(/\r/g, '');
  ok(!/--accent:#ff6b3d/.test(css) && /:root\{--bg:#edf0f3;[^}]*--accent:#3f6aa8/.test(css) && /:root\[data-theme="dark"\]\{--bg:#1d222a;[^}]*--accent:#8fb0e0/.test(css) && /:root\[data-theme="forest"\]\{--bg:#0f1512;[^}]*--accent:#c2414b/.test(css), '2안 색: 청회색 밝게·어둡게 + 어둡게·적녹 (짙은 녹색 + 적색)');
  $('#b-prefs').click();
  ok(w.getComputedStyle($('#desk-box')).display === 'none', '웹판 설정에는 데스크톱판 줄이 실제로 안 보임');
  // 펜 화면도 같은 값
  for (const f of ['pen.html', 'balloon.html']) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const d = new JSDOM(src, { runScripts: 'outside-only', url: 'http://localhost/' + f });
    ok(/:root\[data-theme="dark"\]\{/.test(src) && /prefs\.theme === 'light' \|\| prefs\.theme === 'dark'/.test(src) && !/#ff6b3d/.test(src), `${f}: 같은 테마 값을 읽고 차분한 색`);
  }
}, 200);
