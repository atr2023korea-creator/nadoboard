// 말풍선 붓: balloon.html(테두리를 그려 SVG 말풍선 모양 만들기) + 편집기 작품 설정의 '말풍선 붓'
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const bHtml = fs.readFileSync(path.join(ROOT, 'balloon.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));

(async () => {
  /* ===== 1. 말풍선 만들기 화면 ===== */
  const errors = [], posted = [];
  const bdom = new JSDOM(bHtml, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/balloon.html',
    beforeParse(w) {
      const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => { }), set: (t, k, v) => { t[k] = v; return true; } });
      w.HTMLCanvasElement.prototype.getContext = () => ctx;
      w.HTMLCanvasElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 400 });
      w.addEventListener('message', e => posted.push(e.data));
    },
  });
  const bw = bdom.window, be = s => bw.eval(s), $b = s => bw.document.querySelector(s);
  bw.addEventListener('error', e => errors.push(e.message));
  await wait(80);
  ok(errors.length === 0, '말풍선 화면: 스크립트 오류 없음 ' + errors.join('|'));
  ok([...bw.document.querySelectorAll('button')].every(b => b.dataset.tip) && $b('#name').dataset.tip && $b('[data-k="smooth"]').dataset.tip && $b('#mirror').textContent === '좌우 대칭', '모든 버튼·조절기 말풍선, 한국어');
  const ko = Object.keys(be('I18N.ko')), en = Object.keys(be('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);

  // 계산: 닫힌 길, 0~100 상자, 좌우 대칭
  const circle = be('Array.from({ length: 40 }, (_, i) => [50 + 30 * Math.cos(i / 40 * 6.283), 50 + 20 * Math.sin(i / 40 * 6.283)])');
  bw.__c = circle;
  const svg = be(`buildSvg(__c, { smooth: 2, width: 2, mirror: false, dash: false, dark: false, tail: 'tri', pad: 16 })`);
  ok(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 100 100"/.test(svg) && /<path vector-effect="non-scaling-stroke" d="M[^"]+Z"/.test(svg), '결과는 뷰어와 같은 0~100 SVG, 선 굵기 고정 (non-scaling-stroke)');
  const nums = (/ d="([^"]+)"/.exec(svg)[1].match(/-?\d+(\.\d+)?/g) || []).map(Number);
  ok(Math.min(...nums) >= 0.9 && Math.max(...nums) <= 99.1 && Math.max(...nums) > 95 && Math.min(...nums) < 5, '상자를 가로·세로 꽉 채움 (글에 맞춰 늘어남)');
  ok(/data-pad="16 24"/.test(svg) && /data-tail="tri"/.test(svg) && /data-pts="/.test(svg), '글 여백·꼬리·다시 고칠 점을 함께 저장');
  bw.__half = be('Array.from({ length: 20 }, (_, i) => [50 + 35 * Math.sin(i / 19 * 3.1416), 50 - 40 * Math.cos(i / 19 * 3.1416)])');
  const m = be(`buildSvg(__half, { smooth: 0, width: 2, mirror: true, dash: true, dark: true, tail: 'none', pad: 20 })`);
  const mp = be(`(() => { const d = new DOMParser().parseFromString(${JSON.stringify(m)}, 'image/svg+xml'); return d.querySelector('path').getAttribute('d'); })()`);
  const xs = (mp.match(/-?\d+(\.\d+)?/g) || []).map(Number).filter((_, i) => i % 2 === 0);
  ok(Math.abs(Math.min(...xs) + Math.max(...xs) - 100) < 1.5, '좌우 대칭: 반쪽만 그려도 양쪽이 같게');
  ok(/stroke-dasharray/.test(m) && /fill="#111"/.test(m) && /data-dark="1"/.test(m) && /data-tail="none"/.test(m), '점선·검은 바탕·꼬리 없음');
  const back = be(`JSON.stringify(readSvg(${JSON.stringify(m)}).o)`);
  ok(back === JSON.stringify({ smooth: 0, width: 2, mirror: true, dash: true, dark: true, tail: 'none', pad: 20 }), '저장한 SVG에서 설정을 그대로 다시 읽음');

  // 손으로 그리기 → 완료
  const ptr = (type, x, y) => { const e = new bw.MouseEvent(type, { clientX: x, clientY: y, bubbles: true, button: 0 }); Object.defineProperty(e, 'pointerId', { value: 1 }); $b('#pad').dispatchEvent(e); };
  $b('#done').click();
  ok(!posted.some(p => p?.type === 'nado-balloon-done') && $b('#msg').textContent === '먼저 테두리를 그려 주세요', '안 그리고 [완료]하면 안내');
  ptr('pointerdown', 200, 40);
  for (let i = 1; i <= 24; i++) { const a = -Math.PI / 2 + i / 24 * Math.PI * 2; ptr('pointermove', 200 + 160 * Math.cos(a), 200 + 120 * Math.sin(a)); }
  ptr('pointerup', 200, 40);
  ok(be('raw.length') > 20 && $b('#pv-short svg.shape') && $b('#pv-long .tx').textContent.length > 10, '그리면 미리보기 (짧은 글·긴 글)');
  $b('#done').click();
  ok($b('#msg').textContent === '이름을 써 주세요', '이름이 없으면 안내');
  $b('#name').value = '내 구름'; $b('#done').click(); await wait();
  const done = posted.find(p => p?.type === 'nado-balloon-done');
  ok(done && done.name === '내 구름' && done.svg.includes('data-nado-balloon'), '[완료]: 이름과 SVG를 편집기로 보냄');

  /* ===== 2. 편집기 ===== */
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.Blob = globalThis.Blob; } });
  const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
  let n = 0; w.URL.createObjectURL = () => 'blob:x' + (n++);
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(200);
  const add = $('#b-addballoon');
  ok(add && !add.hidden && add.textContent === '+ 말풍선 만들기' && add.dataset.tip.startsWith('말풍선 만들기\n'), '작품 설정에 [+ 말풍선 만들기] 버튼과 말풍선');
  add.click();
  const frame = $('#draw-box iframe');
  ok(frame && frame.getAttribute('src') === 'balloon.html?lang=ko' && $('#draw-title').textContent === '말풍선 만들기', '말풍선 만들기 화면을 틀로 엶');
  const sent = []; frame.contentWindow.postMessage = m => sent.push(m);
  const fromFrame = data => w.dispatchEvent(new w.MessageEvent('message', { data, source: frame.contentWindow }));
  fromFrame({ type: 'nado-draw-ready' }); await wait();
  ok(sent[0] && sent[0].type === 'nado-balloon-open' && sent[0].svg === null, '새 말풍선은 빈 화면으로');
  fromFrame({ type: 'nado-balloon-done', svg: done.svg, name: '내: 구름' }); await wait();
  ok(run('setting.balloons.length') === 1 && run('setting.balloons[0].name') === '내  구름' && run('setting.balloons[0].img.blob.type') === 'image/svg+xml' && $('#s-balloons .balloon img'), '완료하면 말풍선 붓 목록에 (이름의 쌍점은 뺌)');
  ok($('#toast').textContent === '말풍선 붓을 넣었어요: 내  구름' && !$('#setting').hidden, '작품 설정이 열리고 알림');
  ok([...w.document.querySelectorAll('#s-balloons button')].every(b => b.dataset.tip), '목록의 고치기·지우기 말풍선');
  const text = run('serializeSetting()');
  ok(text.includes('\n## 말풍선\n- 내 구름: ![](assets/말풍선_내_구름.svg)') || text.includes('\n## 말풍선\n- 내  구름: ![](assets/말풍선_내_구름.svg)'), '작품설정.md: ## 말풍선, 한 줄에 하나 (경로만)');
  const parsed = run(`JSON.stringify(parseSetting(serializeSetting()).setting.balloons.map(b => [b.name, b.img.path]))`);
  ok(parsed === JSON.stringify([['내  구름', 'assets/말풍선_내_구름.svg']]), '다시 읽으면 말풍선 붓 그대로');
  ok(run(`JSON.stringify(parseSetting('## Balloons\\n- spiky: ![](assets/balloon_spiky.svg)\\n').setting.balloons.map(b => b.name))`) === '["spiky"]', '영어 파일 Balloons 절도 읽음');
  // 고쳐 그리기: 저장된 SVG째 다시 엶
  [...w.document.querySelectorAll('#s-balloons button')].find(b => b.textContent === '✎').click();
  const f2 = $('#draw-box iframe'), sent2 = []; f2.contentWindow.postMessage = m => sent2.push(m);
  w.dispatchEvent(new w.MessageEvent('message', { data: { type: 'nado-draw-ready' }, source: f2.contentWindow })); await wait(80);
  ok(sent2[0] && sent2[0].svg === done.svg && sent2[0].name === '내  구름', '고쳐 그리기: 저장된 SVG와 이름으로 다시 엶');
  w.dispatchEvent(new w.MessageEvent('message', { data: { type: 'nado-balloon-done', svg: done.svg, name: '큰 구름' }, source: f2.contentWindow })); await wait();
  ok(run('setting.balloons.length') === 1 && run('setting.balloons[0].name') === '큰 구름', '고치면 그 자리에서 바뀜 (새로 늘지 않음)');
  ok(!run('buildCutPrompt(doc.scenes[0].cuts[0], [])').includes('말풍선_'), '그림 AI 요청에는 말풍선 붓을 보내지 않음 (토큰 최소)');
  const eko = Object.keys(run('I18N.ko')), een = Object.keys(run('I18N.en'));
  ok(eko.length === een.length && eko.every(k => een.includes(k)), `편집기 번역 짝 (ko ${eko.length}, en ${een.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
