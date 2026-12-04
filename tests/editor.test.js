const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const outDir = process.argv[3] || fs.mkdtempSync(path.join(require('os').tmpdir(), 'nado-test-'));
const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window;
w.Element.prototype.scrollIntoView = () => {};
w.URL.createObjectURL = () => 'blob:x';
w.confirm = () => true; w.__autoAsk = true;
w.addEventListener('error', e => errors.push(e.message));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const strip = `(k,v)=> ['blob','src','saved','open','promptSrcH','promptLegacy'].includes(k) ? undefined : v`;
setTimeout(() => {
  const run = s => w.eval(s);
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join(' | '));
  run(`addCut(); addCut(); addScene(); addCut();`);
  const ids = () => run(`(()=>{const a=[];eachCut(doc,(c,si,ci)=>a.push(cutId(si,ci)));return a.join(',')})()`);
  ok(ids() === '1-1,1-2,1-3,2-1,2-2', '씬·컷 번호 자동: ' + ids());
  run(`moveCut(1,0,-1)`);
  ok(ids() === '1-1,1-2,1-3,1-4,2-1', '씬 경계 넘어 옮기기: ' + ids());
  run(`moveCut(0,3,1)`);
  ok(ids() === '1-1,1-2,1-3,2-1,2-2', '다시 다음 씬으로: ' + ids());
  ok(w.document.querySelectorAll('tr.scene-row').length === 2 && w.document.querySelectorAll('tr.gen-row[hidden]').length === 5, '씬 줄 표시, 프롬프트 줄은 접힘');

  run(`
    doc.title='나도 웹툰 작가'; doc.author='나도';
    doc.scenes[0].heading='원룸 · 새벽 2시';
    doc.scenes[1].heading='원룸 · 다음 날 아침';
    const [a,b,c] = doc.scenes[0].cuts;
    Object.assign(a, {scene:'불 꺼진 방에 모니터 불빛만 켜져 있다.\\n민수의 얼굴 클로즈업.', intent:'외롭지만 포기하지 않는 느낌.\\n차가운 방 + 따뜻한 모니터 빛', dialogue:'민수(속마음): 나도... 할 수 있을까?\\n효과음: 딸깍'});
    a.refs=[{kind:'link', href:'https://www.youtube.com/watch?v=dQw4w9WgXcQ', role:'분위기', note:'새벽 감성 영상'}];
    a.prompt='webtoon panel, close-up of a tired young man with round glasses,\\nlit only by a monitor in a dark studio apartment, 2 a.m.';
    a.results=[{img:{blob:new Blob(['x'],{type:'image/webp'}),src:'blob:x',path:'',saved:false}, role:'채택', note:''}];
    a.sketch={src:'',path:'assets/1화_1-1_콘티.svg',saved:true};
    Object.assign(b, {scene:'모니터 화면. 빈 원고 파일.', intent:'막막함', dialogue:'나레이션: 처음은 언제나 빈 칸이다.'});
    Object.assign(c, {scene:'민수가 펜 태블릿을 잡는다. 손 클로즈업.', intent:'결심', dialogue:'민수: 그래, 일단 해 보자.\\n효과음: 사각사각'});
    Object.assign(doc.scenes[1].cuts[0], {scene:'창밖이 밝다. 책상에 엎드려 잠든 민수.', intent:'따뜻한 마무리'});
    Object.assign(doc.scenes[1].cuts[1], {scene:'모니터에 완성된 첫 컷.', intent:'작은 성취', dialogue:'나레이션: 첫 컷이었다.'});
    setting.style='흑백 펜선에 따뜻한 회색 톤.\\n굵은 외곽선, 배경은 단순하게.';
    setting.world='2020년대 서울. 웹툰 작가를 꿈꾸는 평범한 직장인의 이야기.';
    setting.characters=[{name:'민수', cast:'', role:'주인공', age:'', aka:'', look:'20대 후반 남성, 짧은 검은 머리, 둥근 안경, 회색 후드티', trait:'', persona:'', voice:'소심하지만 끈기 있음. 혼잣말이 많다', tone:'', art:'굵은 먹선', memo:'낮에는 회사원, 밤에는 웹툰 지망생.', sheets:[{img:{src:'',path:'assets/캐릭터_민수_시트.png',saved:true}, role:'', note:'정면·옆·뒤'}], refs:[{img:{src:'',path:'assets/캐릭터_민수.svg',saved:true}, role:'정면', note:''}]}];
    render();`);
  const text = run(`serialize()`);
  ok(text.includes('## 씬 1 · 원룸 · 새벽 2시') && text.includes('### #2-2') && text.includes('#### 프롬프트'), '씬·컷·칸 구조');
  ok(text.includes('- 채택: ![](assets/1화_1-1_결과.webp)'), '결과 그림 이름: ' + (text.match(/- 채택.*/) || [''])[0]);
  const a = run(`JSON.stringify(parseNdc(serialize()), ${strip})`), b = run(`JSON.stringify({title:doc.title,episode:doc.episode,author:doc.author,scenes:doc.scenes}, ${strip})`);
  ok(a === b, '.ndc 저장 → 열기 왕복 동일');
  if (a !== b) { console.log(a); console.log(b); }
  const stext = run(`serializeSetting()`);
  const sa = run(`JSON.stringify(parseSetting(serializeSetting()).setting, ${strip})`), sb = run(`JSON.stringify(setting, ${strip})`);
  ok(sa === sb, '작품설정.md 저장 → 열기 왕복 동일');
  if (sa !== sb) { console.log(sa); console.log(sb); }
  ok(run(`parseNdc('---\\nformat: ndc\\n---\\n## Scene 1 · Office\\n### #1-1\\n#### Scene\\nA desk.\\n#### Dialogue\\nMIN: hi').scenes[0].cuts[0].scene`) === 'A desk.', '영어 칸 이름도 읽음');
  ok(w.document.querySelectorAll('.char').length === 1, '캐릭터 카드 표시');

  // 철칙 1: 모든 버튼에 말풍선
  const noTip = [...w.document.querySelectorAll('button')].filter(b => !b.dataset.tip && !b.closest('#picker-list') && !b.classList.contains('mb') && b.id !== 'picker-cancel' && b.id !== 'prefs-close');
  ok(noTip.length === 0, '모든 버튼에 말풍선 ' + noTip.map(b => b.textContent).join('|'));
  ok([...w.document.querySelectorAll('thead th')].every(th => th.dataset.tip), '표 머리 칸 말풍선');
  // 철칙 2: 한국어 사전과 영어 사전의 낱말이 같다
  const ko = Object.keys(w.eval('I18N.ko')), en = Object.keys(w.eval('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 맞음 (ko ${ko.length}, en ${en.length}) 빠진 것: ` + ko.filter(k => !en.includes(k)).concat(en.filter(k => !ko.includes(k))).join(','));
  run(`prefs.lang='en'; render();`);
  ok(w.document.querySelector('#b-save').textContent === 'Save' && w.document.querySelector('.scene-no').textContent === 'Scene 1', '영어 화면');
  const enText = run(`serialize()`);
  ok(enText.includes('## Scene 1 · ') && enText.includes('#### Intent') && enText.includes('setting: 작품설정.md') === false, '영어 파일 칸 이름');
  const ea = run(`JSON.stringify(parseNdc(serialize()), ${strip})`);
  const eb = run(`JSON.stringify({title:doc.title,episode:doc.episode,author:doc.author,scenes:doc.scenes}, ${strip})`);
  ok(ea === eb, '영어 파일 왕복 동일');
  ok(enText.includes('assets/ep1_1-1_Results.webp'), '영어 그림 이름: ' + (enText.match(/assets\/ep[^)]*/)||[''])[0]);
  const es = run(`JSON.stringify(parseSetting(serializeSetting()).setting, ${strip})`);
  ok(es === sb, '영어 작품 설정 왕복 동일');
  run(`prefs.lang='ko'; render();`);
  const SYN = '낮에는 회사원, 밤에는 웹툰 지망생인 민수. 새벽마다 원룸에서 혼자 그림을 그리지만 한 번도 끝까지 완성한 적이 없다.' + String.fromCharCode(10) + '어느 날 "누구나 할 수 있다"는 말을 믿고 첫 화를 끝까지 그려 보기로 한다.';
  run('setting.synopsis = ' + JSON.stringify(SYN));
  // 예시 작품 저장 (결과 그림은 실제 파일이 없으니 빼고)
  run(`doc.scenes[0].cuts[0].results=[]; doc.scenes[0].cuts[0].open=false;`);
  fs.writeFileSync(path.join(outDir, '나도웹툰_1화.ndc'), run(`serialize()`));
  fs.writeFileSync(path.join(outDir, '작품설정.md'), run(`serializeSetting()`));
  console.log('\n----- 작품설정.md -----\n' + run(`serializeSetting()`));
  console.log('----- 나도웹툰_1화.ndc (앞부분) -----\n' + run(`serialize()`).split('\n').slice(0, 48).join('\n'));
}, 300);
