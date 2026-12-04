// 그림 크게 보기·오른쪽 창(미리보기/속성 탭, 최대화, 넓게 조절)·다시 만들기/고쳐서 다시/이걸로 쓰기 (image-view)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const posts = [];
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/',
  beforeParse(w) {
    w.Blob = globalThis.Blob;
    w.fetch = async (url, o = {}) => {
      const p = url.replace(/^https?:\/\/[^/]+/, ''), res = (status, j) => ({ ok: status < 400, status, json: async () => j, blob: async () => new Blob(['png2'], { type: 'image/png' }) });
      if (p === '/v1/ai/image') { posts.push(JSON.parse(o.body)); return res(200, { assetId: 'a' + posts.length, credits: 90 }); }
      if (p.startsWith('/v1/assets/')) return res(200, {});
      return res(404, { error: 'not_found' });
    };
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
let n = 0; w.URL.createObjectURL = () => 'blob:' + (n++);
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
const click = x => x.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
const dbl = x => x.dispatchEvent(new w.MouseEvent('dblclick', { bubbles: true }));
(async () => {
  await wait(200);
  w.__autoAsk = true;
  run(`setPane('prev', true, false)`);
  // 1. 머리: [미리보기][속성] 탭, [최대화]
  ok($('#prev-h').getAttribute('role') === 'tab' && $('#prop-h').textContent === 'AI' && ['#prev-h', '#prop-h', '#prev-max', '#prev-close'].every(s => $(s).dataset.tip), '오른쪽 창 머리: [미리보기][속성] 탭, [최대화]·[✕] (말풍선)');
  click($('#prop-h'));
  ok(!$('#prop-body').hidden && $('#prev-body').hidden && $('#prop-h').classList.contains('on') && $('#prop-body').textContent.includes('#1-1 컷') && $('#prop-fb'), '[속성] 탭: 고른 컷의 빠른 설정과 피드백 칸');
  click($('#prev-h'));
  ok($('#prop-body').hidden && !$('#prev-body').hidden, '[미리보기] 탭으로 돌아옴');
  click($('#prev-max'));
  ok(w.document.body.classList.contains('prev-max'), '[최대화]: 가운데를 덮고 전체로');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  ok(!w.document.body.classList.contains('prev-max'), 'Esc 로 돌아옴');
  ok(run(`setW('r', 900)`) === Math.max(320, w.innerWidth - 360) && run(`setW('r', 100)`) === 220, `오른쪽 창 너비 범위를 넓힘 (최대 화면-360px, 최소 220px)`);
  // 2. 컷 결과 그림: 누르면 오른쪽에 크게, 두 번이면 전체 보기
  run(`const c = doc.scenes[0].cuts[0]; c.scene = '옥상'; c.prompt = 'a rooftop'; c.open = true;
    c.results.push({ img: imgFromBlob(new Blob(['p1'], { type: 'image/png' })), role: '', note: '', gen: { prompt: 'a rooftop, night' } }, { img: imgFromBlob(new Blob(['p2'], { type: 'image/png' })), role: '', note: '' }); render();`);
  const pics = $$('.gen-row img');
  ok(pics.length === 2, '결과 그림 2장');
  click(pics[0]); await wait();
  ok($('#prev-body .prev-big img') && $('#prev-body .pb-cap').textContent.includes('1/2') && $('#prev-seg').hidden, '그림을 누르면 오른쪽 창에 크게 (1/2)');
  const acts = $$('#prev-body .prev-big .syn-actions button').map(b => b.textContent);
  ok(['⛶ 전체 보기', 'AI 다시 만들기', 'AI로 고쳐서 다시', '✓ 이걸로 쓰기', '미리보기로'].every(x => acts.includes(x)) && $$('#prev-body .prev-big button').every(b => b.dataset.tip), '크게 보기 버튼: 전체 보기·다시 만들기·고쳐서 다시·이걸로 쓰기 (말풍선)');
  click($('#prev-body .pb-nav.r')); await wait();
  ok($('#prev-body .pb-cap').textContent.includes('2/2'), '로 넘기기');
  dbl(pics[0]); await wait();
  ok($('#view-dlg').open && $('#view-cap').textContent.includes('1/2'), '두 번 누르면 화면 가득 (전체 보기)');
  $('#view-dlg').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  ok($('#view-cap').textContent.includes('2/2'), '전체 보기: → 로 다음 그림');
  click($('#view-in'));
  ok($('#view-cap').textContent.includes('125%') && ['#view-prev', '#view-next', '#view-in', '#view-out', '#view-fit', '#view-close'].every(s => $(s).dataset.tip), '확대 (＋) · 모든 버튼 말풍선');
  click($('#view-close'));
  ok(!$('#view-dlg').open, '닫기');
  // 3. 고쳐서 다시: 피드백이 없으면 속성 탭으로
  run(`nado.token = 'tok'; nado.credits = 100; nado.api = 'http://localhost:8787'`);
  click(pics[0]); await wait();
  click($$('#prev-body .prev-big button').find(b => b.textContent === 'AI로 고쳐서 다시')); await wait(80);
  ok(!$('#prop-body').hidden && !posts.length && $('#toast').textContent.includes('피드백'), '피드백이 없으면 속성 탭의 피드백 칸으로');
  $('#prop-fb').value = '눈을 더 크게'; $('#prop-fb').dispatchEvent(new w.Event('input'));
  await run(`regenImage({ kind: 'cut', cut: doc.scenes[0].cuts[0], si: 0, ci: 0, arr: doc.scenes[0].cuts[0].results, j: 0 }, true)`); await wait();
  const p1 = posts[0];
  ok(p1 && p1.prompt.startsWith('a rooftop, night\n') && p1.prompt.includes('눈을 더 크게') && p1.refs?.length === 1 && p1.refs[0].type === 'image/png' && p1.refs[0].data === Buffer.from('p1').toString('base64'), '고쳐서 다시: 원래 프롬프트 + 피드백, 지난 그림을 참고 그림(refs)으로');
  const res = run('doc.scenes[0].cuts[0].results');
  ok(res.length === 3 && res[2].note === '고쳐서 다시 만듦' && res[2].gen.prompt === 'a rooftop, night' && $('#prev-body .pb-cap').textContent.includes('3/3'), '새 그림은 옆에 쌓고 (지난 그림 그대로), 크게 보기에 새 그림');
  // 다시 만들기
  await run(`regenImage({ kind: 'cut', cut: doc.scenes[0].cuts[0], si: 0, ci: 0, arr: doc.scenes[0].cuts[0].results, j: 1 }, false)`); await wait();
  ok(posts[1].prompt.startsWith('a rooftop, no blood, no injury, not looking at the camera, eyes on someone or something within the scene. ') && posts[1].prompt.includes('not photorealistic') && !posts[1].refs && run('doc.scenes[0].cuts[0].results.length') === 4, '다시 만들기: 같은 프롬프트(없으면 컷 프롬프트)로 한 장 더');
  // 이걸로 쓰기
  run(`useImage({ kind: 'cut', cut: doc.scenes[0].cuts[0], si: 0, ci: 0, arr: doc.scenes[0].cuts[0].results, j: 2 })`);
  ok(run('doc.scenes[0].cuts[0].results[2].role') === '채택' && run('doc.scenes[0].cuts[0].results.filter(r => r.role === "채택").length') === 1 && run('cutPic(doc.scenes[0].cuts[0])') === run('doc.scenes[0].cuts[0].results[2].img'), '[이걸로 쓰기]: 채택 (하나만), 미리보기 그림');
  // 4. 캐릭터 시트: 속성 탭 (포즈 → 피드백), 이걸로 쓰기 = 맨 앞
  run(`setting.characters = [Object.assign(newChar('민수'), { look: '단발', sheets: [{ img: imgFromBlob(new Blob(['s1'], { type: 'image/png' })), role: '', note: '' }, { img: imgFromBlob(new Blob(['s2'], { type: 'image/png' })), role: '', note: '' }] })]; showTab('chars')`);
  const sp = $$('#setting .sheetbox-item img');
  click(sp[1]); await wait();
  ok($('#prev-body .prev-big') && $('#prev-body .pb-cap').textContent.includes('2/2'), '캐릭터 시트 그림도 누르면 크게');
  click($('#prop-h')); await wait();
  ok($('#prop-body').textContent.includes('「민수」 캐릭터') && $$('#prop-body .chips button').length === 5, '속성 탭: 캐릭터 포즈 버튼');
  click($$('#prop-body .chips button')[1]);
  ok($('#prop-fb').value === '옆모습', '포즈를 누르면 피드백에 더함');
  run(`useImage({ kind: 'char', ch: setting.characters[0], arr: setting.characters[0].sheets, j: 1 })`);
  ok(run('setting.characters[0].sheets[0].img.blob.size') === 2 && run(`(async () => await setting.characters[0].sheets[0].img.blob.text())()`) !== undefined, '[이걸로 쓰기]: 캐릭터 시트 맨 앞으로');
  // 5. 영어
  run(`prefs.lang = 'en'; applyStatic()`);
  ok($('#prop-h').textContent === 'AI' && run(`t('btn.regenFix')`) === 'AI fix and redo', '영어판');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
