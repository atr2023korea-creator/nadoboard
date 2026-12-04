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
const $ = s => w.document.querySelector(s);
const tick = () => new Promise(r => setTimeout(r, 20));
setTimeout(async () => {
  const run = s => w.eval(s);
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));
  $('#b-syn').click();
  const modes = [...w.document.querySelectorAll('#syn-modes .mode')];
  ok(modes.length === 2 && modes[0].classList.contains('on') && modes[0].querySelector('.badge')?.textContent === '추천', '트리 방식이 첫째·기본·추천 표시');
  ok($('#syn-mode-desc').textContent.includes('스노우플레이크') && $('#syn-mode-desc').textContent.includes('정답은 아니에요'), '트리 방식 설명(요약) 표시');
  ok(modes.every(m => m.dataset.tip), '방식 카드 말풍선');
  ok(!$('#syn-tree').hidden && $('#syn-once').hidden, '트리 패널 보임');
  modes[1].querySelector('input').checked = true; modes[1].querySelector('input').dispatchEvent(new w.Event('change'));
  ok($('#syn-tree').hidden && !$('#syn-once').hidden && $('#syn-mode-desc').textContent.includes('짧은 이야기'), '한 번에 방식으로 바꾸기');
  w.document.querySelectorAll('#syn-modes .mode')[0].querySelector('input').checked = true;
  w.document.querySelectorAll('#syn-modes .mode')[0].querySelector('input').dispatchEvent(new w.Event('change'));
  // 1단계
  run(`setting.synopsis='회사원 민수가 웹툰 작가의 꿈을 이루는 이야기'`);
  w.document.querySelectorAll('#syn-kind .chip')[1].click(); // 완결형 (기본은 연재형)
  $('#syn-eps').value = '12';
  $('#b-outline-prompt').click(); await tick();
  ok(clip.includes('전체 12화') && clip.includes('## 1부 · (제목)') && clip.includes('## 복선') && clip.includes('회사원 민수'), '1단계 목차 요청');
  // Claude 답(목차)을 붙여넣었다고 치고
  const outline = `## 1부 · 시작
민수가 꿈을 다시 꺼낸다.

### 1화 · 빈 원고
- 요약: 민수가 처음으로 끝까지 그려 보기로 결심한다
- 끝 훅: 모니터에 낯선 그림자가 비친다

### 2화 · 그림자
- 요약: 그림자의 정체를 쫓는다
- 끝 훅: 그림자가 말을 건다

## 2부 · 위기
마감과 슬럼프.

### 3화 · 마감
- 요약: 첫 공모전 마감이 다가온다
- 끝 훅: 파일이 사라진다

## 복선
- 1화: 오래된 펜 → 거둘 곳: 3화
- 2화: 그림자의 목소리 → 거둘 곳: 12화`;
  $('#syn-outline').value = outline; $('#syn-outline').dispatchEvent(new w.Event('input'));
  await new Promise(r => setTimeout(r, 400));
  const opts = [...$('#syn-ep').options].map(o => o.textContent);
  ok(opts.length === 3 && opts[1].startsWith('2화 · 그림자'), '목차에서 화 목록: ' + opts.join(' | '));
  $('#syn-ep').value = '2'; $('#syn-ep').dispatchEvent(new w.Event('change'));
  ok($('#syn-ep-info').textContent.includes('앞 화: 1화 · 빈 원고') && $('#syn-ep-info').textContent.includes('다음 화: 3화 · 마감'), '앞뒤 화 정보');
  $('#b-ep-prompt').click(); await tick();
  ok(clip.includes('2화 얼개') && clip.includes('episode: 2') && clip.includes('앞 화: 1화 빈 원고') && clip.includes('끝 훅: 모니터에 낯선 그림자') && clip.includes('그림자의 목소리 → 거둘 곳: 12화') && !clip.includes('오래된 펜'), '2단계 요청에 앞뒤 화·관련 복선만');
  // 저장 파일
  const ot = run(`serializeOutline()`);
  ok(ot.startsWith('---\nformat: ndc-master') && ot.includes('### 2화 · 그림자'), '목차는 마스터 형식 (format: ndc-master)');
  ok(run(`stripFrontMatter(serializeOutline())`) === outline.trim(), '구성 파일 왕복 동일');
  ok(run(`fullText()`).includes('===== _마스터.ndc ====='), 'AI용 복사에 마스터(목차) 포함');
  // 영어
  run(`prefs.lang='en'; render(); renderSynDialog();`);
  ok($('#syn-mode-desc').textContent.includes('Snowflake Method') && w.document.querySelector('#syn-modes .badge').textContent === 'Recommended', '영어 설명·추천 표시');
  const enOut = ['## Part 1 · Start', 'flow', '', '### 1 · Blank page', '- Summary: decides', '- Hook: shadow', '', '## Foreshadowing', '- 1: pen → paid off in: 3'].join('\n');
  ok(w.eval('parseOutline')(enOut).parts[0].eps[0].hook === 'shadow' && w.eval('parseOutline')(enOut).foreshadow.length === 1, '영어 목차 읽기');
  ok(run(`outlineName()`) === '_master.ndc', '목차 파일 이름 (영어판 _master.ndc, 한국어 _마스터.ndc)');
  const ko = Object.keys(w.eval('I18N.ko')), en = Object.keys(w.eval('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  const noTip = [...w.document.querySelectorAll('button, select, #syn-dlg input[type=number], .mode, .chip')].filter(b => !b.dataset.tip && !b.closest('#picker-list') && !b.classList.contains('mb') && !['picker-cancel','prefs-close','p-lang'].includes(b.id));
  ok(noTip.length === 0, '버튼·메뉴 말풍선 ' + noTip.map(b => b.id || b.textContent).join('|'));
}, 300);
