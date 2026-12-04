// 인물 찾기: 성 뺀 이름(강하루 → 하루)·'- 부르는 이름:'도 같은 인물, 이름 없는 컷은 같은 씬 가까운 컷 인물을 '보일 때만' 이어받기.
// 대본을 고치면 '예전 프롬프트' 알림, 그림에 쓴 프롬프트는 칸에 남기기, 그림 AI 에 캐릭터 시트 함께 보내기. (2026-12-02 태블릿 스크린샷: 하루가 남자로 그려짐)
const { JSDOM } = require('jsdom');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const M = require(path.join(ROOT, 'ndc-master.js'));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

// 1. 엔진
const SET = `## 캐릭터

### 강하루
- 부르는 이름: 꼬맹이, 하루야
- 외모: 10대 후반 여자, 갈색 단발, 진초록 레깅스, 흰 크록스
- 시트: ![](assets/캐릭터_강하루_시트.png)

### 장태구
- 외모: 20대 초반 남자, 검은 후드 집업

### 민
- 외모: 한 글자 이름
`;
const chars = M.parseCharacters(SET);
ok(chars[0].aka === '꼬맹이, 하루야', '부르는 이름 읽기');
ok(M.callNames(chars[0]).join() === '강하루,꼬맹이,하루야,하루', '부르는 이름들: 긴 것부터, 성 뺀 이름 저절로 (' + M.callNames(chars[0]).join() + ')');
ok(M.callNames(chars[2]).join() === '민', '한 글자 이름은 그대로');
const names = t => M.castOf(chars, { text: t }).map(c => c.name + (c.near ? '*' : '')).join();
ok(names('하루가 멈칫하며 어깨를 움츠린다') === '강하루', '성 뺀 이름으로 찾음');
ok(names('꼬맹이가 뛴다') === '강하루', '부르는 이름으로 찾음');
ok(names('태구가 하루를 본다') === '강하루,장태구', '두 사람 다');
ok(names('발 클로즈업. 진초록 레깅스') === '', '이름 없고 가까운 컷도 없으면 아무도 없음');
const near = M.nearTexts(['세로로 긴 칸', '발 클로즈업', '하루의 얼굴', '태구가 다가온다'], 1);
ok(near.join('|') === '세로로 긴 칸|하루의 얼굴|태구가 다가온다', '가까운 컷 순서: 앞 컷부터, 그다음 뒤 컷');
ok(M.castOf(chars, { text: '발 클로즈업', near }).map(c => c.name + (c.near ? '*' : '')).join() === '강하루*', '이름 없는 컷은 가까운 컷 인물을 보일 때만으로');
ok(M.castLines(M.castOf(chars, { text: '발 클로즈업', near }), 'ko')[0].startsWith('- 강하루 (보일 때만): 10대 후반 여자'), '인물 줄에 (보일 때만)');
ok(M.castSheets(M.castOf(chars, { text: '발', near }))[0].near === true, '이어받은 시트에도 표시');

