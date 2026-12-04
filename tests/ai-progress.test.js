// AI 진행 표시: 실행 버튼과 탭 머리에 왼쪽부터 색 채우기(게이지 바 없음), 말풍선 '진행 중 · 약 N초 남음', 여러 개 '끝난 수/전체',
// 실패 빨간색, 다른 탭에서 끝나면 탭에 작은 표시(열면 지움), 다시 그려도 이어서(data-ai-key), Claude 요청은 대기열(앞 요청을 끊지 않음)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/' });
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
const pct = n => parseFloat(n.style.getPropertyValue('--ai-p')) || 0;
(async () => {
  await wait(200);
  // 1. 버튼 하나: 예상 시간으로 채우고, 말풍선에 남은 시간
  const b = w.document.createElement('button'); b.dataset.tip = '시험 버튼\n설명'; $('#pane-conti').append(b); w.__b = b;
  run(`window.__h = aiProgress(__b, { est: 400 })`); w.__t0 = Date.now();
  ok(b.classList.contains('ai-run') && run('aiTabOf(__b)') === 'conti', '실행하면 버튼에 채우기 시작 (탭: 콘티 표)');
  await wait(220);
  run('aiTick()'); const p1 = pct(b);
  ok(p1 > 20 && p1 <= 90 && /^시험 버튼\n설명\n진행 중 · /.test(b.dataset.tip), `예상 시간에 맞춰 채움 (${p1}%), 말풍선에 "진행 중 · …"`);
  await wait(400);
  ok(pct(b) === 90 && b.dataset.tip.endsWith('예상보다 오래 걸려요. 아직 쓰는 중이에요') && b.classList.contains('ai-wait'), '예상 시간이 지나면 90%에서 "예상보다 오래 걸려요"');
  run('__h.done()');
  ok(pct(b) === 100 && b.dataset.tip.endsWith('끝났어요'), '끝나면 100%');
  await wait(800);
  ok(!b.classList.contains('ai-run') && !b.style.getPropertyValue('--ai-p') && b.dataset.tip === '시험 버튼\n설명', '잠시 뒤 원래대로 (말풍선도)');
  // 2. 실패: 빨간색 잠깐
  run(`window.__h = aiProgress(__b, { est: 1000 }); __h.fail()`);
  ok(b.classList.contains('ai-fail') && b.dataset.tip.endsWith('실패했어요'), '실패하면 빨간색 (ai-fail)');
  await wait(1600);
  ok(!b.classList.contains('ai-run'), '실패 표시도 잠시 뒤 사라짐');
  // 3. 여러 개: 끝난 수/전체
  run(`window.__h = aiProgress(__b, { est: 100000 }); __h.step(1, 4)`);
  ok(pct(b) >= 25 && pct(b) < 30 && b.dataset.tip.includes('1/4개 끝남 · 진행 중 · 약'), '여러 컷: 끝난 수/전체로 채움 (1/4 → 25%)');
  run('__h.cancel()'); await wait(20);
  ok(!b.classList.contains('ai-run'), '취소하면 바로 원래대로');
  // 4. 탭 머리: 다른 탭에 있어도 보이고, 끝나면 작은 표시, 열면 지움
  run(`showTab('conti'); window.__h = aiProgress(null, { tab: 'chars', est: 100000 }); window.__h2 = aiProgress(null, { tab: 'chars', est: 1000 })`);
  await wait(300);
  const tab = $('#tab-chars');
  ok(tab.classList.contains('ai-run') && pct(tab) < 1 && tab.dataset.tip.includes('AI 작업 2개 진행 중'), '탭 머리도 채움 (여러 개면 가장 늦은 것), 말풍선 "AI 작업 2개 진행 중"');
  run('__h.done(); __h2.done()'); await wait(800);
  ok(!tab.classList.contains('ai-run') && tab.classList.contains('ai-mark') && tab.dataset.tip.endsWith('AI 작업이 끝났어요 · 이 탭을 열면 표시가 지워져요'), '다른 탭에서 끝나면 탭에 작은 완료 표시');
  run(`showTab('chars')`);
  ok(!tab.classList.contains('ai-mark') && tab.dataset.tip === run(`t('tip.tab.chars')`), '그 탭을 열면 표시를 지움');
  run(`showTab('conti'); window.__h = aiProgress(null, { tab: 'syn' }); __h.fail()`); await wait(1600);
  ok($('#tab-syn').classList.contains('ai-mark-fail'), '실패면 빨간 표시');
  run(`showTab('conti')`);
  // 5. 다시 그려져도 이어서 (data-ai-key)
  run(`window.__ch = { name: '민수' }; window.__h = aiProgress(null, { key: aiKey(__ch, 'img'), tab: 'chars', est: 100000 })`);
  const nb = w.document.createElement('button'); nb.dataset.tip = '이미지 만들기'; nb.dataset.aiKey = run(`aiKey(__ch, 'img')`); $('#pane-conti').append(nb);
  await wait(300);
  ok(nb.classList.contains('ai-run') && run(`aiKey(__ch, 'img')`) === run(`aiKey(__ch, 'img')`) && run(`aiKey({}, 'img')`) !== nb.dataset.aiKey, '새로 그린 버튼도 같은 작업이면 이어서 채움');
  run('__h.done()'); await wait(800);
  // 6. 걸린 시간 기록 → 다음 예상
  run(`aiRecord('image', 10000)`);
  ok(run(`aiEst('image')`) === 10000 && run(`aiEst('claude:review')`) === 20000, '걸린 시간을 기록해 다음 예상에 씀 (처음엔 기본값)');
  // 7. Claude 요청 대기열: 겹쳐도 앞 요청을 끊지 않고 차례로
  const order = [];
  run(`sampleFn = async (input, o) => { __order.push('start ' + input); await new Promise((r, j) => { const t = setTimeout(r, 120); o.signal.addEventListener('abort', () => { clearTimeout(t); j({ code: 'cancelled' }); }); }); __order.push('end ' + input); return { text: 'A-' + input }; }`.replace(/__order/g, '__order')); w.__order = order;
  const s1 = w.document.createElement('div'), s2 = w.document.createElement('div'), b1 = w.document.createElement('button'), b2 = w.document.createElement('button');
  Object.assign(w, { __s1: s1, __s2: s2, __b1: b1, __b2: b2 }); $('#pane-conti').append(b1, b2);
  const r1 = run(`runClaude('1', { status: __s1, busy: [__b1] })`), r2 = run(`runClaude('2', { status: __s2, busy: [__b2] })`);
  await wait(30);
  ok(s2.textContent === '앞의 요청이 끝나면 이어서 시작해요' && b2.dataset.tip?.includes('차례를 기다리는 중') && b1.classList.contains('ai-run'), '두 번째 요청은 기다림 (상태·말풍선), 첫 번째는 채우는 중');
  const [a1, a2] = [await r1, await r2];
  ok(a1 === 'A-1' && a2 === 'A-2' && order.join(',') === 'start 1,end 1,start 2,end 2', '앞 요청을 끊지 않고 차례로 처리');
  // 기다리는 중에 멈추면 그 요청만 취소
  const stop = w.document.createElement('button'); w.__stop = stop;
  const r3 = run(`runClaude('3', { status: __s1 })`), r4 = run(`runClaude('4', { status: __s2, stopBtn: __stop })`);
  await wait(20); stop.click();
  ok(await r3 === 'A-3' && await r4 === null && !order.includes('start 4'), '기다리던 요청을 멈추면 그것만 취소');
  // 8. 실제 버튼 연결: 캐릭터 시트의 [이미지 만들기], 컷의 그림 버튼에 data-ai-key
  run(`setting.characters = [Object.assign(newChar('민수'), { look: '단발' })]; showTab('chars')`);
  const mk = [...w.document.querySelectorAll('#setting button')].find(x => x.dataset.aiKey?.startsWith('img:'));
  ok(mk && mk.dataset.aiKey === run(`aiKey(setting.characters[0], 'img')`), '캐릭터 시트 [이미지 만들기]는 그 캐릭터의 진행을 이어 받음');
  run(`showTab('conti'); render()`);
  ok([...w.document.querySelectorAll('#pane-conti button')].some(x => x.dataset.aiKey === run(`aiKey(doc.scenes[0].cuts[0], 'img')`)), '컷의 [그림 만들기]도 그 컷의 진행을 이어 받음');
  // 9. 테마 색·움직임 줄이기·문구
  ok(/\.ai-run\{background-image:linear-gradient\(100deg,[^}]*\),linear-gradient\(90deg,color-mix\(in srgb,var\(--c-ai\)/.test(html) && /@media \(prefers-reduced-motion:no-preference\)\{\.ai-run\.ai-wait\{animation/.test(html), '테마 색(--c-ai)으로 채우고, 깜빡임은 움직임 줄이기 설정을 지킴');
  run(`prefs.lang = 'en'; applyStatic()`);
  ok(run(`t('ai.prog.left', { s: 5 })`) === 'In progress · about 5s left', '영어판 문구');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
// 도는 동안 빛이 지나감(shimmer), 움직임 줄이기면 느리고 약하게, 끝나거나 실패하면 멈춤 (대표님 2026-12-01)
{
  const h2 = require('fs').readFileSync(require('path').join(__dirname, '..', 'nadoboard.html'), 'utf8');
  const ok2 = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
  ok2(/\.ai-run\{background-image:linear-gradient\(100deg,transparent 40%,var\(--ai-shine\) 50%,transparent 60%\),/.test(h2) && /animation:aiShine 1\.8s linear infinite/.test(h2) && /@keyframes aiShine\{from\{background-position:100% 0,0 0\}to\{background-position:0% 0,0 0\}\}/.test(h2), 'AI가 도는 동안 게이지 위로 왼쪽→오른쪽 빛이 지나감 (탭·버튼 같은 .ai-run)');
  ok2(/@media \(prefers-reduced-motion:reduce\)\{\.ai-run\{animation-duration:5s;--ai-shine:rgba\(255,255,255,\.18\)\}\}/.test(h2), '움직임 줄이기: 느리고 약하게');
  ok2(/\.ai-run\.ai-done\{animation:none/.test(h2) && /\.ai-run\.ai-fail\{[^}]*animation:none/.test(h2) && /#b-askc\.ai-run\{[^}]*animation:aiShineAsk/.test(h2) && h2.includes("n.classList.toggle('ai-done', st === 'done')"), '끝나거나 실패하면 멈춤, 가운데 [AI에게 묻기]도 빛');
}
