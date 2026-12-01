// 캐릭터 변신(모습): 작품설정의 '#### 변신:' 읽기·쓰기, 컷마다 모습 고르기, 그림 AI에 보낼 외모·시트, 커넥터 nado_cast. 예시 작품은 임시 복사본에서만.
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const M = require(path.join(ROOT, 'ndc-master.js'));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const SAMPLE = path.join(ROOT, 'samples', '나도웹툰');

const FORMS = `
#### 변신: 각성 후
- 때: 3화부터
- 외모: 은빛 눈, 검은 전투복, 안경 없음
- 시트: ![정면](assets/캐릭터_민수_각성-후_시트.png)

#### 변신: 최종
- 때: 5화 #2-3부터
- 외모: 등에 빛나는 날개
- 말투: 단호함

#### 어린 시절
- 때: 10년 전
- 외모: 초등학생, 큰 가방
`;
const settingText = fs.readFileSync(path.join(SAMPLE, '작품설정.md'), 'utf8');
const withForms = settingText.replace(/(### 민수\n[\s\S]*?)(\n### |\n## |$)/, (_, a, b) => a.replace(/\n+$/, '\n') + FORMS + b);

// 1. 읽기: 기본 모습은 그대로, 모습은 개수 제한 없이
// 기본 시트도 하나 (예시 작품에는 없음)
const withSheet = withForms.replace(/(### 민수\n- 외모: [^\n]*\n)/, '$1- 시트: ![](assets/캐릭터_민수_시트.png)\n');
const chars = M.parseCharacters(withSheet), base = M.parseCharacters(settingText);
const minsu = chars.find(c => c.name === '민수'), minsu0 = base.find(c => c.name === '민수');
ok(minsu && minsu.forms.length === 3 && minsu.forms.map(f => f.name).join() === '각성 후,최종,어린 시절', '모습 3개 (#### 변신: 이름, 머리말 없이 #### 이름도)');
ok(minsu.look === minsu0.look && minsu.voice === minsu0.voice && minsu.sheets.join() === 'assets/캐릭터_민수_시트.png' && minsu.memo === minsu0.memo && M.parseCharacters(withForms).find(c => c.name === '민수').sheets.join() === minsu0.sheets.join(), '기본 모습은 변신을 넣어도 그대로');
ok(minsu.forms[0].when === '3화부터' && minsu.forms[0].sheets[0] === 'assets/캐릭터_민수_각성-후_시트.png' && minsu.forms[1].voice === '단호함' && !minsu.forms[0].voice, '모습의 때·외모·말투·시트, 빈 칸은 비어 있음');
ok(base.every(c => !c.forms.length) && chars.length === base.length, '변신 없는 작품은 모습 0개');
const many = M.parseCharacters('## 캐릭터\n### 가\n- 외모: a\n' + Array.from({ length: 30 }, (_, i) => `#### 변신: 모습${i}\n- 외모: x${i}`).join('\n'));
ok(many[0].forms.length === 30, '모습 개수 제한 없음 (30개)');
ok(M.parseCharacters('## Characters\n### Minsu\n- Look: glasses\n#### Form: Awakened\n- When: from ep3\n- Look: silver eyes\n- sheet: ![](assets/char_Minsu_Awakened_sheet.png)')[0].forms[0].look === 'silver eyes', '영어판 #### Form: / When / Look / sheet');

// 2. 쓰기: 빈 칸 생략, 다시 읽으면 같음
const lines = M.formLines({ name: '각성 후', when: '3화부터', look: '은빛 눈', voice: '', sheets: ['assets/a.png'] });
ok(lines.join('\n') === '\n#### 변신: 각성 후\n- 때: 3화부터\n- 외모: 은빛 눈\n- 시트: ![](assets/a.png)', '모습 쓰기 (빈 칸은 줄째 생략)');
ok(M.formLines({ name: 'Awakened', when: 'from ep3', look: 'silver' }, 'en').join('\n') === '\n#### Form: Awakened\n- When: from ep3\n- Look: silver', '영어로 쓰기');
const again = M.parseCharacters('## 캐릭터\n### 민수\n- 외모: a' + lines.join('\n'))[0].forms[0];
ok(again.name === '각성 후' && again.when === '3화부터' && again.look === '은빛 눈' && again.sheets[0] === 'assets/a.png', '쓴 것을 다시 읽으면 같음');
ok(M.formSheetName('민수', '각성 후') === '캐릭터_민수_각성-후_시트' && M.formSheetName('Minsu', 'Awakened', 'en') === 'char_Minsu_Awakened_sheet', '모습 시트 그림 이름');

// 3. 모습 고르기
const pick = ctx => (M.pickForm(minsu, ctx) || { name: '기본' }).name;
ok(pick({ ep: 1 }) === '기본' && pick({ ep: 2 }) === '기본', '변신 전 화는 기본');
ok(pick({ ep: 3 }) === '각성 후' && pick({ ep: 4 }) === '각성 후', '3화부터: 각성 후');
ok(pick({ ep: 5, cut: [2, 2] }) === '각성 후' && pick({ ep: 5, cut: [2, 3] }) === '최종' && pick({ ep: 5, cut: [3, 1] }) === '최종' && pick({ ep: 9 }) === '최종', '5화 #2-3부터: 그 컷부터 최종 (가장 늦게 시작한 모습)');
ok(pick({ ep: 9, when: '10년 전' }) === '어린 시절' && pick({ ep: 9, when: '사건 전날' }) === '기본', '화에 마스터 때가 있으면(회상) 같은 때의 모습, 없으면 기본 (화 범위는 안 씀)');
ok(pick({ ep: 1, text: '민수(각성 후)가 문을 부순다' }) === '각성 후' && pick({ ep: 9, text: '민수(기본): 기억나?' }) === '기본', '컷 표기 민수(각성 후)·민수(기본)이 가장 먼저');
ok(pick({ ep: 1, text: '민수(각성 후, 외침): 비켜!' }) === '각성 후' && pick({ ep: 4, text: '민수(속마음): 음' }) === '각성 후', '대사 종류와 함께, 종류만 있으면 표기 아님');
ok(M.parseWhen('3~5화').to === 5 && M.parseWhen('ep3-5').to === 5 && M.parseWhen('7화까지').to === 7 && M.parseWhen('from ep3 #2-1').from.cut.join() === '2,1' && M.parseWhen('ep4').to === 4 && !M.parseWhen('10년 전').from, '때 읽기 (한/영, 범위, 컷, 글)');
const ranged = { name: '가', forms: [{ name: '중간', when: '3~5화', sheets: [] }] };
ok(!M.pickForm(ranged, { ep: 6 }) && M.pickForm(ranged, { ep: 4 }).name === '중간', '범위가 끝나면 기본으로');

// 4. 그림 AI에 보낼 것: 그 컷 모습 하나의 외모·시트만
const cast = M.castOf(chars, { ep: 5, cut: [2, 3], text: '민수와 팀장이 마주 본다' });
const m5 = cast.find(c => c.name === '민수');
ok(m5.form === '최종' && m5.look === '등에 빛나는 날개' && m5.voice === '단호함' && m5.faceOnly && m5.sheets.join() === minsu.sheets.join(), '모습에 시트가 없으면 기본 시트를 얼굴만 참고, 빈 칸은 기본을 따름');
const c3 = M.castOf(chars, { ep: 3, text: '민수가 달린다' })[0];
ok(c3.form === '각성 후' && c3.sheets.join() === 'assets/캐릭터_민수_각성-후_시트.png' && !c3.faceOnly && c3.voice === minsu.voice, '모습의 시트만 (기본 시트는 안 보냄)');
const ln = M.castLines([c3]);
ok(ln.length === 1 && ln[0].startsWith('- 민수(각성 후): 은빛 눈') && !ln[0].includes('둥근 안경') && !ln[0].includes('날개'), '프롬프트 줄에는 그 모습의 외모만 (다른 모습·기본 외모 없음)');
ok(M.castSheets(cast).length === 1 && M.castSheets(cast)[0].who === '민수(최종)' && M.castSheets(cast)[0].faceOnly, '첨부 시트 설명에 모습 이름');
ok(M.castOf(chars, { ep: 3, text: '아무도 없는 방' }).length === 0, '이름이 안 나오면 보내지 않음');

// 5. 마스터 순서를 바꾸면 모습의 '때' 번호도 함께
const master = fs.readFileSync(path.join(SAMPLE, '_마스터.ndc'), 'utf8');
const moved = M.moveEpisode(M.parse(master), 3, 1, fs.readdirSync(SAMPLE));
ok(M.renumberWhen('3화부터', moved.orderMap) === '1화부터' && M.renumberWhen('5화 #2-3부터, ep2', moved.orderMap) === '5화 #2-3부터, ep3', 'moveEpisode의 orderMap으로 모습의 때 번호 고치기');

// 6. 커넥터 nado_cast
(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-forms-'));
  const work = path.join(root, '나도웹툰');
  fs.cpSync(SAMPLE, work, { recursive: true });
  fs.writeFileSync(path.join(work, '작품설정.md'), withForms.replace('- 때: 3화부터', '- 때: 2화부터'));
  const p = spawn(process.execPath, [path.join(ROOT, 'connector', 'nado-mcp.js'), root], { stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '', next = 1; const waiters = {};
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', d => { out += d; let i; while ((i = out.indexOf('\n')) >= 0) { const msg = JSON.parse(out.slice(0, i)); out = out.slice(i + 1); waiters[msg.id]?.(msg); } });
  const rpc = (method, params) => new Promise(res => { const id = next++; waiters[id] = res; p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result.content.map(c => c.text || '').join('');
  await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  const tools = (await rpc('tools/list', {})).result.tools.map(t => t.name);
  ok(tools.includes('nado_cast'), '커넥터 도구 nado_cast');
  const all = await call('nado_cast', { work: '나도웹툰', file: '나도웹툰_2화.ndc' });
  ok(/나도웹툰_2화\.ndc: 2화/.test(all) && /#1-1: [^\n]*민수\(각성 후\)/.test(all), '화 전체: 컷마다 인물(모습) 한 줄');
  const one = await call('nado_cast', { work: '나도웹툰', file: '나도웹툰_2화.ndc', cut: '1-1' });
  ok(one.includes('- 민수(각성 후) / 외모: 은빛 눈') && one.includes('시트: assets/캐릭터_민수_각성-후_시트.png') && !one.includes('둥근 안경'), '컷 하나: 그 모습의 외모·시트만');
  const one1 = await call('nado_cast', { work: '나도웹툰', file: '나도웹툰_1화.ndc', cut: '1-1' });
  ok(one1.includes('- 민수 / 외모:') && one1.includes('둥근 안경') && !one1.includes('은빛'), '변신 전 화는 기본 모습');
  ok((await call('nado_cast', { work: '나도웹툰', file: '나도웹툰_2화.ndc', cut: '9-9' })).includes('컷이 없어요'), '없는 컷은 알려 줌');
  p.stdin.end();
  ok(fs.readFileSync(path.join(SAMPLE, '작품설정.md'), 'utf8') === settingText, '예시 작품은 바뀌지 않음');
  fs.rmSync(root, { recursive: true, force: true });
})();
