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
  ok([...sel.options].map(o => o.textContent).join() === '컴퓨터 설정 따라가기,밝게,어둡게,어둡게 · 적녹 (짙은 녹색 + 적색),봄 (벚꽃 분홍 · 연두),여름 (바다 파랑 · 햇살 노랑),가을 (어두운 갈색 밤 · 단풍 주황),겨울 (깊은 밤 · 초록빛, 나도 홈페이지 색)' && sel.dataset.tip.startsWith('화면 테마\n'), '설정에 화면 테마 고르기 (말풍선)');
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
  // 계절 테마 (2026-12-01): 봄·여름·가을·겨울, 모두 밝은 바탕, 글자 대비 4.5:1 이상, 데스크톱 창 바탕색도 같은 값
  const lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const th = require(path.join(ROOT, 'desktop', 'lib', 'theme.js'));
  const css2 = html.replace(/\r/g, '');
  for (const k of ['spring', 'summer', 'autumn', 'winter']) {
    const m = new RegExp(`:root\\[data-theme="${k}"\\]\\{([^}]*)\\}`).exec(css2);
    const v = n => { const x = (new RegExp(`--${n}:(#[0-9a-f]{6}|#[0-9a-f]{3})(?![0-9a-f])`).exec(m?.[1] || '') || [])[1] || ''; return x.length === 4 ? '#' + [...x.slice(1)].map(c => c + c).join('') : x; };
    const ok1 = m && [cr(v('ink'), v('bg')), cr(v('ink'), v('paper')), cr(v('muted'), v('paper')), cr(v('muted'), v('bg')), cr(v('accent'), v('paper')), cr(v('on-accent'), v('accent'))].every(x => x >= 4.5);
    const scheme = ['autumn', 'winter'].includes(k) ? 'dark' : 'light';
    sel.value = k; sel.dispatchEvent(new w.Event('change'));
    ok(ok1 && root.getAttribute('data-theme') === k && new RegExp('color-scheme:' + scheme).test(m[1]), `${k} 테마: 고르면 화면에 바로, 글자 대비 4.5:1 이상 (${scheme === 'dark' ? '어둡게' : '밝게'})`);
    ok(th.bgFor(k, true) === v('bg') && th.nativeOf(k) === scheme, `${k}: 데스크톱 창 바탕색이 편집기와 같음 (${v('bg')}), 운영체제 메뉴 ${scheme}`);
  }
  const site = fs.readFileSync(path.join(ROOT, 'nadocut', 'index.html'), 'utf8');
  ok(['#0a1110', '#f4f8ef', '#c6f490', '#b9c9c0'].every(c => site.includes(c) && new RegExp(`:root\\[data-theme="winter"\\]\\{[^}]*${c}`).test(css2)), '겨울 = 나도 홈페이지(nadocut.com) 고유색: 깊은 밤 바탕, 초록빛 박하 강조');
  ok(/:root:not\(\[data-theme\]\)\{/.test(css2), '어둡게(컴퓨터 설정)는 테마를 고르지 않았을 때만 (계절 테마를 덮지 않음)');
  for (const f of ['pen.html', 'balloon.html']) ok(/\['forest', 'autumn', 'winter'\]\.includes\(prefs\.theme\)/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')), `${f}: 가을·겨울·적녹은 어둡게, 봄·여름은 밝게`);
}, 200);
