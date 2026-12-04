// 2026-12-02 대표님 목록: 홈 화면(시작 첫 화면·정책 경고 끄기)·홈 메뉴 항목은 파일·편집으로, 속성 탭 → AI 탭(모든 AI 버튼, 지금 탭 것만 켜짐),
// 표 맨 아래 [이전 화][다음 화], 모든 컷 그림이 정책으로 멈추면 [건너뛰고 계속]·[이어서], 30컷 대본이 끊기면 남은 컷 이어서
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window, errors = [];
w.Element.prototype.scrollIntoView = () => {};
w.URL.createObjectURL = () => 'blob:x';
w.confirm = () => true; w.__autoAsk = true;
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
w.addEventListener('error', e => errors.push(e.message));
const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
setTimeout(async () => {
  const run = s => w.eval(s);
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join(' | '));
  // 1. 홈 화면
  ok(!$('#home').hidden && !$('#home-warn').hidden && $('#home-warn').textContent.includes('폭력') && $('#home-warn').textContent.includes('성적인 표현'), '시작 첫 화면은 홈 + 정책 경고');
  ok($$('#home button').every(b => b.dataset.tip), '홈 화면 모든 버튼 말풍선');
  $('#home-warn-x').click();
  ok($('#home-warn').hidden && run('prefs.homeWarnOff') === true, '경고 ✕ → 닫고 다시 안 띄움');
  // 어도비식 홈: 위 [새 작품][열기], 새 작품 빠르게 시작(판·컷 길이 모양), 최근 작품, 오른쪽 위 내 정보
  const pre = $$('#home-presets .home-preset');
  ok($('#home-h').textContent === '나도보드에 오신 것을 환영합니다' && $('#home-new') && $('#home-open') && pre.length === 6 && pre[0].textContent.includes('웹툰 · 휴대폰 1화면') && pre[0].textContent.includes('800 × 1422') && pre[2].textContent.includes('800 × 2844') && pre.every(b => b.dataset.tip && b.querySelector('.shape')), '홈: 새 작품·열기, 빠르게 시작(웹툰 휴대폰 1화면·1.5배·2배, 소설, 영상 세로·가로) 모양 카드 (말풍선)');
  ok($('#home-recent').textContent.includes('아직 연 작품이 없어요') && $('#home-me').textContent.includes('로그인') && $('#home-me').dataset.tip.startsWith('로그인'), '최근 작품(없으면 안내), 오른쪽 위 로그인');
  run(`nado.token = 'tk'; nado.email = 'me@x.com'; nado.credits = 120; renderHome();`);
  $('#home-me').click();
  ok($('#home-email').textContent === 'me@x.com' && !$('#home-me-dd').hidden && $('#home-me-info').textContent.includes('남은 크레딧: 120') && $('#home-me-out').textContent === '로그아웃', '로그인하면 동그라미 + 이메일, 누르면 내 정보·로그아웃');
  { const kids = [...$('.tb-right').children].map(e => e.id || e.className); ok(!$('#home .home-me') && kids.indexOf('cloud-st') < kids.indexOf('home-me-box') && kids.indexOf('home-me-box') === kids.indexOf('b-prefs') - 1, '내 정보(로그인)는 맨 위 막대의 클라우드와 설정 사이 (홈 화면 안 아님)'); }
  $('#home-me-dd').hidden = true; run(`nado.token = ''`);
  pre[3].click(); await wait(80);
  ok($('#home').hidden && run('medView') === 'novel' && $('#syn-dlg').open, '빠르게 시작 [소설] → 소설 판 + 시놉시스 창');
  $('#mb-home').click(); await wait();
  ok(!$('#home').hidden && $('#home-warn').hidden && !$('#m-home .dd'), '[홈] 메뉴 이름 = 홈 화면 (펼치는 메뉴 없음, 끈 경고는 그대로 꺼짐)');
  $('#home').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  ok($('#home').hidden, 'Esc 로 편집 화면');
  run(`openHome()`); $$('#home-presets .home-preset')[2].click(); await wait(80);
  ok(run('medView') === 'webtoon' && run('cutSize().h') === 2844 && $('#m-cutsize').value === 'p2' && $('#m-cutsize').dataset.tip, '빠르게 시작 [웹툰 2배] → 웹툰 판, 컷 그림 크기 800×2844 (콘티 표 위에서 바꿀 수 있음)');
  run(`openHome()`); $('#home-new').click(); await wait(80);
  ok($('#home').hidden && run('medView') === 'webtoon' && !run('dir') && run('curTab') === 'syn', '[새 작품] → 묻지 않고 바로 빈 작업 화면 (시놉시스 창부터)');
  // 2. 홈 메뉴 항목은 파일·편집으로
  ok($('#m-file #b-syn') && ['t-addscene', 't-addcut', 't-genall', 't-videoall', 'b-gaps', 'b-check'].every(id => $('#m-edit #' + id)), '홈 메뉴 항목 → 파일(작품 설정 한번에)·편집(씬·컷·그림·영상·빈 칸·검사)');
  // 3. AI 탭
  run(`doc.scenes[0].cuts[0].scene = '골목'; render(); showTab('conti'); setPane('prev', true, false); setPrevTab('prop');`); await wait();
  ok($('#prop-h').textContent === 'AI' && $('#prop-h').dataset.ic === '🤖', '속성 탭 → AI 탭');
  const grp = tab => $(`#ai-acts .ai-grp[data-tab="${tab}"]`);
  ok($('#ai-acts .ai-grp').dataset.tab === 'conti' && !grp('conti').classList.contains('off') && grp('dir').classList.contains('off'), 'AI 탭: 지금 연 [콘티 표] 묶음이 맨 위, 나머지는 회색');
  ok([...grp('dir').querySelectorAll('button')].every(b => b.disabled && b.dataset.tip.includes('[연출 설정] 탭을 열면')), '다른 탭의 AI 버튼은 꺼짐 + 말풍선에 어디서 쓰는지');
  ok($$('#ai-acts button').every(b => b.dataset.tip && /AI/.test(b.textContent)), 'AI 탭 버튼 글자에 모두 AI (크레딧 드는 버튼)');
  const gen = grp('conti').querySelector('[data-ai-act="genAll"]');
  ok(gen && !gen.disabled, '콘티 표에서는 [AI 대본대로 그림] 켜짐');
  let clicked = 0; $('#t-genall').addEventListener('click', () => clicked++, { once: true });
  gen.click(); await wait();
  ok(clicked === 1, 'AI 탭 버튼 = 원래 기능을 그대로 부름');
  await wait(80); run(`document.querySelectorAll('dialog[open]').forEach(d => d.close())`);
  run(`showTab('chars')`); await wait();
  ok(!grp('chars').classList.contains('off') && grp('conti').classList.contains('off') && $('#ai-acts .ai-grp').dataset.tab === 'chars', '가운데 탭을 바꾸면 AI 탭도 그 탭 것만 켜짐');
  run(`showTab('conti')`);
  // 4. 이전 화·다음 화
  run(`outlineText = stripFrontMatter('---\\nformat: ndc-master\\nversion: 0.3\\ntitle: 나도\\nlang: ko\\n---\\n\\n## 1부 · 시작\\n\\n### 1화 · 아침\\n- 요약: a\\n\\n### 2화 · 옥상\\n- 요약: b\\n'); doc.episode = '1'; fileName = ''; render();`);
  ok($('#b-ep-prev').disabled && !$('#b-ep-next').disabled && $('#b-ep-prev').dataset.tip && $('#b-ep-next').dataset.tip && $('#b-ep-next').closest('.bottom'), '표 맨 아래 줄 오른쪽 끝에 [이전 화][다음 화] (1화: 이전 꺼짐)');
  // 5. 모든 컷 그림: 정책으로 멈추면 건너뛰고 계속
  run(`doc = newDoc(); doc.scenes[0].cuts[0].scene = '컷1'; addCut(); doc.scenes[0].cuts[1].scene = '컷2'; render();
       nado.token = 'tok'; nado.credits = 99; ensureCutPrompt = async c => 'p ' + c.scene; keepNewImgs = async () => {}; showTab('conti');
       drawCut = async (p, c) => { if (c.scene === '컷1') throw { code: 'refused', info: { by: 'provider' } }; return imgFromBlob(new Blob(['i'], { type: 'image/png' })); };`);
  await run(`genAll($('#t-genall'))`); await wait(80);
  const skip = $$('#prob-dlg button').find(b => b.textContent === '#1-1 건너뛰고 계속');
  ok($('#prob-dlg').open && skip && skip.dataset.tip && $('#prob-dlg').textContent.includes('#1-1에서 멈췄어요'), '정책으로 멈추면 [#1-1 건너뛰고 계속] (멈춘 곳·남은 컷 수)');
  skip.click(); await wait(150);
  ok(run('doc.scenes[0].cuts[1].results.length') === 1 && run('doc.scenes[0].cuts[0].results.length') === 0, '건너뛰고 남은 컷(#1-2)을 그림');
  // 6. 대본이 길이 제한으로 끊기면 남은 컷을 이어서
  run(`doc = newDoc(); doc.episode = '1'; doc.scenes[0].heading = '골목'; doc.scenes[0].cuts[0].scene = '첫 컷'; addCut(); doc.scenes[0].cuts[1].scene = '둘째 컷'; render();
       $('#syn-cuts').value = '4'; runClaude.truncated = true;
       window.__pasteAnswer = '## 씬 1 · 골목\\n\\n### #1-3\\n#### 장면\\n셋째 컷\\n\\n## 씬 2 · 방\\n\\n### #2-1\\n#### 장면\\n넷째 컷\\n';`);
  ok(run(`scriptMorePrompt('1', 4)`).includes('## 이어서 쓰기') && run(`scriptMorePrompt('1', 4)`).includes('2컷까지 썼다'), '이어서 쓰기 요청: 앞 끝부분 + 남은 컷 수');
  await run(`scriptFill('1', {})`); await wait();
  ok(run('docStats(doc).c') === 4 && run('doc.scenes.length') === 2 && run('doc.scenes[0].cuts.length') === 3, '끊긴 대본 → 남은 컷을 이어 붙임 (같은 씬은 합침)');
  run(`runClaude.truncated = false; window.__pasteAnswer = null;`);
  ok(run(`scriptScenes('## 씬 1\\n### #1-1\\n#### 장면\\n가\\n### #1-2\\n#### 장면\\n나', true)[0].cuts.length`) === 1, '끊긴 답의 마지막(덜 쓴) 컷은 뺌');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join(' | '));
  await wait(60); w.close();
}, 400);
