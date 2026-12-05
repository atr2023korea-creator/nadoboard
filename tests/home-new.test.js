// 2026-12-05 점검(워드 '새 문서'·포토샵 '새로 만들기'와 비교): 홈 '새로 만들기' 카드를 누르면 새 작품이 아니라
// 지금 열린 작품을 그 매체 판으로 바꿔 버렸다(웹툰 작품을 열어 둔 채 [소설] 카드 → 그 작품이 소설 판으로). → 새 작품(열린 작품이 있으면 새 탭).
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const mk = () => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; } }).window;
(async () => {
  const w = mk(); await wait(300);
  const run = s => w.eval(s);
  // 1. 빈 화면에서 카드: 이 창에서 바로 새 작품
  run(`homeStart(HOME_PRESETS.find(p => p.med === 'video' && p.k === 'short'))`); await wait(60);
  ok(run('medView') === 'video' && run('setting.medium') === 'short' && run('docEmpty(doc)') && !run('fileName'), '빈 화면: [영상 · 세로 숏폼] → 이 창에 새 영상 작품 (매체 숏폼)');
  run(`document.querySelectorAll('dialog[open]').forEach(d => d.close())`);
  run(`homeStart(HOME_PRESETS.find(p => p.size === 'p2'))`); await wait(60);
  ok(run('medView') === 'webtoon' && run('setting.cutSize') === '800x2844' && run('cutSize().k') === 'p2', '[웹툰 · 휴대폰 2배] → 컷 크기도 그 카드대로');
  run(`document.querySelectorAll('dialog[open]').forEach(d => d.close())`);

  // 2. 작품이 열려 있으면: 그 작품은 그대로 두고 새 탭에 만든다
  run(`doc.title = '거북이'; doc.scenes[0].cuts[0].scene = '웹툰 컷 글'; fileName = '거북이_1화.ndc'; dirty = false`);
  run(`window.__newTab = 0; dtTop.dtNew = async () => { window.__newTab++; return { homeStartHere: pr => { window.__started = pr.med; } }; }`);
  run(`homeStart(HOME_PRESETS.find(p => p.med === 'novel'))`); await wait(60);
  ok(run('window.__newTab') === 1 && run('window.__started') === 'novel', '작품이 열려 있으면 새 탭에 새 소설 작품');
  ok(run('medView') === 'webtoon' && run('doc.scenes[0].cuts[0].scene') === '웹툰 컷 글' && run('fileName') === '거북이_1화.ndc', '열려 있던 웹툰 작품은 그대로 (소설 판으로 바뀌지 않음)');

  // 3. 탭을 못 쓰는 화면: 저장 안 한 고침이 있으면 묻고, [취소]면 그대로
  run(`window.__nadoHub = null; dirty = true; window.__autoAsk = false`);
  run(`homeStart(HOME_PRESETS.find(p => p.med === 'novel'))`); await wait(60);
  ok(run('medView') === 'webtoon' && run('doc.scenes[0].cuts[0].scene') === '웹툰 컷 글', '탭 없는 화면 + 저장 안 함 → 취소하면 그대로');
  run(`window.__autoAsk = true`);
  run(`homeStart(HOME_PRESETS.find(p => p.med === 'novel'))`); await wait(60);
  ok(run('medView') === 'novel' && run('docEmpty(doc)') && !run('fileName') && run('setting.medium') === 'novel', '확인하면 이 창에 새 소설 작품 (빈 것)');
  // 처음 쓰는 사람: 최근 작품이 비었을 때 [열기]만 말하지 않고 [새로 만들기]부터
  ok(/처음이면 위 \[새로 만들기\]/.test(run("I18N.ko['home.recent.none']")) && /Create new/.test(run("I18N.en['home.recent.none']")), '빈 최근 작품 안내: 처음이면 [새로 만들기]부터 (영어판도)');
  process.exit();
})();
