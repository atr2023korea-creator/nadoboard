// 나도 AI(유료): 설정에서 이메일 코드 로그인 → Claude 버튼들이 나도 서버로 (server/DESIGN.md 5절). 서버는 흉내
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const PRICING = { text: { defaultModel: 'sonnet', defaultMaxTokens: 4000 }, textModels: { sonnet: { in: 0.2, cacheRead: 0.01, out: 1.0 } } };

function page({ artifact = false, failText = null } = {}) {
  const calls = [];
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: artifact ? 'https://claude.ai/' : 'http://localhost:8080/',
    beforeParse(w) {
      if (artifact) w.claude = { use: async () => null };
      w.Blob = globalThis.Blob;
      w.fetch = async (url, o = {}) => {
        const body = o.body ? JSON.parse(o.body) : null, auth = (o.headers || {}).authorization;
        calls.push({ url, method: o.method || 'GET', body, auth });
        const res = (status, j) => ({ ok: status < 400, status, json: async () => j });
        const p = url.replace(/^https?:\/\/[^/]+/, '');
        if (p === '/v1/auth/start') return res(200, { ok: true, devCode: '123456' });
        if (p === '/v1/auth/verify') return body.code === '123456' ? res(200, { token: 'tok1', user: { email: body.email } }) : res(401, { error: 'bad_code' });
        if (p === '/v1/me') return auth === 'Bearer tok1' ? res(200, { email: 'a@b.co', plan: 'basic', credits: 250 }) : res(401, { error: 'no_auth' });
        if (p === '/v1/pricing') return res(200, PRICING);
        if (p === '/v1/ai/text') return failText ? res(failText[0], { error: failText[1] }) : res(200, { text: '[답] ' + body.task, truncated: false, cost: 2, credits: 248 });
        if (p === '/v1/auth/logout') return res(200, { ok: true });
        return res(404, { error: 'not_found' });
      };
    },
  });
  const w = dom.window;
  w.Element.prototype.scrollIntoView = () => { };
  w.URL.createObjectURL = () => 'blob:x';
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  return { w, calls, $: s => w.document.querySelector(s), run: s => w.eval(s) };
}

(async () => {
  const A = page(), { $, run, w, calls } = A;
  await wait(200);
  ok(!$('#nado-box').hidden && $('#nado-status').textContent.startsWith('로그인하지 않았어요'), '설정에 나도 AI 칸 (아티팩트 밖)');
  ok([...w.document.querySelectorAll('#nado-box button, #nado-box summary')].every(b => b.dataset.tip), '나도 AI 칸의 모든 버튼 말풍선');
  ok(!w.document.body.classList.contains('has-claude'), '로그인 전에는 Claude 버튼 숨김');
  $('#nado-send').click(); await wait();
  ok($('#nado-status').textContent.includes('이메일을 써 주세요') && !calls.length, '이메일 없으면 안내');
  $('#nado-email').value = 'a@b.co'; $('#nado-send').click(); await wait();
  ok(calls[0].url === 'https://nado-api.atr2023korea.workers.dev/v1/auth/start' && calls[0].body.email === 'a@b.co' && $('#nado-code').value === '123456' && $('#nado-status').textContent.includes('시험 서버 코드: 123456'), '코드 받기 (시험 서버는 코드를 바로 채워 줌)');
  $('#nado-verify').click(); await wait(80);
  ok(run('nado.token') === 'tok1' && w.document.body.classList.contains('has-claude') && run('sampleFn === nadoServerSample'), '로그인하면 Claude 버튼들이 나도 AI로');
  ok($('#nado-status').textContent.startsWith('a@b.co · 기본 요금제 · 남은 크레딧 250') && $('#nado-status').textContent.includes('최대 약 5크레딧'), '요금제·남은 크레딧·예상 크레딧 표시');
  ok(JSON.parse(w.localStorage.getItem('nadoboard-nado-ai')).token === 'tok1' && !w.localStorage.getItem('nadoboard-prefs')?.includes('tok1'), '로그인은 이 기기에만 따로 저장');
  ok(!$('#nado-out').hidden === false && !$('#nado-in').hidden, '로그인하면 로그아웃·새로고침 버튼');

  // 컷 프롬프트 요청
  run(`doc.scenes[0].cuts[0].scene = '옥상'`);
  const st = w.document.createElement('div'); w.__st = st;
  const p = run(`runClaude(buildCutPrompt(doc.scenes[0].cuts[0], []), { status: __st, task: 'cut-prompt' })`);
  ok(/^나도 AI에 묻는 중… \(최대 약 \d+크레딧\)$/.test(st.textContent), '요청 전 예상 크레딧을 보여 줌');
  const text = await p;
  const req = calls.find(c => c.url.endsWith('/v1/ai/text'));
  ok(text === '[답] cut-prompt' && req.auth === 'Bearer tok1' && req.body.task === 'cut-prompt' && typeof req.body.requestId === 'string' && req.body.input.startsWith('웹툰 한 컷을'), '요청: 작업 이름·요청 번호·입력을 보내고 답을 받음');
  ok(run('nado.credits') === 248 && $('#nado-status').textContent.includes('남은 크레딧 248'), '답의 남은 크레딧으로 바꿈');
  w.__img = new Blob(['png'], { type: 'image/png' });
  await run(`runClaude('그림 시험', { images: [__img], task: 'free' })`);
  const r2 = calls.filter(c => c.url.endsWith('/v1/ai/text'))[1];
  ok(r2.body.images[0].type === 'image/png' && r2.body.images[0].data === Buffer.from('png').toString('base64'), '그림은 base64로');

  $('#nado-logout').click(); await wait();
  ok(!run('nado.token') && !w.document.body.classList.contains('has-claude') && $('#nado-status').textContent.startsWith('로그인하지 않았어요'), '로그아웃');

  // 오류
  const B = page({ failText: [402, 'no_credits'] });
  await wait(200);
  B.$('#nado-email').value = 'a@b.co'; await B.run('nadoSend()'); await B.run('nadoVerify()');
  const st2 = B.w.document.createElement('div'); B.w.__st = st2;
  await B.run(`runClaude('x', { status: __st })`);
  ok(st2.textContent === '크레딧이 모자라요. 충전하거나 다음 달을 기다려 주세요', '크레딧 모자람 안내');
  const C = page({ failText: [401, 'no_auth'] });
  await wait(200);
  C.$('#nado-email').value = 'a@b.co'; await C.run('nadoSend()'); await C.run('nadoVerify()');
  await C.run(`runClaude('x', {})`); await wait();
  ok(!C.run('nado.token') && C.$('#nado-status').textContent.includes('나도 AI 로그인이 필요해요'), '로그인이 끝났으면 로그아웃하고 다시 로그인 안내');
  C.$('#nado-code').value = '000000'; C.$('#nado-email').value = 'a@b.co'; await C.run('nadoVerify()');
  ok(C.$('#nado-status').textContent.includes('코드가 맞지 않거나'), '틀린 코드 안내');

  // 아티팩트 안: 숨김 (내 Claude를 씀)
  const D = page({ artifact: true });
  await wait(200);
  ok(D.$('#nado-box').hidden, '아티팩트 안에서는 나도 AI 칸을 숨김');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
