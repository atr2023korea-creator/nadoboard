// 2026-12-05 대표님: "캐릭터 시트 탭에 캐릭터 그림 넣는 버튼이 있던데 AI로 만들기 버튼 추가 하고 캐릭터 시트 창 상단 우측에 전체 캐릭터 그림을 ai로 넣는 버튼 만들어"
// + "캐릭터 시트창에 AI게이지 중에 전체 진행속도를 미리보기창에 띄우고 캐릭터시트 탭은 전체 게이지를 표시해. 프로젝트 탭은 캐릭터 1개당 게이지 넣고."
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const calls = []; let failName = '', hold = null;
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome',
  beforeParse(w) {
    w.Blob = globalThis.Blob;
    w.fetch = async (url, o = {}) => {
      const p = url.replace(/^https?:\/\/[^/]+/, ''), body = o.body ? JSON.parse(o.body) : null;
      calls.push({ p, body });
      const res = (st, j) => ({ ok: st < 400, status: st, json: async () => j, blob: async () => new Blob(['img'], { type: 'image/png' }) });
      if (p === '/v1/ai/image') { if (hold) await hold; if (failName && body.prompt.includes(failName)) return res(500, { error: 'server' }); return res(200, { assetId: 'a' + calls.length, cost: 7, credits: 90 }); }
      if (p.startsWith('/v1/assets/')) return res(200, {});
      return res(404, {});
    };
  },
});
const w = dom.window;
w.Element.prototype.scrollIntoView = () => { };
let n = 0; w.URL.createObjectURL = () => 'blob:' + (n++);
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
(async () => {
  await wait(250);
  run(`closeHome?.(); setting.characters = [Object.assign(newChar('민수'), { role: '주인공', age: '20대', look: '둥근 안경, 회색 후드' }), Object.assign(newChar('서연'), { look: '긴 생머리' }), Object.assign(newChar('지훈'), { look: '짧은 머리' })]; showTab('chars'); renderSetting(); 1`);
  await wait(30);
  // 1. 캐릭터마다 [+ 캐릭터 그림] 옆 [AI 그림 만들기]
  const add = $$('#s-chars .ref-add')[0];
  const pic = add && [...add.querySelectorAll('button')].find(b => b.textContent === 'AI 캐릭터 그림 한 장');
  ok(add && add.firstElementChild.textContent === '+ 캐릭터 그림' && pic && pic.dataset.tip.startsWith('AI 캐릭터 그림 한 장 (시트 아님)\n') && /크레딧/.test(pic.dataset.tip), '캐릭터마다 [+ 캐릭터 그림] 바로 옆에 [AI 그림 만들기] (말풍선, AI 글자)');
  // 2. 위쪽 오른쪽 [AI 전체 캐릭터 그림]
  const row = $('#char-view'), all = $('#b-pic-all');
  ok(all && row.lastElementChild === all && all.textContent === 'AI 전체 캐릭터 그림' && all.dataset.tip.startsWith('AI 전체 캐릭터 그림\n'), '보드형·카드형·[AI 캐릭터 전체 심화] 줄 오른쪽 끝에 [AI 전체 캐릭터 그림] (말풍선)');
  // 3. 로그인 없이 전체 → 가운데 창
  run(`charPicAll($('#b-pic-all'))`); await wait(30);
  ok($('#prob-dlg').open && /나도 AI 로그인/.test($('#prob-why').textContent), '나도 AI 로그인 없으면 전체 그림은 가운데 창으로 알림');
  $('#prob-close').click(); await wait(10);
  // 4. 한 명: 그림이 없으면 바로, 있으면 바꿀지 물음
  run(`nado.token = 'tok'; nado.credits = 100; nado.pricing = { imageTiers: { standard: 7 } }; window.__asked = []; ask = async m => { __asked.push(m); return true; }; sampleFn = null; 1`);
  run(`makeCharPic(setting.characters[0], document.createElement('div'), document.querySelectorAll('#s-chars .ref-add')[0].querySelectorAll('button')[1])`); await wait(120);
  const c0 = run('setting.characters[0].refs.length'), pr0 = calls.find(c => c.p === '/v1/ai/image')?.body?.prompt || '';
  ok(c0 === 1 && /민수/.test(pr0) && /age: 20대/.test(pr0) && /둥근 안경/.test(pr0) && /single character/.test(pr0), '한 명: 나이·외모로 프롬프트를 만들어 그 캐릭터 그림으로 넣음');
  ok(!run('__asked').some(m => /바꿀까요/.test(m)) && run('__asked').some(m => /크레딧/.test(m)), '그림이 없으면 바꿀지 묻지 않고 크레딧만 확인');
  run(`__asked = []; ask = async m => { __asked.push(m); return !/바꿀까요/.test(m); }`);
  const before = calls.length;
  run(`makeCharPic(setting.characters[0], document.createElement('div'), document.createElement('button'))`); await wait(80);
  ok(run('__asked').some(m => /이미 캐릭터 그림이 있어요/.test(m)) && calls.length === before, '이미 그림이 있으면 바꿀지 먼저 묻고, [취소]면 그리지 않음');
  // 5. 전체: 있는 인물도 다시 그릴지 한 번 묻고, 그림 없는 인물부터, 하나 실패해도 다음으로
  run(`ask = async () => true; renderSetting(); 1`);
  failName = '서연';
  let release; hold = new Promise(r => { release = r; });
  const p = run(`charPicAll($('#b-pic-all'))`); await wait(30);
  const acts = $$('#prob-acts button');
  ok($('#prob-dlg').open && $('#prob-h').textContent === '이미 그림이 있는 인물도 다시 그릴까요?' && acts.map(b => b.textContent).join('|') === '그림 없는 2명만|모두 그리기 (3명)' && $('#prob-close').textContent === '취소' && acts.every(b => b.dataset.tip), '시작할 때 한 번만: [그림 없는 2명만] / [모두 그리기] / [취소]');
  acts[0].click(); await wait(60);
  // 진행 중: 미리보기 'AI 작업'(전체), 캐릭터 시트 탭 게이지, 왼쪽 목차 캐릭터 줄 게이지
  run('aiTick()');
  const job = $$('#ai-jobs *').some(e => /AI 전체 캐릭터 그림|그리는 중/.test(e.textContent));
  ok(job, '미리보기 AI 작업에 전체 진행 (몇 명째 · 남은 시간)');
  ok($('#tab-chars').classList.contains('ai-run') && /%/.test($('#tab-chars').dataset.tip), '위 캐릭터 시트 탭 머리에 전체 게이지 (말풍선에 %)');
  const rows = $$('#rail-list .tr-char');
  const gs = rows.map(r => r.querySelector('.tr-g')?.className || '-');
  ok(rows.length === 3 && rows[0].textContent.includes('민수') && gs[0] === '-' && /st-run/.test(gs[1]) && /st-wait/.test(gs[2]) && rows.every(r => r.dataset.tip), '왼쪽 목차: 캐릭터 줄마다 게이지 (그릴 차례가 아닌 인물은 없음, 그리는 중·기다림 구분) ' + gs.join(','));
  release(); hold = null; await p; await wait(80);
  const gs2 = $$('#rail-list .tr-char .tr-g').map(g => g.className);
  ok(run('setting.characters[1].refs.length') === 0 && run('setting.characters[2].refs.length') === 1 && gs2.some(c => /st-fail/.test(c)) && gs2.some(c => /st-done/.test(c)) && $$('#rail-list .tr-g').every(g => g.dataset.tip), '서연이 실패해도 지훈으로 넘어가 그림, 목차 게이지에 끝남·실패 (말풍선)');
  ok($('#prob-dlg').open && /서연/.test($('#prob-why').textContent) && $('#prob-h').textContent === '몇 명의 캐릭터 그림을 만들지 못했어요', '끝나면 안 된 인물을 가운데 창으로 알림');
  ok(run('setting.characters[0].refs.length') === 1, '[그림 없는 인물만]: 이미 그림이 있는 민수는 건드리지 않음');
  const keys = ['btn.charPic', 'tip.charPic', 'btn.charPicAll', 'tip.charPicAll', 'charPic.redoH', 'charPic.redo', 'btn.charPicEmpty', 'tip.charPicEmpty', 'btn.charPicRedo', 'tip.charPicRedo', 'charPic.allFailH', 'charPic.allFail', 'tree.chars', 'tip.tree.char', 'tip.tree.g.wait', 'tip.tree.g.run', 'tip.tree.g.done', 'tip.tree.g.fail', 'charPic.needNado', 'charPic.replaceAsk'];
  ok(keys.every(k => run(`!!I18N.ko['${k}'] && !!I18N.en['${k}']`)), '새 문구 한국어·영어 짝');
  ok(/AI/.test(run(`I18N.en['btn.charPic']`)) && /AI/.test(run(`I18N.en['btn.charPicAll']`)), '영어판 버튼에도 AI');
  process.exit();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exit(1); });
