// 2026-12-04: AI 빈 답(소설 목차가 90%에서 멈췄다 '다 됐다'면서 아무것도 없음, 대표님 신고) + 자유이용권·매달 기간권 표시 줄
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', virtualConsole: new VirtualConsole(),
  beforeParse(w) { w.TextDecoder = TextDecoder; w.TextEncoder = TextEncoder; w.Element.prototype.scrollIntoView = () => { }; },
});
const w = dom.window, run = s => w.eval(s), $ = s => w.document.querySelector(s);
setTimeout(async () => {
  run(`window.__probs = []; showProblem = (what, o = {}) => { __probs.push({ what, why: o.why || aiErrMsg(o.code), code: o.code, note: o.note }); return Promise.resolve('close'); };`);
  // 1) 나도 AI 가 빈 글을 주면: null(실패), '다 됐어요' 아님, 가운데 창, 크레딧 안내
  run(`sampleFn = nadoServerSample = async () => ({ text: '   ' });`);
  const r1 = await run(`runClaude('목차', { status: document.querySelector('#syn-ai'), task: 'outline' })`);
  ok(r1 === null, '빈 답이면 runClaude 는 null (성공으로 치지 않음)');
  ok($('#syn-ai').textContent !== run(`t('ai.done')`) && run('__probs.length') === 1 && run('__probs[0].code') === 'ai_empty', '빈 답: "다 됐어요" 대신 가운데 창');
  ok(/크레딧은 돌려받아요/.test(run('__probs[0].why')), '나도 AI 빈 답: 크레딧은 돌려받는다고 알림');
  // 서버가 빈 답을 오류 ai_empty(502)로 알려도 같은 안내 (서버 26805ddc)
  run(`__probs = []; sampleFn = nadoServerSample = async () => { throw { code: 'ai_empty' }; };`);
  ok(await run(`runClaude('x', { task: 'outline' })`) === null && run('__probs[0]?.code') === 'ai_empty' && /크레딧은 돌려받아요/.test(run('__probs[0].why')), '서버 오류 ai_empty: 같은 가운데 창 안내');
  // 나도컷 올리기 하루 한도 (429 daily_upload, 서버 b612f6f)
  run(`__probs = []; pubFail({ code: 'daily_upload', message: '서버 문구' })`);
  ok(run('__probs[0]?.why') === run(`t('pub.daily')`) && /내일 다시/.test(run('__probs[0].why')), '나도컷 하루 올리기 한도: 번역 사전 문구로');
  // 내 Claude 경로의 빈 답은 크레딧 말 없이
  run(`__probs = []; sampleFn = async () => ({ text: '' });`);
  await run(`runClaude('x', { task: 'outline' })`);
  ok(run('__probs[0]?.code') === 'empty' && !/크레딧/.test(run('__probs[0].why')), '내 Claude 빈 답: 크레딧 말 없이 다시 하라고');
  // 2) 목차 버튼: 빈 답이면 예전 목차를 지우지 않음
  run(`buildOutlinePrompt = () => '목차 요청'; setting.synopsis = '주인공이 모험을 떠난다'; outlineText = '# 1부\\n## 1화 시작\\n- 줄거리: 출발'; $('#syn-outline').value = outlineText; __probs = []; sampleFn = async () => ({ text: '' });`);
  $('#syn-eps').value = '10'; $('#b-ai-outline').click(); await new Promise(r => setTimeout(r, 50)); // 10화 이하 = 한 번에
  ok(run('outlineText').includes('1화 시작') && run('__probs.length') === 1, '목차: 빈 답이면 원래 목차를 그대로 두고 가운데 창');
  // 3) 답은 왔는데 목차로 못 읽음 → 가운데 창 + AI 프롬프트 탭 안내
  run(`__probs = []; sampleFn = async () => ({ text: '죄송해요, 목차를 만들 수 없어요.' });`);
  $('#b-ai-outline').click(); await new Promise(r => setTimeout(r, 50));
  ok(run('__probs.length') === 1 && /목차로 바꾸지 못했어요/.test(run('__probs[0].why')) && /AI 프롬프트/.test(run('__probs[0].note')), '못 읽은 답: "목차로 바꾸지 못했어요" + AI 프롬프트 탭 안내');
  // 정상 답은 창 없이
  run(`__probs = []; sampleFn = async () => ({ text: '## 1부\\n### 1화 · 출발\\n- 줄거리: 떠난다\\n### 2화 · 만남\\n- 줄거리: 만난다' });`);
  $('#b-ai-outline').click(); await new Promise(r => setTimeout(r, 50));
  ok(run('__probs.length') === 0 && run('allEps(parseOutline(outlineText)).length') === 2, '정상 목차 답은 창 없이 화 목록으로');
  // 4) 이용권 표시 줄
  const until = new Date(2026, 11, 18).getTime();
  const free = run(`passLine({ type: 'free', unlimited: true, daily: 300, until: ${until} })`);
  ok(/^자유이용권 · 크레딧 무제한\(하루 300\) · .*18.*까지$/.test(free), '자유이용권: 무제한(하루 한도) · 날짜까지 — ' + free);
  ok(run(`passLine({ type: 'free', unlimited: true, daily: 0, until: 0 })`) === '자유이용권 · 크레딧 무제한 · 끝 없음', '자유이용권: 하루 한도 없음·끝 없음');
  const mon = run(`passLine({ type: 'days', monthly: 250, until: 0, nextRefill: ${until} })`);
  ok(/^기간권 · 매달 250 크레딧 · 끝 없음 \(다음 채움 .*18.*\)$/.test(mon), '매달 기간권: 매달 250 · 다음 채움 — ' + mon);
  ok(/^\d{4}|^Pass until|까지 이용권/.test(run(`passLine({ type: 'days', until: ${until} })`)), '예전 기간권 문구는 그대로');
  run(`prefs.lang = 'en'`);
  ok(run(`passLine({ type: 'free', daily: 300, until: 0 })`) === 'Free pass · unlimited credits (300 a day) · no end date', '영어판 자유이용권');
  run(`prefs.lang = 'ko'`);
  run(`nado.pass = { type: 'free', unlimited: true }`);
  ok(run('nadoUnlimited()') === true, '자유이용권이면 크레딧 수로 미리 막지 않음');
  process.exit();
}, 150);
