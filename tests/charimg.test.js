// 캐릭터 시트 [🖼 캐릭터 이미지 만들기]: 프롬프트(Claude 또는 틀) → 나도 AI 그림(유료) / 없으면 프롬프트 건네기
// + 데스크톱판 레퍼런스(nadoDesktop.refs)로 그림체 고르기
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
function page(opts = {}) {
  const calls = [];
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/',
    beforeParse(w) {
      w.Blob = globalThis.Blob;
      if (opts.desk) w.nadoDesktop = opts.desk;
      w.fetch = async (url, o = {}) => {
        const p = url.replace(/^https?:\/\/[^/]+/, ''), body = o.body ? JSON.parse(o.body) : null;
        calls.push({ p, body });
        const res = (st, j) => ({ ok: st < 400, status: st, json: async () => j, blob: async () => new Blob(['img'], { type: 'image/png' }) });
        if (p === '/v1/ai/image') return res(200, { assetId: 'a9', url: '/v1/assets/a9', cost: 7, credits: 93 });
        if (p === '/v1/assets/a9') return res(200, {});
        return res(404, {});
      };
    },
  });
  const w = dom.window;
  w.Element.prototype.scrollIntoView = () => { };
  let n = 0; w.URL.createObjectURL = () => 'blob:' + (n++);
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  return { w, calls, $: s => w.document.querySelector(s), run: s => w.eval(s) };
}
(async () => {
  const A = page(), { w, $, run, calls } = A;
  await wait(200);
  w.__realAsk = w.eval('ask');
  run(`setting.characters = [Object.assign(newChar('민수'), { role: '주인공', look: '20대 남성, 둥근 안경', art: '굵은 먹선' })]; $('#setting').hidden = false; renderSetting();`);
  const b = [...w.document.querySelectorAll('#s-chars .sheetbox button')].find(x => x.textContent === '🖼 AI 캐릭터 이미지 만들기');
  ok(b && b.dataset.tip.startsWith('AI 캐릭터 이미지 만들기\n') && b.dataset.tip.includes('나도 AI'), '캐릭터 시트에 [🖼 캐릭터 이미지 만들기], 말풍선');
  ok(run(`charImagePrompt(setting.characters[0])`).startsWith('character model sheet, full body, front view, side view and back view') && run(`charImagePrompt(setting.characters[0])`).includes('look: 20대 남성, 둥근 안경; art style: 굵은 먹선'), 'Claude 없이 쓰는 기본 틀 프롬프트');
  // 무료 길: 나도 AI 없음 → 프롬프트 건네기
  w.__asked = null; run(`ask = async (m, o) => { __asked = [m, o && o.input]; return null; }`);
  b.click(); await wait(60);
  ok(w.__asked && /나도 AI\(유료\)/.test(w.__asked[0]) && w.__asked[1].startsWith('character model sheet') && !calls.length, '나도 AI가 없으면 서버에 안 보내고 프롬프트를 건넴 (다른 그림 AI로)');
  w.__autoAsk = undefined; run(`ask = __realAsk`); w.__clip = '';
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async x => { w.__clip = x; } }, configurable: true });
  [...w.document.querySelectorAll('#s-chars .sheetbox button')].find(x => x.textContent === '🖼 AI 캐릭터 이미지 만들기').click(); await wait(60);
  const cp = $('#ask-copy');
  ok($('#ask-dlg').open && !cp.hidden && cp.textContent === 'Copy' && cp.dataset.tipKey === 'tip.askCopy', '프롬프트 창에 [Copy] 버튼, 말풍선');
  w.__clip = ''; cp.click(); await wait();
  ok(w.__clip.startsWith('character model sheet') && $('#toast').textContent === '복사했어요', '[Copy]: 프롬프트를 복사');
  $('#ask-no').click(); await wait();
  run(`ask("x")`); ok($('#ask-copy').hidden, '다른 확인 창에는 [Copy] 없음'); $('#ask-no').click();
  // 나도 AI: 확인 → 그림 → 시트에
  run(`nado.token = 'tok'; nado.credits = 100; nado.pricing = { imageTiers: { standard: 7 } }; ask = async m => { __asked = [m]; return true; }`);
  [...w.document.querySelectorAll('#s-chars .sheetbox button')].find(x => x.textContent === '🖼 AI 캐릭터 이미지 만들기').click(); await wait(80);
  ok(w.__asked[0] === '민수의 캐릭터 시트 그림을 만들까요? 약 7크레딧이 들어요 (남은 크레딧 100).', '만들기 전 예상 크레딧 확인');
  const req = calls.find(c => c.p === '/v1/ai/image');
  ok(req && req.body.tier === 'standard' && req.body.prompt.startsWith('character model sheet') && typeof req.body.requestId === 'string', '나도 AI 그림 요청 (표준 등급)');
  ok(run('setting.characters[0].sheets.length') === 1 && run('setting.characters[0].sheets[0].note') === '만든 그림' && run('nado.credits') === 93 && $('#toast').textContent === '민수의 캐릭터 시트 그림을 넣었어요', '받은 그림을 캐릭터 시트에, 크레딧 반영');
  // Claude 가 있으면 Claude 가 프롬프트를 씀 (이름·외모·그림체만)
  const got = [];
  run(`sampleFn = async (i) => { __got.push(i); return { text: 'anime model sheet of Minsu, round glasses', truncated: false }; }`); w.__got = got;
  [...w.document.querySelectorAll('#s-chars .sheetbox button')].find(x => x.textContent === '🖼 AI 캐릭터 이미지 만들기').click(); await wait(80);
  ok(got[0].includes('인물: 민수; role: 주인공; look: 20대 남성, 둥근 안경; art style: 굵은 먹선') && got[0].length < 400 && calls.filter(c => c.p === '/v1/ai/image')[1].body.prompt === 'anime model sheet of Minsu, round glasses', 'Claude가 프롬프트를 쓰고 (짧은 요청) 그대로 그림 요청');

  // 데스크톱판 레퍼런스
  const B = page({ desk: { version: '1', platform: 'win32', refs: async () => ({ items: [{ title: '비 오는 골목', genres: ['horror'], style: { summary: '거친 먹선, 푸른 회색' }, thumb: PNG }, { title: '깨진 것' }] }) } });
  await wait(250);
  ok(B.run('refLib.length') === 1 && B.w.document.body.classList.contains('has-refs'), '데스크톱판: nadoDesktop.refs() 로 내 컴퓨터 레퍼런스를 받음 (틀린 항목은 버림)');
  B.run(`openRefLib($('#s-style'), [])`);
  ok(B.$('#reflib-list .rl-pick img').getAttribute('src') === PNG && B.$('#reflib-dlg h3').textContent === '그림체 고르기', '그림체 고르기: 작은 그림과 함께');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
