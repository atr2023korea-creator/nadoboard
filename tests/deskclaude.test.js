// 데스크톱판의 '내 Claude': 프로그램이 nadoDesktop.sample 을 주면 Claude 버튼들이 그것으로 (연결은 데스크톱판 몫)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
function page(desk) {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.nadoDesktop = desk; w.Blob = globalThis.Blob; } });
  const w = dom.window;
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  return { w, $: s => w.document.querySelector(s), run: s => w.eval(s) };
}
(async () => {
  const calls = [];
  let connected = false;
  const desk = { version: '0.1.0', platform: 'win32', claudeStatus: async () => ({ connected, how: 'Claude Code' }), connectClaude: async () => { connected = true; }, sample: async a => { calls.push(a); return { text: '[내 Claude] ' + a.task, truncated: false }; } };
  const A = page(desk), { w, $, run } = A;
  await wait(200);
  ok(!w.document.body.classList.contains('has-claude'), '연결 전에는 Claude 버튼 숨김');
  $('#b-prefs').click();
  ok($('#desk-claude').textContent.startsWith('내 Claude 연결 안 됨') && !$('#desk-connect').hidden && $('#desk-connect').dataset.tip.startsWith('내 Claude 연결\n'), '설정에 연결 상태와 [내 Claude 연결] (말풍선)');
  $('#desk-connect').click(); await wait(60);
  ok(w.document.body.classList.contains('has-claude') && run('sampleFn === deskSample') && $('#desk-claude').textContent.startsWith('내 Claude 연결됨 (Claude Code)') && $('#desk-connect').hidden, '연결하면 Claude 버튼들이 내 Claude로');
  w.__img = new Blob(['png'], { type: 'image/png' });
  const text = await run(`runClaude('요청', { images: [__img], task: 'cut-prompt' })`);
  ok(text === '[내 Claude] cut-prompt' && calls[0].input === '요청' && calls[0].images[0].data === Buffer.from('png').toString('base64'), '요청·작업 이름·그림(base64)을 데스크톱판으로 넘기고 답을 받음');
  // 나도 AI 로그인해도 내 Claude가 먼저
  run('useNado(true)');
  ok(run('sampleFn === deskSample'), '나도 AI보다 내 Claude가 먼저');
  // 로그인이 풀렸다는 답이면 안내하고 연결 안 됨으로
  desk.sample = async () => { throw { code: 'login', message: 'x' }; };
  const st = w.document.createElement('div'); w.__st = st;
  await run(`runClaude('x', { status: __st })`);
  ok(st.textContent.startsWith('내 Claude 로그인이 필요해요') && !w.document.body.classList.contains('has-claude'), '로그인 풀림(login): 안내하고 버튼 숨김');
  // sample 이 없는 옛 데스크톱판
  const B = page({ version: '0.0.9', platform: 'win32' });
  await wait(200);
  B.$('#b-prefs').click();
  ok(B.$('#desk-claude').textContent.startsWith('이 데스크톱판은 아직') && B.$('#desk-connect').hidden, '옛 데스크톱판은 안내만');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
