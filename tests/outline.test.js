const path = require('path');
const ROOT = path.join(__dirname, '..');
const { JSDOM } = require('jsdom');
const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window;
w.Element.prototype.scrollIntoView = () => {};
w.URL.createObjectURL = () => 'blob:x';
w.HTMLDialogElement.prototype.showModal = function(){ this.open = true; };
w.HTMLDialogElement.prototype.close = function(){ this.open = false; };
w.confirm = () => true; w.__autoAsk = true;
let clip = '';
Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async s => { clip = s; } } });
w.addEventListener('error', e => errors.push(e.message));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
setTimeout(async () => {
  const run = s => w.eval(s);
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));
  // 분배
  ok(run(`distribute(30, STRUCTURES.saveCat.beats).reduce((a,b)=>a+b,0)`) === 30 && run(`Math.min(...distribute(30, STRUCTURES.saveCat.beats))`) >= 1, 'Save the Cat 30컷 분배 (합 30, 최소 1): ' + run(`distribute(30, STRUCTURES.saveCat.beats).join(',')`));
  ok(run(`distribute(5, STRUCTURES.saveCat.beats).reduce((a,b)=>a+b,0)`) === 15, '컷이 단계보다 적으면 단계마다 1컷');
  for (const k of ['webtoonEp','kishoten','threeAct','horror4']) ok(run(`distribute(40, STRUCTURES.${k}.beats).reduce((a,b)=>a+b,0)`) === 40, `${k} 40컷 분배: ` + run(`distribute(40, STRUCTURES.${k}.beats).join(',')`));
  ok(run(`autoStructure(['horror'])`) === 'horror4' && run(`autoStructure(['comedy'])`) === 'kishoten' && run(`autoStructure(['romance'])`) === 'webtoonEp', '장르에 맞게 자동 구조');
  // 대화창
  w.document.querySelector('#b-syn').click();
  ok(w.document.querySelector('#syn-dlg').open && w.document.querySelectorAll('#syn-genres .chip').length === 43 && w.document.querySelectorAll('#syn-genres .adult-mark').length === 7, '대화창 열림, 장르 42개 (성인 6개·성인 라벨은 19 표시)');
  const chips = [...w.document.querySelectorAll('#syn-genres .chip')];
  ok(chips.every(c => c.dataset.tip), '장르 칩 말풍선');
  // 독자층: 장르와 따로 하나. 고르면 Claude 요청에 그 독자층 요령이 들어간다
  const aud = w.document.querySelector('#syn-audience');
  ok(aud.options.length === 6 && aud.value === '' && aud.dataset.tip, '독자층 고르기 (정하지 않음 + 5개, 말풍선)');
  ok(!run(`buildPrompt('webtoonEp', [], 10)`).includes('## 독자층'), '독자층을 안 고르면 요청에 없음');
  aud.value = 'shojo'; aud.dispatchEvent(new w.Event('change'));
  ok(run(`buildPrompt('webtoonEp', [], 10)`).includes('## 독자층: 소녀') && run(`buildOutlinePrompt('webtoonEp', [], 10)`).includes('## 독자층: 소녀'), '독자층이 두 요청에 들어감');
  aud.value = ''; aud.dispatchEvent(new w.Event('change'));
  const horror = chips.find(c => c.textContent === '공포'); horror.querySelector('input').checked = true; horror.querySelector('input').dispatchEvent(new w.Event('change'));
  ok(w.document.querySelector('#syn-beats').textContent.includes('등장 → 발견 → 확인 → 대결'), '단계 미리보기: ' + w.document.querySelector('#syn-beats').textContent);
  w.document.querySelector('#syn-cuts').value = '20';
  w.document.querySelector('#b-skeleton').click(); await new Promise(r => setTimeout(r, 30));
  ok(run(`doc.scenes.map(s=>s.heading+':'+s.cuts.length).join(' / ')`) === '등장:5 / 발견:5 / 확인:5 / 대결:5', '공포 뼈대: ' + run(`doc.scenes.map(s=>s.heading+':'+s.cuts.length).join(' / ')`));
  ok(run(`doc.scenes[0].cuts[0].intent`).includes('· 공포: 이상한 징후'), '첫 컷 연출 의도에 장르 요령: ' + JSON.stringify(run(`doc.scenes[0].cuts[0].intent`)));
  // 요청 복사
  w.document.querySelector('#b-syn').click();
  w.document.querySelector('#b-prompt').click(); await new Promise(r => setTimeout(r, 20));
  ok(clip === '', '시놉시스 없으면 복사 안 함');
  run(`setting.synopsis='웹툰 작가를 꿈꾸는 회사원 민수가 밤마다 원룸에서 그림을 그리다 모니터 속 이상한 그림자를 본다.'; setting.characters=[{name:'민수',look:'둥근 안경',voice:'소심함',memo:'',refs:[]}]`);
  w.document.querySelector('#b-prompt').click(); await new Promise(r => setTimeout(r, 20));
  ok(clip.includes('## 시놉시스') && clip.includes('캐럴') && clip.includes('- 민수: 둥근 안경') && clip.includes('약 20개'), 'Claude용 요청에 시놉시스·장르 지식·캐릭터·컷 수');
  // 가져오기 (코드 블록에 싸여 와도)
  const answer = "네, 만들었습니다.\n```markdown\n---\nformat: ndc\nversion: 0.2\ntitle: 그림자\nepisode: 1\n---\n\n# 그림자 1화\n\n## 씬 1 · 원룸 · 새벽\n\n### #1-1\n\n#### 장면\n모니터 불빛.\n\n#### 대사\n민수(속마음): 뭐지?\n\n### #1-2\n\n#### 장면\n화면 속 그림자.\n```\n";
  w.document.querySelector('#syn-paste').value = answer;
  w.document.querySelector('#b-import').click(); await new Promise(r => setTimeout(r, 30));
  ok(run(`doc.title`) === '그림자' && run(`doc.scenes[0].cuts.length`) === 2 && run(`doc.scenes[0].cuts[0].dialogue`) === '민수(속마음): 뭐지?', '코드 블록에 싸인 답 가져오기');
  w.document.querySelector('#syn-paste').value = '그냥 글';
  w.document.querySelector('#b-import').click(); await new Promise(r => setTimeout(r, 30));
  ok(run(`doc.title`) === '그림자', '형식 아닌 글은 가져오지 않음');
  // 시놉시스는 작품 설정에 저장
  const st = run(`serializeSetting()`);
  ok(st.includes('## 시놉시스\n웹툰 작가를') && run(`parseSetting(serializeSetting()).setting.synopsis`) === run(`setting.synopsis`), '시놉시스 작품 설정 왕복');
  // 영어
  run(`prefs.lang='en'; render(); renderSynDialog();`);
  ok(w.document.querySelector('#b-syn').textContent === 'Set up the whole work at once' && [...w.document.querySelectorAll('#syn-genres .chip')].some(c => c.textContent === 'Horror'), '영어 화면 (버튼·장르)');
  run(`doc.scenes = buildSkeleton('kishoten', ['comedy'], 8)`);
  ok(run(`doc.scenes[2].heading`) === 'Ten · Twist' && run(`doc.scenes[2].cuts[0].intent`).includes('Comedy: Twist the expectation'), '영어 뼈대');
  ok(run(`parseSetting(serializeSetting()).setting.synopsis`) === run(`setting.synopsis`) && run(`serializeSetting()`).includes('## Synopsis'), '영어 시놉시스 왕복');
  const ko = Object.keys(w.eval('I18N.ko')), en = Object.keys(w.eval('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  const noTip = [...w.document.querySelectorAll('button')].filter(b => !b.dataset.tip && !b.closest('#picker-list') && !b.classList.contains('mb') && b.id !== 'picker-cancel' && b.id !== 'prefs-close');
  ok(noTip.length === 0, '모든 버튼 말풍선 ' + noTip.map(b => b.id || b.textContent).join('|'));
}, 300);