// 2. 편집기
const html = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window, errors = [];
w.Element.prototype.scrollIntoView = () => {};
w.URL.createObjectURL = () => 'blob:x';
w.confirm = () => true; w.__autoAsk = true;
w.addEventListener('error', e => errors.push(e.message));
setTimeout(async () => {
  const run = s => w.eval(s);
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join(' | '));
  run(`setting = parseSetting(${JSON.stringify('---\nformat: ndc-setting\nversion: 0.2\ntitle: 거북\n---\n\n' + SET)}).setting`);
  ok(run(`setting.characters[0].aka`) === '꼬맹이, 하루야', '편집기: 부르는 이름 읽기');
  ok(run(`serializeSetting()`).includes('- 부르는 이름: 꼬맹이, 하루야'), '편집기: 부르는 이름 쓰기');
  run(`renderSetting()`);
  const aka = w.document.querySelector('#s-chars input[data-tip]');
  ok(aka && aka.value === '꼬맹이, 하루야' && aka.dataset.tip.startsWith('부르는 이름\n'), '부르는 이름 칸 + 말풍선');
  run(`doc = parseNdc(${JSON.stringify('---\nformat: ndc\nversion: 0.2\ntitle: 거북\nepisode: 1\n---\n\n## 씬 1 · 골목\n\n### #1-1\n#### 장면\n세로로 긴 칸.\n\n### #1-2\n#### 장면\n발 클로즈업. 진초록 레깅스.\n#### 프롬프트\nold prompt\n\n### #1-3\n#### 장면\n하루의 얼굴 클로즈업.\n')}); render();`);
  const p13 = run(`buildCutPrompt(doc.scenes[0].cuts[2], [])`);
  ok(p13.includes('- 강하루: 10대 후반 여자, 갈색 단발'), '컷 프롬프트 요청에 "하루"의 외모가 들어감');
  const p12 = run(`buildCutPrompt(doc.scenes[0].cuts[1], [])`);
  ok(p12.includes('- 강하루 (보일 때만): 10대 후반 여자') && p12.includes('(보일 때만) 인물은'), '이름 없는 컷: 가까운 컷 인물을 보일 때만으로');
  ok(p12.indexOf('그림체') < 0 || p12.indexOf('등장인물') > -1, '요청 형태');
  ok(run(`cutPromptBase(doc.scenes[0].cuts[2])`).startsWith('characters: 강하루: 10대 후반 여자'), '기본 틀 프롬프트도 인물 외모를 맨 앞에');
  // 예전 프롬프트
  ok(run(`promptStale(doc.scenes[0].cuts[1])`) === false, '연 그대로면 예전 아님');
  ok(w.document.querySelectorAll('.stale-note:not([hidden])').length === 0, '알림 안 보임');
  run(`doc.scenes[0].cuts[1].scene = '발 클로즈업. 흰 크록스 한 짝'`);
  ok(run(`promptStale(doc.scenes[0].cuts[1])`) === true, '장면을 고치면 예전 프롬프트');
  run(`render()`);
  const note = w.document.querySelectorAll('.stale-note:not([hidden])');
  ok(note.length === 1 && note[0].dataset.tip.startsWith('예전 프롬프트\n'), '예전 프롬프트 알림 + 말풍선');
  run(`sampleFn = null`);
  ok(run(`ensureCutPrompt(doc.scenes[0].cuts[1])`) instanceof w.Promise, '');
  ok(await run(`ensureCutPrompt(doc.scenes[0].cuts[1])`) === 'old prompt', '묻지 않으면 예전 프롬프트 그대로');
  ok((await run(`ensureCutPrompt(doc.scenes[0].cuts[1], null, { renew: true })`)).startsWith('characters: 강하루 (if shown)'), '다시 만들기: 새 대본으로');
  ok(run(`promptStale(doc.scenes[0].cuts[1])`) === false, '다시 만들면 예전 아님');
  // 그림 AI로 바로 만들 때 쓴 프롬프트가 칸에 남음
  const c0 = 'doc.scenes[0].cuts[0]';
  ok(run(`${c0}.prompt`) === '', '빈 프롬프트');
  await run(`ensureCutPrompt(${c0})`);
  ok(run(`${c0}.prompt`).length > 0, '그림에 쓴 프롬프트가 프롬프트 칸에 남음');
  // 캐릭터 시트를 그림 AI 에 함께
  run(`setting.characters[0].sheets = [{ img: { blob: new Blob(['x'], { type: 'image/png' }), path: 'assets/a.png' }, role: '', note: '' }];
       shrink = async b => b; blobB64 = async () => 'eA=='; window.__sent = null; nadoImage = async (p, refs) => { window.__sent = { p, refs }; return {}; };`);
  await run(`drawCut('a girl', doc.scenes[0].cuts[2])`);
  const sent = w.__sent;
  ok(sent && sent.refs.length === 1 && sent.refs[0].type === 'image/png' && sent.p.includes('character sheets'), '그림 AI에 캐릭터 시트 1장 + 안내 한 줄');
  run(`addScene(); doc.scenes[1].cuts[0].scene = '빈 길'`);
  await run(`drawCut('a road', doc.scenes[1].cuts[0])`);
  ok(w.__sent.refs.length === 0 && w.__sent.p.startsWith('a road, no blood, no injury, not looking at the camera, eyes on someone or something within the scene. Hand-drawn illustration') && w.__sent.p.includes('not photorealistic'), '인물 없는 컷은 시트 없이 (그림체가 없으면 실사 막음말만)');

  // 3. 커넥터 nado_cast
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-callname-'));
  const work = path.join(root, '거북');
  fs.mkdirSync(work);
  fs.writeFileSync(path.join(work, '작품설정.md'), SET);
  fs.writeFileSync(path.join(work, '거북_1화.ndc'), '---\nformat: ndc\nepisode: 1\n---\n\n## 씬 1\n\n### #1-1\n#### 장면\n발 클로즈업.\n\n### #1-2\n#### 장면\n하루가 멈칫한다.\n\n## 씬 2\n\n### #2-1\n#### 장면\n빈 골목.\n');
  const p = spawn(process.execPath, [path.join(ROOT, 'connector', 'nado-mcp.js'), root], { stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '', next = 1; const waiters = {};
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', d => { out += d; let i; while ((i = out.indexOf('\n')) >= 0) { const msg = JSON.parse(out.slice(0, i)); out = out.slice(i + 1); waiters[msg.id]?.(msg); } });
  const rpc = (method, params) => new Promise(res => { const id = next++; waiters[id] = res; p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result.content.map(c => c.text || '').join('');
  await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  const all = await call('nado_cast', { work: '거북', file: '거북_1화.ndc' });
  ok(/#1-1: 강하루\(보일 때만\)/.test(all) && /#1-2: 강하루\n/.test(all) && /#2-1: -/.test(all), '커넥터: 성 뺀 이름·가까운 컷(같은 씬만) (' + all.replace(/\n/g, ' / ') + ')');
  const one = await call('nado_cast', { work: '거북', file: '거북_1화.ndc', cut: '1-2' });
  ok(one.includes('- 강하루 / 외모: 10대 후반 여자') && one.includes('시트: assets/캐릭터_강하루_시트.png'), '커넥터: 하루의 외모·시트');
  p.stdin.end();
  fs.rmSync(root, { recursive: true, force: true });
  process.exit();
}, 300);
