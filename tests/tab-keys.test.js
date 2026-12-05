// 2026-12-05 점검(워드·포토샵·크롬과 비교): 작품 탭을 키보드로 옮기거나 닫을 수 없었다.
// → Ctrl+Tab·Ctrl+PageDown 다음 탭, Ctrl+Shift+Tab·Ctrl+PageUp 앞 탭, Ctrl+W 탭 닫기, Ctrl+T 새 탭 (말풍선에도 적음)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const mk = () => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; } }).window;
(async () => {
  const w = mk(); await wait(300);
  const run = s => w.eval(s);
  const key = (k, o = {}) => w.document.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, ctrlKey: true, bubbles: true, cancelable: true, ...o }));
  ok(!!run('window.__nadoHub'), '작품 탭 사용 중');
  // 가짜 탭 둘 더 (iframe 대신)
  run(`(() => { const hub = window.__nadoHub; for (const id of [1, 2]) hub.slots.push({ id, win: { dtCanClose: async () => { window.__closed = (window.__closed || []).concat(id); return true; } }, frame: { hidden: true, focus() { }, remove() { } }, name: '탭' + id, tip: '', dirty: false, jobs: [], free: false }); dtShow(0); })()`);
  const active = () => run('window.__nadoHub.active');
  key('Tab'); ok(active() === 1, 'Ctrl+Tab: 다음 탭');
  key('PageDown'); ok(active() === 2, 'Ctrl+PageDown: 다음 탭');
  key('Tab'); ok(active() === 0, '끝에서 Ctrl+Tab 이면 첫 탭으로 돎');
  key('Tab', { shiftKey: true }); ok(active() === 2, 'Ctrl+Shift+Tab: 앞 탭');
  key('PageUp'); ok(active() === 1, 'Ctrl+PageUp: 앞 탭');
  key('w'); await wait(30);
  ok(String(run('window.__closed')) === '1' && run('window.__nadoHub.slots.filter(x => !x.free).length') === 2, 'Ctrl+W: 지금 탭에게 닫아도 되는지 묻고 닫음');
  ok(active() === 0 || active() === 2, '닫은 뒤 옆 탭으로');
  ok(/function dtKey[\s\S]{0,200}dialog\[open\]:modal/.test(html), '가운데 창이 떠 있으면 탭 단축키는 쉼');
  ok(/Ctrl\+T/.test(run(`t('tip.dt.add')`)) && /Ctrl\+W/.test(run(`t('tip.dt.x')`)) && /Ctrl\+Tab/.test(run(`t('tip.dt.go', { name: 'x' })`)), '말풍선에 단축키');
  run(`prefs.lang = 'en'`);
  ok(/Ctrl\+T/.test(run(`t('tip.dt.add')`)) && /Ctrl\+W/.test(run(`t('tip.dt.x')`)), '영어 말풍선에도 단축키');
  process.exit();
})();
