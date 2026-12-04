// 2026-12-04 대표님 "웹툰들이 보면 끝을 안 정하고 시작하는 경우가 많거든? 말 그대로 연재": 연재형 목차(첫 부만) + [AI 다음 부 이어 쓰기]
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const M = require('../ndc-master.js');

// 1) 마스터 엔진: 큰 방향·연재 표시, 열어 둔 실마리, 이어 쓸 맥락, 이어 붙이기
const base = `## 큰 방향 · 연재 중
- 주제: 우정
- 떡밥 후보: 아버지의 비밀, 사라진 친구

## 1부 · 시작
나도리가 학교에 온다.

### 1화 · 출발
- 요약: 전학 첫날
- 끝 훅: 사물함에 쪽지
- 줄거리:
  교문을 지난다
  쪽지를 발견한다

### 2화 · 만남
- 요약: 친구를 만난다
- 끝 훅: 친구의 흉터

### 3화 · 비밀
- 요약: 흉터의 이유
- 끝 훅: 아버지 이름이 나온다

### 4화 · 밤
- 요약: 밤의 학교
- 끝 훅: 누군가 따라온다

## 복선
- 1화: 쪽지 → 거둘 곳: 미정
- 2화: 흉터 → 거둘 곳: 3화
- 3화: 아버지 이름 → 거둘 곳: 9화
`;
const m = M.parse(base);
ok(m.serial === true && /아버지의 비밀/.test(m.direction) && m.parts.length === 1 && M.episodes(m).length === 4, '큰 방향 · 연재 중은 부가 아님, 연재 표시 읽음');
const again = M.serialize(m);
ok(M.serialize(M.parse(again)) === again && /^## 큰 방향 · 연재 중\n- 주제: 우정/m.test(again) && again.indexOf('## 큰 방향') < again.indexOf('## 1부'), '다시 쓰면 큰 방향이 맨 앞에 그대로');
ok(!M.parse(again.replace(' · 연재 중', '')).serial && M.parse(again.replace(' · 연재 중', '')).direction, '연재 중 없으면 완결형(큰 방향만)');
ok(M.serialize(M.parse('## 1부\n\n### 1화 · a\n- 요약: b\n')).indexOf('큰 방향') < 0, '예전 작품(완결형)은 큰 방향 줄을 만들지 않음 (토큰 최소)');
ok(M.isOpenThread('1화: 쪽지 → 거둘 곳: 미정') && M.isOpenThread('5: key → paid off in: open') && !M.isOpenThread('2화: 흉터 → 거둘 곳: 3화'), '열어 둔 실마리 = 거둘 곳 미정');
ok(/아직 안 정함 \(연재 중/.test(M.episodeBrief(m, 4)) && /없음 \(마지막 화\)/.test(M.episodeBrief(M.parse(base.replace(' · 연재 중', '')), 4)), '연재 중이면 마지막 화 뒤는 "아직 안 정함"(마무리 짓지 않음)');
const b = M.continueBrief(m, { last: 3 });
ok(b.lastNo === 4 && b.partNo === 1, '이어 쓸 자리: 4화 뒤, 2부');
ok(b.text.includes('아버지의 비밀') && b.text.includes('2화 만남') && !b.text.includes('1화 출발') && !b.text.includes('교문을 지난다'), '맥락: 큰 방향 + 마지막 3화 요약·훅만 (줄거리·앞 화는 안 보냄)');
ok(b.text.includes('쪽지 → 거둘 곳: 미정') && b.text.includes('아버지 이름 → 거둘 곳: 9화') && !b.text.includes('흉터 → 거둘 곳: 3화'), '맥락: 아직 거두지 않은 복선만 (이미 거둔 것은 빼고)');
ok(b.text.length < base.length, '전체 목차보다 짧게 (철칙 3)');
const r = M.appendParts(m, '```\n## 2부 · 그림자\n밤의 비밀이 커진다.\n\n### 5화 · 추적\n- 요약: 따라온 사람\n- 끝 훅: 얼굴이 보인다\n\n### 6화 · 정체\n- 요약: 정체가 드러난다\n\n## 복선\n- 1화: 쪽지 → 거둘 곳: 6화\n- 5화: 손목시계 → 거둘 곳: 미정\n```');
const eps = M.episodes(r.master);
ok(r.added === 2 && eps.length === 6 && eps[4].title === '추적' && r.master.parts.length === 2, '새 부를 끝에 붙임 (코드 블록 표시는 무시)');
ok(r.master.foreshadow.length === 4 && r.master.foreshadow.includes('1화: 쪽지 → 거둘 곳: 6화') && !r.master.foreshadow.includes('1화: 쪽지 → 거둘 곳: 미정') && r.master.foreshadow.includes('5화: 손목시계 → 거둘 곳: 미정'), '복선: 거둔 것은 같은 줄을 고치고, 새 것은 더함');
ok(r.master.serial && /아버지/.test(r.master.direction) && M.episodes(m).length === 4, '큰 방향·연재 표시 그대로, 원본은 안 바뀜');
const r2 = M.appendParts(m, '### 5화 · 이어서\n- 요약: 부 없이 온 화\n');
ok(r2.added === 1 && r2.master.parts.length === 1 && r2.master.parts[0].eps.length === 5, '부 머리줄 없이 온 화는 마지막 부에 붙임');
ok(M.appendParts(m, '죄송해요').added === 0, '화가 없는 답은 0');

// 2) 편집기
const html = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8');
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', virtualConsole: new VirtualConsole(),
  beforeParse(w) { w.TextDecoder = TextDecoder; w.TextEncoder = TextEncoder; w.Element.prototype.scrollIntoView = () => { }; },
});
const w = dom.window, run = s => w.eval(s), $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
setTimeout(async () => {
  const wait = (ms = 30) => new Promise(r => setTimeout(r, ms));
  run(`window.__probs = []; showProblem = (what, o = {}) => { __probs.push({ what, why: o.why || aiErrMsg(o.code) }); return Promise.resolve('close'); }; window.__asks = []; ask = async q => { __asks.push(q); return true; };`);
  run(`chosenStructure = () => Object.keys(STRUCTURES)[0]; setting.synopsis = '전학생 나도리가 학교의 비밀을 파헤친다'; renderSynKind();`);
  const chips = $$('#syn-kind .chip');
  ok(chips.length === 2 && chips[0].classList.contains('on') && chips.every(c => c.dataset.tip && c.dataset.tip.includes('\n')), '방식 고르기: 연재형(기본)·완결형, 말풍선');
  ok($('#syn-eps-l').textContent === '첫 부 화 수' && $('#syn-eps').max === '30' && $('#syn-eps').value === '15', '연재형: 첫 부 화 수 (3~30, 기본 15)');
  const p1 = run(`buildOutlinePrompt(chosenStructure(), [], 15, true)`);
  ok(/연재 목차의 첫 부/.test(p1) && /결말은 정하지 않는다/.test(p1) && p1.includes('## 큰 방향 · 연재 중') && /첫 부 하나만, 15화/.test(p1) && p1.includes('거둘 곳: 미정') && !/전체 15화\./.test(p1), '연재형 첫 요청: 큰 방향 + 첫 부만, 결말 없음, 열어 둔 실마리');
  chips[1].click();
  ok($('#syn-eps-l').textContent === '전체 화 수' && $('#syn-eps').max === '300' && $$('#syn-kind .chip')[1].classList.contains('on'), '완결형으로 바꾸면 전체 화 수');
  const p2 = run(`buildOutlinePrompt(chosenStructure(), [], 40, false)`);
  ok(/전체 40화\./.test(p2) && !p2.includes('큰 방향') && /전체 40화에 이 비율/.test(p2), '완결형 요청은 예전 그대로');
  $$('#syn-kind .chip')[0].click();
  // 다음 부: 목차가 없으면 가운데 창
  run(`outlineText = ''; sampleFn = async () => ({ text: 'x' });`);
  $('#b-ai-next').click(); await wait();
  ok(run('__probs.length') === 1 && run('__probs[0].why').includes('아직 목차가 없어요'), '목차 없이 [AI 다음 부 이어 쓰기]: 가운데 창');
  // 다음 부 요청 내용과 이어 붙이기
  run(`outlineText = ${JSON.stringify(base)}; window.__sent = ''; sampleFn = async input => { window.__sent = input; return { text: '## 2부 · 그림자\\n흐름\\n\\n### 5화 · 추적\\n- 요약: a\\n- 끝 훅: b\\n\\n### 6화 · 정체\\n- 요약: c\\n\\n## 복선\\n- 5화: 시계 → 거둘 곳: 미정' }; };`);
  $('#syn-next-eps').value = '12'; $('#syn-next-memo').value = '아버지의 비밀 쪽으로';
  $('#b-ai-next').click(); await wait(80);
  const sent = w.__sent;
  ok(/새 부 하나\(2부\)/.test(sent) && /5화부터 16화까지 12화/.test(sent) && sent.includes('아버지의 비밀 쪽으로') && /이야기를 끝내지 않는다/.test(sent), '다음 부 요청: 2부, 5~16화, 방향 메모, 연재면 끝내지 않음');
  ok(!sent.includes('교문을 지난다') && !sent.includes('1화 출발') && !sent.includes('## 시놉시스'), '다음 부 요청: 전체 목차·시놉시스를 보내지 않음 (철칙 3)');
  const eps2 = run('allEps(parseOutline(outlineText)).length');
  ok(eps2 === 6 && run('outlineText').includes('### 6화 · 정체') && run('outlineText').includes('5화: 시계 → 거둘 곳: 미정') && $('#syn-outline').value === run('outlineText'), '받은 부를 목차 끝에 붙임');
  ok(run('outlineText').indexOf('## 큰 방향 · 연재 중') >= 0 && run('outlineText').indexOf('## 큰 방향') < run('outlineText').indexOf('## 1부') && run('parseOutline(outlineText).parts.length') === 2, '편집기 목차 읽기: 큰 방향은 부로 세지 않음');
  ok($('#syn-ai').textContent.includes('5화부터 2화') && $('#syn-next-memo').value === '', '다 되면 알림, 메모 칸 비움');
  // 빈 답·못 읽은 답: 목차 그대로 + 가운데 창
  const before = run('outlineText');
  run(`__probs = []; sampleFn = async () => ({ text: '못 하겠어요' });`);
  $('#b-ai-next').click(); await wait(60);
  ok(run('outlineText') === before && run('__probs.length') === 1 && run('__probs[0].why').includes('새 화를 찾지 못해'), '화가 없는 답: 목차 그대로, 가운데 창');
  // 완결형: 전체 화 수까지만, 다 썼으면 가운데 창
  run(`outlineText = ${JSON.stringify(base.replace(' · 연재 중', ''))}; __probs = [];`);
  $$('#syn-kind .chip')[1].click(); $('#syn-eps').value = '10';
  run(`sampleFn = async input => { window.__sent = input; return { text: '' }; };`);
  $('#b-ai-next').click(); await wait(60);
  ok(/전체 10화 완결/.test(w.__sent) && /5화부터 10화까지 6화/.test(w.__sent) && /남은 복선을 거두고 결말/.test(w.__sent), '완결형 다음 부: 전체 화 수 안에서, 마지막이면 결말');
  $('#syn-eps').value = '4'; run('__probs = []');
  $('#b-ai-next').click(); await wait();
  ok(run('__probs[0]?.why').includes('이미 다 썼어요'), '완결형 다 썼으면 가운데 창');
  // 작품을 열면 방식을 목차에서 맞춘다
  run(`outlineText = ${JSON.stringify(base)}; syncSynKind();`);
  ok($$('#syn-kind .chip')[0].classList.contains('on'), '연재 중 목차를 열면 연재형');
  ok(!!$('#b-ai-next').dataset.tip && /^AI /.test(run(`t('btn.aiNextPart')`)) && run(`I18N.en['btn.aiNextPart']`) === 'AI next part', '[AI 다음 부 이어 쓰기]: 크레딧 버튼이라 AI, 말풍선, 영어판');
  // 규격·스킬 문서
  const spec = fs.readFileSync(path.join(ROOT, 'NDC-SPEC.md'), 'utf8'), tree = fs.readFileSync(path.join(ROOT, 'skills/nadoconti/references/tree-method.md'), 'utf8');
  ok(spec.includes('## 큰 방향 · 연재 중') && spec.includes('거둘 곳: 미정') && tree.includes('다음 부 이어 쓰기') && tree.includes('연재형'), '규격(NDC-SPEC)·스킬 문서에 연재형');
  process.exit();
}, 150);
