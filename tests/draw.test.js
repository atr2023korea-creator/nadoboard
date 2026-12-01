// 그리기 화면: 컷의 [✏ 그리기] → draw.html(Klecks 그림판) 틀 → [제출]한 그림이 콘티로
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const drawHtml = fs.readFileSync(path.join(ROOT, 'draw.html'), 'utf8');
const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window;
w.Element.prototype.scrollIntoView = () => {};
w.URL.createObjectURL = () => 'blob:x';
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { if (!this.open) return; this.open = false; this.dispatchEvent(new w.Event('close')); };
w.addEventListener('error', e => errors.push(e.message));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const $ = s => w.document.querySelector(s);
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const run = s => w.eval(s);

setTimeout(async () => {
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));
  run('shrink = async b => b'); // 시험 환경에는 그림을 줄이는 캔버스가 없다

  // 1. 컷마다 그리기 버튼
  const drawBtn = [...w.document.querySelectorAll('#rows .sketch button')].find(b => b.textContent === '✏ 그리기');
  ok(!!drawBtn && drawBtn.dataset.tip.startsWith('그리기\n'), '빈 콘티 칸에 [✏ 그리기] 버튼과 말풍선');
  drawBtn.click();
  const frame = $('#draw-box iframe');
  ok(!$('#draw-wrap').hidden && w.document.body.classList.contains('drawing'), '누르면 그리기 화면이 화면 전체로 열림');
  ok(frame && frame.getAttribute('src') === 'draw.html?lang=ko' && $('#draw-title').textContent === '#1-1 콘티 그리기', '틀에 draw.html (언어 함께), 제목에 컷 번호');
  ok(!!$('#b-draw-close').dataset.tip, '닫기 버튼 말풍선');

  // 2. 그리기 화면이 준비되면 빈 캔버스로 열라고 보냄
  const sent = [];
  frame.contentWindow.postMessage = (m, o) => sent.push([m, o]);
  const fromFrame = data => w.dispatchEvent(new w.MessageEvent('message', { data, source: frame.contentWindow }));
  fromFrame({ type: 'nado-draw-ready' }); await wait();
  ok(sent.length === 1 && sent[0][0].type === 'nado-draw-open' && sent[0][0].image === null && sent[0][0].width === 800 && sent[0][0].layer === '콘티', '준비되면 열기 요청 (빈 콘티면 새 캔버스 800×1000)');
  // 다른 곳에서 온 말은 무시
  w.dispatchEvent(new w.MessageEvent('message', { data: { type: 'nado-draw-done', png: new w.Blob(['x'], { type: 'image/png' }) }, source: null }));
  await wait();
  ok(run('doc.scenes[0].cuts[0].sketch') === null && !$('#draw-wrap').hidden, '그리기 틀이 아닌 곳에서 온 말은 무시');

  // 3. [제출] → 콘티로
  fromFrame({ type: 'nado-draw-done', png: new w.Blob(['png'], { type: 'image/png' }) }); await wait();
  ok($('#draw-wrap').hidden && !$('#draw-box iframe') && !w.document.body.classList.contains('drawing'), '제출하면 그리기 화면이 닫힘');
  ok(run('doc.scenes[0].cuts[0].sketch.blob.type') === 'image/png' && $('#toast').textContent === '그린 그림을 #1-1 콘티로 넣었어요', '그린 그림이 이 컷의 콘티로 들어감');
  ok(run('serialize()').includes('#### 콘티\n![](assets/1화_1-1_콘티.png)'), '.ndc에는 콘티 그림 경로만 (그림은 assets/)');

  // 4. 고쳐 그리기: 지금 콘티를 보냄
  const redraw = $('#rows .sketch .draw-x');
  ok(!!redraw && redraw.dataset.tip.startsWith('고쳐 그리기\n'), '콘티가 있으면 [✏] 고쳐 그리기 버튼');
  redraw.click();
  const f2 = $('#draw-box iframe'), sent2 = [];
  f2.contentWindow.postMessage = m => sent2.push(m);
  w.dispatchEvent(new w.MessageEvent('message', { data: { type: 'nado-draw-ready' }, source: f2.contentWindow })); await wait();
  ok(sent2[0]?.image?.type === 'image/png', '고쳐 그리기는 지금 콘티 그림을 보냄');

  // 5. 닫기: 확인하고 닫음, 콘티는 그대로
  w.__autoAsk = false; $('#b-draw-close').click(); await wait();
  ok(!$('#draw-wrap').hidden, '닫기에서 "아니요"면 계속 그림');
  w.__autoAsk = true; $('#b-draw-close').click(); await wait();
  ok($('#draw-wrap').hidden && run('!!doc.scenes[0].cuts[0].sketch'), '닫기에서 "예"면 닫히고 콘티는 그대로');
  delete w.__autoAsk;

  // 6. 아티팩트(Claude 안)에는 draw.html이 없으니 버튼을 숨김
  run('window.claude = {}; render();');
  ok(![...w.document.querySelectorAll('#rows .sketch button')].some(b => /✏/.test(b.textContent)), 'Claude 안(아티팩트)에서는 그리기 버튼 숨김');
  run('delete window.claude; render();');

  // 7. draw.html: Klecks를 열고, [제출]하면 PNG를 나도보드로 보냄
  const code = /<body>\s*<script>([\s\S]*?)<\/script>/.exec(drawHtml)[1];
  const posted = [], listeners = {};
  let params = null, project = null;
  const parentWin = { postMessage: (m, o) => posted.push([m, o]) };
  const fakeWin = { parent: parentWin, addEventListener: (t, f) => { listeners[t] = f; } };
  class Klecks { constructor(p) { params = p; } openProject(p) { project = p; } async getPNG() { return 'PNG'; } initError(e) { throw new Error(e); } }
  const doc = new JSDOM('').window.document;
  new Function('window', 'Klecks', 'document', 'createImageBitmap', code)(fakeWin, Klecks, doc, async () => ({ width: 300, height: 200 }));
  ok(posted[0][0].type === 'nado-draw-ready' && posted[0][1] === '*', 'draw.html: 열리면 "준비됨"을 보냄');
  listeners.message({ source: {}, data: { type: 'nado-draw-open', image: null } });
  ok(params === null, 'draw.html: 나도보드가 아닌 곳에서 온 말은 무시');
  listeners.message({ source: parentWin, data: { type: 'nado-draw-open', image: null, width: 800, height: 1000, layer: '콘티' } });
  await wait();
  ok(project && project.width === 800 && project.layers.map(l => l.name).join(',') === 'Background,콘티' && project.layers[0].image.fill === '#fff', 'draw.html: 빈 캔버스 = 흰 배경 + 콘티 레이어');
  let done = false;
  await params.onSubmit(() => { done = true; }, () => {});
  ok(done && posted[1][0].type === 'nado-draw-done' && posted[1][0].png === 'PNG', 'draw.html: [제출]하면 PNG를 나도보드로');
  ok(/<script src="vendor\/klecks\/embed\.js"><\/script>/.test(drawHtml) && fs.existsSync(path.join(ROOT, 'vendor', 'klecks', 'embed.js')) && fs.existsSync(path.join(ROOT, 'vendor', 'klecks', 'LICENSE')), 'Klecks 끼워 넣기판과 라이선스가 vendor/klecks/에 있음');

  // 철칙
  run(`prefs.lang = 'en'; addCut();`);
  ok([...w.document.querySelectorAll('#rows .sketch button')].some(b => b.textContent === '✏ Draw'), '영어판 그리기 버튼');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  const noTip = [...w.document.querySelectorAll('button')].filter(b => !b.dataset.tip && !b.closest('#picker-list') && !b.classList.contains('mb') && !['picker-cancel', 'prefs-close'].includes(b.id));
  ok(noTip.length === 0, '모든 버튼 말풍선 ' + noTip.map(b => b.id || b.textContent).join('|'));
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join('|'));
}, 300);
