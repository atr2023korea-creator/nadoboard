const path = require('path');
const ROOT = path.join(__dirname, '..');
// Claude 안(아티팩트)에서 연 것처럼 꾸며서 시험: sample(Claude에게 묻기), downloads(내려받기), zip 저장·열기, 화면 안 확인 창
const { JSDOM } = require('jsdom');
const fs = require('fs');
const JSZip = require('jszip');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
// 시험 환경 전용: Node용 JSZip은 Blob을 직접 못 다뤄서, 브라우저판처럼 동작하게 바꿔 준다 (편집기 코드는 그대로)
{
  const P = JSZip.prototype, file = P.file, gen = P.generateAsync, load = JSZip.loadAsync;
  P.file = function (name, data, o) { if (arguments.length < 2) return file.apply(this, arguments); if (data && typeof data === 'object' && typeof data.arrayBuffer === 'function') data = data.arrayBuffer(); return file.call(this, name, data, o); };
  P.generateAsync = function (o, cb) { if (o && o.type === 'blob') return gen.call(this, { ...o, type: 'arraybuffer' }, cb).then(b => new Blob([b], { type: 'application/zip' })); return gen.call(this, o, cb); };
  JSZip.loadAsync = async function (data, o) {
    if (data && typeof data.arrayBuffer === 'function') data = await data.arrayBuffer();
    const z = await load.call(JSZip, data, o);
    for (const e of Object.values(z.files)) { const a = e.async.bind(e); e.async = t => t === 'blob' ? a('arraybuffer').then(b => new Blob([b])) : a(t); }
    return z;
  };
}
const errors = [], calls = [], saved = [];
const OUTLINE = ['## 1부 · 시작', '꿈을 꺼낸다.', '', '### 1화 · 빈 원고', '- 요약: 결심한다', '- 끝 훅: 그림자', '', '### 2화 · 두 번째 컷', '- 요약: 들킨다', '- 끝 훅: 팀장의 한마디', '', '## 복선', '- 1화: 펜 → 거둘 곳: 2화'].join('\n');
const NDC = n => ['---', 'format: ndc', 'version: 0.2', 'title: 테스트', `episode: ${n}`, '---', '', '## 씬 1 · 원룸', '', '### #1-1', '#### 장면', `${n}화 첫 장면`, '#### 대사', '민수: 안녕', '', '### #1-2', '#### 장면', '두 번째 컷'].join('\n');
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://claude.ai/',
  beforeParse(w) {
    const sample = async (input, opts) => {
      calls.push({ input, images: opts.images?.length || 0, cache: opts.cache });
      await new Promise(r => setTimeout(r, 5));
      const text = (input.includes('전체 목차') || input.includes('연재 목차의 첫 부')) ? OUTLINE : input.includes('이미지 생성 AI용') ? 'webtoon panel, a young man with round glasses' : NDC(/(\d+)화 얼개/.exec(input)?.[1] || 1);
      opts.onText({ text: text.slice(0, 10), delta: text.slice(0, 10) });
      return { text, truncated: false, modelTierApplied: 'default' };
    };
    sample.limits = async () => ({ maxPromptBytes: 262144, images: { maxCount: 3, maxInputBytes: 2e7, mediaTypes: ['image/png'] } });
    const downloads = { save: async req => { saved.push(req); return { status: 'saved' }; } };
    w.claude = { use: async name => ({ sample, downloads })[name] ?? null };
    w.JSZip = JSZip;
    w.Blob = globalThis.Blob; w.File = globalThis.File; // 시험 환경: Node용 JSZip이 알아보는 Blob
  },
});
const w = dom.window;
w.Element.prototype.scrollIntoView = () => {};
let n = 0; w.URL.createObjectURL = () => 'blob:x' + (n++);
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; this.onclose?.(); };
w.addEventListener('error', e => errors.push(e.message));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const $ = s => w.document.querySelector(s);
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
setTimeout(async () => {
  const run = s => w.eval(s);
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));
  ok(w.document.body.classList.contains('has-claude'), 'Claude 안에서는 "Claude로 바로" 버튼이 켜짐');
  ok(run('canFolder()') === false, 'Claude 안에서는 폴더 직접 저장 대신 zip');

  // 화면 안 확인 창 (confirm 대신)
  run(`doc.scenes[0].cuts[0].scene = '지울 내용'; render();`);
  const p = run('removeCut(0, 0)');
  await wait(5);
  ok($('#ask-dlg').open && $('#ask-msg').textContent.includes('#1-1'), '지우기 전에 화면 안 확인 창이 뜸');
  $('#ask-no').click(); await p;
  ok(run('doc.scenes[0].cuts[0].scene') === '지울 내용', '취소하면 그대로');
  const p2 = run('removeCut(0, 0)'); await wait(5); $('#ask-yes').click(); await p2;
  ok(run('doc.scenes[0].cuts[0].scene') === '', '확인하면 지워짐');
  const p3 = run(`ask('파일 이름', { input: '기본값' })`); await wait(5);
  ok(!$('#ask-input').hidden && $('#ask-input').value === '기본값', '글자 입력 창');
  $('#ask-input').value = '새이름'; $('#ask-yes').click();
  ok(await p3 === '새이름', '입력한 글자를 돌려줌');

  // 한 번에 얼개: Claude로 바로 만들기
  w.__autoAsk = true;
  run(`setting.synopsis = '웹툰 작가를 꿈꾸는 민수'; setting.style = '흑백 펜선'; setting.characters = [{name:'민수', look:'둥근 안경', voice:'', memo:'', refs:[]}];`);
  $('#b-syn').click();
  w.document.querySelectorAll('#syn-modes .mode')[1].querySelector('input').checked = true;
  w.document.querySelectorAll('#syn-modes .mode')[1].querySelector('input').dispatchEvent(new w.Event('change'));
  $('#b-ai-once').click(); await wait(80);
  ok(run('doc.title') === '테스트' && run('doc.scenes[0].cuts.length') === 2, '한 번에: Claude 답이 바로 표로 들어옴');
  ok(calls[0].cache === false && calls[0].input.includes('## 시놉시스'), '요청에 시놉시스, 매번 새로 묻기(cache:false)');

  // 트리 방식: 목차 → 화
  $('#b-syn').click();
  $('#syn-eps').value = '5'; $('#b-ai-outline').click(); await wait(80); // 10화 이하는 한 번에
  ok(run('parseOutline(outlineText).parts[0].eps.length') === 2 && $('#syn-ep').options.length === 2, 'Claude로 목차 만들기 → 목차 칸과 화 목록');
  $('#syn-ep').value = '2'; $('#syn-ep').dispatchEvent(new w.Event('change'));
  $('#b-ai-ep').click(); await wait(80);
  const last = calls[calls.length - 1].input;
  ok(last.includes('2화 얼개') && last.includes('앞 화: 1화'), '이 화 요청에 앞 화 맥락');
  ok(run('doc.episode') === '2' && run('doc.scenes[0].cuts[0].scene') === '2화 첫 장면', 'Claude로 이 화 만들기 → 표로 들어옴');

  // 컷마다 Claude로 프롬프트 쓰기 (콘티 그림 함께)
  w.__nb = new Blob(['x'], { type: 'image/png' });
  run(`doc.scenes[0].cuts[0].sketch = { blob: window.__nb, src:'blob:s', path:'', saved:false }; doc.scenes[0].cuts[0].open = true; render();`);
  const aiBtn = [...w.document.querySelectorAll('tr.gen-row button')].find(b => b.textContent === 'AI(Claude)로 프롬프트 쓰기');
  ok(!!aiBtn && !!aiBtn.dataset.tip, '컷의 "Claude로 프롬프트 쓰기" 버튼과 말풍선');
  aiBtn.click(); await wait(80);
  const pc = calls[calls.length - 1];
  ok(pc.input.includes('민수: 둥근 안경') && pc.input.includes('그림체: 흑백 펜선') && pc.images === 1 && pc.input.includes('1번 러프 콘티'), '프롬프트 요청에 이 컷의 인물 외모·그림체·콘티 그림');
  ok(run('doc.scenes[0].cuts[0].prompt') === 'webtoon panel, a young man with round glasses, no blood, no injury, not looking at the camera, looking off-camera.', 'Claude 답이 프롬프트 칸에 저장');

  // zip 저장 → 다시 열기
  run(`fileName = '테스트_2화.ndc'`);
  await run('save(false)'); await wait(50);
  ok(saved.length === 1 && saved[0].filename === '테스트.zip', 'Claude 안에서 저장 = 내려받기 기능으로 zip: ' + (saved[0]?.filename));
  const z = await JSZip.loadAsync(await saved[0].data.arrayBuffer());
  const names = Object.keys(z.files).filter(k => !z.files[k].dir).sort();
  ok(names.includes('테스트/테스트_2화.ndc') && names.includes('테스트/작품설정.md') && names.includes('테스트/_마스터.ndc') && names.some(k => /테스트\/assets\/2화_1-1_콘티\.png/.test(k)), 'zip 안: 대본·작품설정·구성·콘티 그림 ' + names.join(', '));
  const before = run(`JSON.stringify({ d: doc.scenes.map(s => s.cuts.map(c => [c.scene, c.prompt, c.sketch && c.sketch.path])), syn: setting.synopsis, o: outlineText })`);
  run(`doc = newDoc(); setting = newSetting(); outlineText = ''; render();`);
  const file = new File([await saved[0].data.arrayBuffer()], '테스트.zip');
  await run('openPickedZip')(file); await wait(50);
  const after = run(`JSON.stringify({ d: doc.scenes.map(s => s.cuts.map(c => [c.scene, c.prompt, c.sketch && c.sketch.path])), syn: setting.synopsis, o: outlineText })`);
  if (before !== after) { console.log('토스트:', $('#toast').textContent); console.log('전', before); console.log('후', after); }
  ok(before === after, 'zip으로 저장한 작품을 다시 열면 내용·콘티·작품설정·구성이 같음');
  ok(run('!!doc.scenes[0].cuts[0].sketch.file'), '다시 연 그림도 Claude에게 보여 줄 수 있게 파일로 보관');

  // 영어
  run(`prefs.lang = 'en'; render(); renderSynDialog();`);
  ok($('#b-ai-once').textContent === 'Make it with AI (Claude)' && [...w.document.querySelectorAll('tr.gen-row button')].some(b => b.textContent === 'AI prompt (Claude)'), '영어판 버튼');
  const ko = Object.keys(w.eval('I18N.ko')), en = Object.keys(w.eval('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  const noTip = [...w.document.querySelectorAll('button')].filter(b => !b.dataset.tip && !b.closest('#picker-list') && !b.classList.contains('mb') && !['picker-cancel', 'prefs-close'].includes(b.id));
  ok(noTip.length === 0, '모든 버튼 말풍선 ' + noTip.map(b => b.id || b.textContent).join('|'));
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join('|'));
}, 300);
