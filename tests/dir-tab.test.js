// 목차 나무 접기(부·화 ▸/▾, ←→, 기억) + [연출 설정] 탭: 대본 없는 화를 누르면 열림, 대충의 줄거리(맨 위), 연출 장치·끝 훅·흐름·컷 수,
// Claude 제안 [적용], 이 화 대본 만들기 → 콘티 표, 마스터의 '- 연출:' 한 줄
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const NDC = n => ['---', 'format: ndc', 'version: 0.3', 'title: 나도', `episode: ${n}`, '---', '', '## 씬 1', '', '### #1-1', '#### 장면', `${n}화 장면`, '', '## 씬 2', '', '### #2-1', '#### 장면', '둘째 씬'].join('\n');
const MASTER = ['---', 'format: ndc-master', 'version: 0.3', 'title: 나도', 'lang: ko', '---', '', '## 1부 · 시작', '',
  '### 1화 · 아침', '- 요약: 일어난다', '', '### 2화 · 옥상', '- 요약: 누가 떨어진다', '- 끝 훅: 범인은 친구', '', '### 3화', '', '## 2부 · 끝', '', '### 4화 · 밤', '- 요약: 잔다', ''].join('\n');
function memDir(name, files) {
  const fileH = n => ({ kind: 'file', name: n, getFile: async () => new File([files[n]], n), createWritable: async () => { let buf = ''; return { write: async d => { buf += typeof d === 'string' ? d : await d.text(); }, close: async () => { files[n] = buf; } }; } });
  return {
    kind: 'directory', name, files,
    async *entries() { for (const n of Object.keys(files)) yield [n, fileH(n)]; },
    getFileHandle: async (n, o) => { if (!(n in files)) { if (o?.create) files[n] = ''; else throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); } return fileH(n); },
    getDirectoryHandle: async () => { throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); },
    removeEntry: async n => { delete files[n]; },
  };
}
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.showDirectoryPicker = async () => w.__d; w.File = File; w.Blob = Blob; } });
  const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  const key = (target, k) => target.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true }));
  await wait(200);
  w.__autoAsk = true;
  const files = { '_마스터.ndc': MASTER, '나도_1화.ndc': NDC(1) };
  w.__d = memDir('나도', files);
  await run(`openDirHandle(__d, '나도_1화.ndc')`); await wait();
  run(`setPane('rail', true)`);
  // 1. 목차 나무: 부·화 접기
  const parts = $$('#rail-list .tr-part');
  ok(parts.length === 2 && parts[0].textContent.startsWith('▾') && parts.every(p => p.getAttribute('aria-expanded') === 'true' && p.dataset.tip), '부 줄에 ▾ (펼침), 말풍선');
  const cur = $('#rail-list .tr-ep.cur');
  ok(cur.textContent.startsWith('▾') && $$('#rail-list .tr-scene').length === 2, '지금 화 줄에도 ▾, 씬 2개가 보임');
  ok($$('#rail-list .tw.fold').length === 5 && $$('#rail-list .tw.fold').every(x => x.dataset.tip?.startsWith('접기 (←)\n')) && /\.tree \.tw\.fold\{[^}]*width:28px;height:28px;[^}]*font-size:18px/.test(html) && /pointer:coarse\)\{\.tree \.tw\.fold\{width:44px;height:44px/.test(html), '접기 화살표: 부·화·씬 같은 크기(18px, 누르는 곳 28px·터치 44px), 말풍선');
  cur.querySelector('.tw').click(); await wait();
  ok($$('#rail-list .tr-scene').length === 0 && $('#rail-list .tr-ep.cur').getAttribute('aria-expanded') === 'false' && run('prefs.treeEp') === true, '화 ▾ 누르면 씬 전체 접기 (기억)');
  key($('#rail-list .tr-ep.cur'), 'ArrowRight'); await wait();
  ok($$('#rail-list .tr-scene').length === 2 && w.document.activeElement === $('#rail-list .tr-ep.cur'), '→ 로 펼치기 (포커스 그대로)');
  key($$('#rail-list .tr-scene')[0], 'ArrowLeft'); await wait();
  ok($$('#rail-list .tr-cut').length === 1, '씬도 ← 로 접기');
  $$('#rail-list .tr-part')[1].click(); await wait();
  ok(!$$('#rail-list .tr-epi').some(b => b.textContent.includes('4화')) && JSON.stringify(run('prefs.treeParts')) === JSON.stringify(['2부 · 끝']), '부 ▾ 누르면 그 부의 화를 접음 (기억)');
  key($$('#rail-list .tr-part')[1], 'ArrowRight'); await wait();
  ok($$('#rail-list .tr-epi').some(b => b.textContent.includes('4화')), '부도 → 로 펼치기');
  // 2. 탭 순서·단축키
  ok($$('.tabs [role=tab]:not([hidden])').map(b => b.dataset.tab).join() === 'syn,chars,outline,dir,text,board,veditor' && $('#tab-conti').hidden && $('#tab-dir').textContent === '작품 연출' && $('#tab-dir').dataset.tip.startsWith('작품 연출 (Alt+4)\n'), '[+ 웹툰·소설·영상] 다음에 시놉시스 → 캐릭터 시트 → 작품 연출 탭, 그림판·영상 편집은 오른쪽 끝 (콘티 표 탭은 판 탭이 대신, Alt+4, 말풍선)');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: '4', altKey: true, bubbles: true }));
  ok(!$('#pane-dir').hidden && $('#tab-dir').classList.contains('on') && $('#dir-body select').value === '1', 'Alt+4 → 연출 설정 (지금 화)');
  // 3. 대본 없는 화를 누르면 연출 설정 탭이 그 화로
  run(`showTab('conti')`);
  $$('#rail-list .tr-epi').find(b => b.textContent.includes('2화')).click(); await wait();
  ok(!$('#pane-dir').hidden && !$('#syn-dlg').open && $('#dir-body select').value === '2', '대본 없는 2화를 누르면 시놉시스가 아니라 [연출 설정] 탭이 2화로');
  ok($('#dir-body .dir-work h2').textContent === '작품 연출' && $$('#dir-body .dir-work-tbl tbody tr').length >= 2 && $('#dir-body .dir-work-tbl tr.on') && $$('#dir-body .dir-work textarea').length === 2, '맨 위에 작품 전체 연출 (분위기·연출 방향 + 모든 화 한눈에, 지금 화 표시)');
  const secs = $$('#dir-body .dir-sec:not(.dir-work)');
  ok(secs[0].querySelector('h3').textContent === '대충의 줄거리' && $('#dir-plot').value === '' && $('#dir-plot').placeholder === '(요약) 누가 떨어진다' && secs[0].querySelector('input').value === '옥상', '맨 위에 대충의 줄거리 (비어 있으면 요약을 흐리게)'); ok(!$('#dir-body').textContent.includes('null'), '빈 칸이 "null"로 보이지 않음');
  ok($$('#dir-body button, #dir-body select, #dir-body input, #dir-body textarea').every(x => x.dataset.tip || x.closest('[data-tip]')), '연출 설정의 모든 버튼·칸 말풍선');
  // 줄거리(여러 줄) → 마스터 '- 줄거리:' (요약과 따로)
  const plot = $('#dir-plot'); plot.value = '친구가 옥상에서 떨어진 결과부터 보여 준다\n누가 밀었는지 쫓는다'; plot.dispatchEvent(new w.Event('input'));
  ok(run('outlineText').includes('- 줄거리:\n  친구가 옥상에서 떨어진 결과부터 보여 준다\n  누가 밀었는지 쫓는다') && run('outlineText').includes('- 요약: 누가 떨어진다') && run('dirty'), "줄거리는 마스터 '- 줄거리:'(여러 줄, 두 칸 들여 씀), 요약은 그대로");
  // 연출 장치·컷 수·연출 메모 → 규격 칸
  $$('#dir-body .chips button').find(b => b.textContent === '호기심').click(); await wait();
  const memo = $('#dir-memo'); memo.value = '옥상 → 병원 → 교실'; memo.dispatchEvent(new w.Event('input'));
  const cuts = $('#dir-body input[type=number]'); cuts.value = '40'; cuts.dispatchEvent(new w.Event('input'));
  const ot = run('outlineText');
  ok(ot.includes('- 연출: 호기심') && ot.includes('- 컷 수: 40') && ot.includes('- 연출 메모:\n  옥상 → 병원 → 교실') && $$('#dir-body .chips button.on').some(b => b.textContent === '호기심'), "마스터 규격: '- 연출: 호기심' · '- 컷 수: 40' · '- 연출 메모:'(두 칸 들여 씀)");
  const back = run('rawEp(2)');
  ok(back.devices.join() === '호기심' && back.cuts === 40 && back.memo === '옥상 → 병원 → 교실' && !(back.extra || []).length, 'NadoMaster.parse 로 다시 읽음 (extra 임시 처리 없음)');
  // 훅 방식 버튼 (끝 훅 내용과 따로)
  $$('#dir-body .chips button').find(b => b.textContent === '위기 직전에 끊기').click(); await wait();
  ok(run('outlineText').includes('- 훅 방식: 위기 직전에 끊기') && run('outlineText').includes('- 끝 훅: 범인은 친구'), "훅 방식 버튼 → '- 훅 방식:' (끝 훅 내용은 그대로)");
  // 4. Claude 제안 → [적용]
  run(`sampleFn = async input => { window.__lastAsk = input; return { text: '줄거리:\\n  결과를 먼저 보여 준다\\n  이유를 쫓는다\\n장치: 호기심, 놀람·반전\\n컷: 36\\n설명: 결과 먼저가 호기심을 키워요' }; }`);
  $('#dir-ask').value = '2화는 결과를 먼저 보여 주고 싶어';
  $$('#dir-body button').find(b => b.textContent.includes('제안 받기')).click(); await wait(100);
  ok(w.__lastAsk.includes('## 작가의 말\n2화는 결과를 먼저 보여 주고 싶어') && w.__lastAsk.includes('2화') && w.__lastAsk.includes('- 연출 장치: 호기심') && $('#aip-body .dir-prop').textContent.includes('이유를 쫓는다') && !!$('#dir-body .aip-ptr') && !$('#aip-body').hidden, 'Claude 제안: 이 화와 앞뒤·지금 설정·작가 말만 보내고 제안을 보여 줌');
  $$('#aip-body .dir-prop button').find(b => b.textContent === '적용').click(); await wait();
  const ot2 = run('outlineText');
  ok(ot2.includes('- 줄거리:\n  결과를 먼저 보여 준다\n  이유를 쫓는다') && ot2.includes('- 연출: 호기심, 놀람·반전') && ot2.includes('- 컷 수: 36') && ot2.includes('- 연출 메모:\n  옥상 → 병원 → 교실'), '[적용] → 줄거리·장치·컷 수에 반영 (메모는 그대로)');
  // 5. 이 화 대본 만들기 → 콘티 표
  run(`sampleFn = async input => { window.__script = input; return { text: ${JSON.stringify(NDC(2).replace('2화 장면', '친구가 떨어져 있다'))} }; }`);
  $$('#dir-body button').find(b => b.textContent === 'AI 이 화 대본 만들기').click(); await wait(150);
  ok(w.__script.includes('"나도" 2화') && w.__script.includes('약 36개') && w.__script.includes('주 장치 호기심') && w.__script.includes('이유를 쫓는다') && w.__script.includes('옥상 → 병원 → 교실'), '대본 요청(episodePrompt): 2화·컷 36·고른 장치·줄거리·연출 메모');
  ok(!$('#pane-conti').hidden && run('doc.episode') === '2' && run('doc.scenes[0].cuts[0].scene') === '친구가 떨어져 있다' && run('fileName') === '', '만든 대본을 콘티 표로 (저장하면 새 화 파일)');
  // 대본이 있는 화: [콘티 표로 열기]
  run(`openDirTab(1)`);
  ok($$('#dir-body button').some(b => b.textContent === '콘티 표로 열기'), '대본이 있는 화는 [콘티 표로 열기]');
  // 5-2. 태블릿에서 짚은 것: 파일 고르기 창 첫 포커스는 제목, 줄거리 칸 글꼴 꼴이 올바름, 터치면 목차 최소 260px
  run(`window.__pick = choose(['가.ndc', '나.ndc'])`);
  ok($('#picker').open && w.document.activeElement === $('#picker-h'), '파일 고르기 창: 첫 포커스는 제목 (닫기 말풍선이 첫 파일을 가리지 않음)');
  $('#picker-cancel').click();
  const css = [...w.document.querySelectorAll('style')].map(x => x.textContent).join('');
  ok(!/font:\d+px\/[\d.]+ inherit/.test(css), "잘못된 'font:14px/1.6 inherit' 꼴이 없음 (줄거리 안내 글 글자 사이가 벌어지던 것)");
  run('window.__nd = window.nadoDesktop; window.nadoDesktop = { ...(window.nadoDesktop || {}), tablet: true }'); run("setW('l', 100)");
  ok(w.document.documentElement.style.getPropertyValue('--w-rail') === '260px', '터치 화면: 목차 폭을 끌어도 260px 아래로 안 줄어듦');
  run("setW('r', 100)"); ok(w.document.documentElement.style.getPropertyValue('--w-prev') === '300px', '터치 화면: 오른쪽 창도 300px 아래로 안 줄어듦 (아이콘 탭 4개가 잘리지 않게)');
  run('window.nadoDesktop = window.__nd');
  // 6. 영어
  run(`prefs.lang = 'en'; applyStatic(); renderDir(); editMasterEp(2, x => { x.devices = deviceNames(['curiosity']); })`);
  ok($('#tab-dir').textContent === 'Work directing' && run('outlineText').includes('- Directing: Curiosity') && run(`parseDirProp('Plot:\\n  a\\nDevices: Curiosity\\nCuts: 12')`).devices.join() === 'curiosity', '영어판 (마스터 칸도 영어, 영어 제안도 읽음)');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
