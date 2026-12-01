// 카메라 고르기 (나도리 견본 19장): 편집 메뉴·컷 메뉴·Ctrl+Shift+K, 그림·이름·연출 뜻 말풍선, 묶음(샷 크기·앵글·방향·구도), 누르면 연출 의도에 '카메라: 로우 앵글'
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
  const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(200);
  const n = run('CAMERA_SAMPLES.length');
  ok(n === 19 && run("CAMERA_SAMPLES.every(x => /^data:image\\/webp;base64,/.test(x.img) && x.ko && x.en && x.tip.ko && x.tip.en)"), `카메라 견본 ${n}장이 편집기 안에 (그림·한영 이름·연출 뜻)`);
  ok($('#m-edit #e-cam').dataset.tip.startsWith('카메라 고르기 (Ctrl+Shift+K)\n') && $('#e-cam').dataset.kbd === 'Ctrl+Shift+K', '편집 메뉴 [📷 카메라 고르기] (말풍선·단축키)');
  run(`doc.scenes[0].cuts[0].intent = '긴장'; render(); selectCut(0, 0);`);
  $('#e-cam').click();
  const cards = $$('#cam-list .cam-pick');
  ok($('#cam-dlg').open && cards.length === 19 && cards.every(c => c.querySelector('img') && c.dataset.tip.split('\n')[1]), '고르기 창: 19장, 그림과 말풍선(연출 뜻)');
  ok($$('#cam-list .cam-head').map(h => h.textContent).join() === '샷 크기,앵글 (높이),방향,구도', '묶음: 샷 크기 · 앵글 · 방향 · 구도');
  const low = cards.find(c => c.querySelector('b').textContent === '로우 앵글');
  ok(low && low.dataset.tip.startsWith('로우 앵글\n'), '로우 앵글 견본 (이름 + 연출 뜻)');
  low.click(); await wait();
  ok(!$('#cam-dlg').open && run('doc.scenes[0].cuts[0].intent') === '긴장\n카메라: 로우 앵글' && $('#rows tr[data-cut="0,0"] td.intent textarea').value.includes('카메라: 로우 앵글'), '누르면 고른 컷의 연출 의도에 "카메라: 로우 앵글" 한 줄');
  ok(run('buildCutPrompt(doc.scenes[0].cuts[0], [])').includes('카메라: 로우 앵글'), '그림 AI 요청에도 들어감');
  // 컷 메뉴
  $('#rows tr[data-cut="0,0"] .cut-more').click();
  const item = $$('#cut-ctx button').find(b => b.textContent === '카메라 고르기');
  ok(item && item.dataset.ic === '📷' && item.dataset.tip, '컷 메뉴에도 [카메라 고르기]');
  item.click();
  ok($('#cam-dlg').open && $('#cam-desc').textContent.includes('#1-1'), '컷 메뉴 → 그 컷의 카메라 고르기');
  $('#cam-close').click();
  // 단축키
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'K', ctrlKey: true, shiftKey: true, bubbles: true }));
  ok($('#cam-dlg').open, 'Ctrl+Shift+K 로 열기');
  // 영어판
  run(`$('#cam-dlg').close(); prefs.lang = 'en'; render(); openCamera(0, 0);`);
  ok($$('#cam-list .cam-pick b').some(b => b.textContent === 'Low angle') && $('#e-cam').textContent === 'Pick camera', '영어판 이름');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
