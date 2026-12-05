// 2026-12-05 점검(워드·포토샵과 비교): Ctrl+Z가 글 칸 안의 글자만 되돌렸고, 컷·씬 지우기·옮기기·AI가 바꾼 글은 되돌릴 수 없었다.
// → 문서 단위 되돌리기·다시 하기 (편집 > 되돌리기 Ctrl+Z / 다시 하기 Ctrl+Y·Ctrl+Shift+Z).
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const mk = () => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; } }).window;
(async () => {
  const w = mk(); await wait(250);
  const $ = s => w.document.querySelector(s), run = s => w.eval(s);
  const key = (target, k, o = {}) => target.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, ctrlKey: true, bubbles: true, cancelable: true, ...o }));
  run(`window.__autoAsk = true; ask = () => Promise.resolve(true)`);
  ok($('#e-undo') && $('#e-redo') && $('#e-undo').dataset.tip.startsWith('되돌리기 (Ctrl+Z)\n') && $('#e-redo').dataset.tip.startsWith('다시 하기'), '편집 메뉴에 되돌리기·다시 하기 (말풍선)');
  ok($('#e-undo').disabled && $('#e-redo').disabled, '처음에는 둘 다 꺼져 있음');

  // 글 쓰기 → 컷 지우기 → Ctrl+Z 로 컷이 돌아옴 → 한 번 더 → 글도 돌아옴
  run(`addCut(); addCut()`); await wait(900);
  ok(run('doc.scenes[0].cuts.length') === 3 && !$('#e-undo').disabled, '컷 넣기도 되돌릴 수 있는 단계');
  const typed = (x, v) => { x.value = v; x.dispatchEvent(new w.InputEvent('input', { bubbles: true, inputType: 'insertText', data: v.slice(-1) })); };
  let ta = $('#rows textarea'); ta.focus(); typed(ta, '첫 컷'); typed(ta, '첫 컷 장면'); await wait(900);
  const steps = run('undoStack.length');
  run(`removeCut(0, 2)`); await wait(50); await wait(900);
  ok(run('doc.scenes[0].cuts.length') === 2 && run('undoStack.length') === steps + 1, '잇달아 친 글은 한 단계, 컷 지우기는 다음 단계');
  key(w.document.body, 'z');
  ok(run('doc.scenes[0].cuts.length') === 3 && run("doc.scenes[0].cuts[0].scene") === '첫 컷 장면', 'Ctrl+Z (칸 밖): 지운 컷이 돌아옴');
  ta = $('#rows textarea'); ta.focus();
  const ev = key(ta, 'z');
  ok(run("doc.scenes[0].cuts[0].scene") === '' && !ev, 'Ctrl+Z (표 글 칸 안): 문서 단위로 글도 되돌림 (기본 동작 막음)');
  key(w.document.body, 'y');
  ok(run("doc.scenes[0].cuts[0].scene") === '첫 컷 장면', 'Ctrl+Y: 다시 하기');
  key(w.document.body, 'z', { shiftKey: true });
  ok(run('doc.scenes[0].cuts.length') === 2 && $('#e-redo').disabled, 'Ctrl+Shift+Z: 다시 하기 (끝까지)');
  ok(run('dirty') && /^● /.test($('#fname').textContent), '되돌리면 저장 안 한 상태로 표시');

  // 새로 고치면 다시 하기 목록은 비움
  run('undoApply(-1)'); ok(!$('#e-redo').disabled, '되돌린 뒤 다시 하기 켜짐');
  run(`doc.scenes[0].cuts[0].intent = '새 의도'; touch()`); await wait(900);
  ok($('#e-redo').disabled, '되돌린 뒤 새로 고치면 다시 하기 목록은 비움 (워드와 같음)');

  // 씬 옮기기도 되돌림
  run(`addScene(); doc.scenes[1].heading = '둘째 씬'; touch()`); await wait(900);
  run('moveScene(1, -1)'); await wait(900);
  ok(run('doc.scenes[0].heading') === '둘째 씬', '씬 옮김');
  $('#e-undo').click();
  ok(run('doc.scenes[1].heading') === '둘째 씬', '편집 > 되돌리기: 씬 순서가 돌아옴');

  // 시놉시스 같은 다른 글 칸에서는 그 칸의 기본 되돌리기 (문서를 건드리지 않음)
  const n = run('undoStack.length');
  const syn = $('#s-synopsis') || $('#syn-text') || [...w.document.querySelectorAll('textarea')].find(x => !x.closest('#rows, #novel-body'));
  const ev2 = key(syn, 'z');
  ok(ev2 && run('undoStack.length') === n, '시놉시스·설정 글 칸의 Ctrl+Z 는 그 칸 몫 (가로채지 않음)');

  // 바뀐 것이 없는 touch()(설정만 고침)는 단계로 치지 않음
  run('touch()'); await wait(900);
  ok(run('undoStack.length') === n, '이 화가 그대로면 되돌리기 단계가 늘지 않음');

  // 그림은 복사하지 않고 같은 것을 가리킴
  run(`doc.scenes[0].cuts[0].sketch = { src: 'blob:x', path: 'assets/a.png', saved: true }; touch()`); await wait(900);
  run(`doc.scenes[0].cuts[0].scene = '그림 뒤'; touch()`); await wait(900);
  const same = run(`(() => { const im = doc.scenes[0].cuts[0].sketch; undoApply(-1); return doc.scenes[0].cuts[0].sketch === im; })()`);
  ok(same && run("doc.scenes[0].cuts[0].scene") !== '그림 뒤', '되돌려도 그림은 같은 것 (글만 되돌림)');

  // AI가 일하는 중에는 되돌리지 않음 (뒤에서 쓰는 글이 사라지지 않게)
  run(`aiRuns.add({ state: 'run', kind: 'x' })`);
  const r = run('undoApply(-1)');
  ok(r === false && $('#prob-dlg').open && /AI가 이 화에서 일하는 중/.test($('#prob-dlg').textContent), 'AI가 일하는 중엔 가운데 창으로 안내하고 되돌리지 않음');
  run(`aiRuns.clear(); $('#prob-close').click()`);

  // 다른 화를 열면 되돌리기는 처음부터
  const ep2 = fs.readFileSync(path.join(__dirname, '..', 'samples', '나도웹툰', '나도웹툰_2화.ndc'), 'utf8');
  run(`doc = parseNdc(${JSON.stringify(ep2)}); doc.scenes[0].cuts[0].scene = '다른 화'; render()`);
  ok($('#e-undo').disabled && $('#e-redo').disabled && run('undoStack.length') === 0, '다른 화를 열면 되돌리기 목록을 비움 (다른 화로 섞이지 않음)');
  run(`doc.scenes[0].cuts[0].scene = '고침'; touch()`); await wait(900);
  run('undoApply(-1)');
  ok(run("doc.scenes[0].cuts[0].scene") === '다른 화', '연 화의 처음 모습까지 되돌림');

  // 데스크톱판 앱 메뉴의 글자 되돌리기는 편집기 것과 겹치므로 빼야 함
  ok(/!\/\^role:\(undo\|redo\)\$\/\.test\(x\.action\)/.test(html), '데스크톱 앱 메뉴의 되돌리기·다시 하기 중복 빼기');
  process.exit();
})();
