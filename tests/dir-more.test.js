// 연출 설정 더하기: 빈 화 줄거리 채우기(한 화·모두) · 고친 내용을 뒤 화에 반영(제안 → 고른 것만) · Claude 없이 대본 틀 · 답 붙여 넣기 창
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const NDC = n => ['---', 'format: ndc', 'version: 0.3', 'title: 나도', `episode: ${n}`, '---', '', '## 씬 1', '', '### #1-1', '#### 장면', `${n}화 장면`].join('\n');
// 예전 작품: 화마다 요약만 있고 줄거리는 없음 (1화만 줄거리)
const MASTER = ['---', 'format: ndc-master', 'version: 0.3', 'title: 나도', 'lang: ko', '---', '', '## 1부 · 시작', '',
  '### 1화 · 아침', '- 요약: 일어난다', '- 줄거리:', '  민수가 늦잠을 잔다', '  지각한다', '', '### 2화 · 옥상', '- 요약: 누가 떨어진다', '- 끝 훅: 범인은 친구', '', '### 3화 · 병원', '- 요약: 깨어난다', '', '### 4화 · 밤', '- 요약: 잔다', ''].join('\n');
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
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.File = File; w.Blob = Blob; } });
  const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(200);
  w.__autoAsk = true;
  const files = { '_마스터.ndc': MASTER, '나도_1화.ndc': NDC(1) };
  w.__d = memDir('나도', files);
  await run(`openDirHandle(__d, '나도_1화.ndc')`); await wait();
  run(`setting.synopsis = '평범한 고등학생 민수가 친구의 추락 사건을 쫓는다'; setting.characters = [{ ...newChar('민수'), look: '검은 머리', voice: '짧게 말함' }]`);
  const B = txt => $$('#dir-body button').find(b => b.textContent.includes(txt));

  // 1. 줄거리 빈 화: 버튼과 말풍선
  run('openDirTab(2)'); await wait();
  ok(B('이 화 줄거리 채우기') && B('빈 화 줄거리 모두 채우기 (3화)') && B('고친 내용을 뒤 화에 반영') && B('대본 틀 만들기'), '연출 설정 안에 [이 화 줄거리 채우기]·[빈 화 줄거리 모두 채우기 (3화)]·[뒤 화에 반영]·[대본 틀 만들기]');
  ok($$('#dir-body button, #dir-body input, #dir-body textarea, #dir-body select').every(x => x.dataset.tip || x.closest('[data-tip]')), '새 버튼도 모두 말풍선');

  // 2. 빈 화 모두 채우기: 시놉시스·캐릭터·목차를 보내고, 제안을 보여 준 뒤 고른 것만 적용
  run(`sampleFn = async input => { window.__fill = input; return { text: '## 2\\n  친구가 옥상에서 떨어진다\\n  민수가 목격한다\\n\\n## 3 · 병원\\n  민수가 병원에서 깨어난다\\n\\n## 4\\n  밤에 혼자 생각한다' }; }`);
  B('빈 화 줄거리 모두 채우기').click(); await wait(120);
  ok(w.__fill.includes('## 시놉시스\n평범한 고등학생') && w.__fill.includes('- 민수: 검은 머리 / 짧게 말함') && w.__fill.includes('## 채울 화: 2, 3, 4') && w.__fill.includes('줄거리: 민수가 늦잠을 잔다; 지각한다'), '요청: 시놉시스·캐릭터 한 줄·목차(있는 줄거리는 한 줄로)·채울 화');
  const rows = $$('#dir-body .dir-batch-row');
  ok(rows.length === 3 && $('#dir-body .dir-batch').textContent.includes('민수가 병원에서 깨어난다') && !run('outlineText').includes('친구가 옥상에서'), '제안 3화를 보여 주고, 아직 바꾸지 않음');
  rows[2].querySelector('input').click();
  $$('#dir-body button').find(b => b.textContent === '고른 것 적용').click(); await wait();
  const ot = run('outlineText');
  ok(ot.includes('- 줄거리:\n  친구가 옥상에서 떨어진다\n  민수가 목격한다') && ot.includes('  민수가 병원에서 깨어난다') && !ot.includes('밤에 혼자') && !$('#dir-body .dir-batch') && run('dirty'), '[고른 것 적용]: 체크한 2·3화만 마스터 줄거리에 (4화는 그대로)');

  // 3. 이 화 줄거리 채우기 (4화) — 10화씩 나눔도 확인
  run('openDirTab(4)'); await wait();
  run(`sampleFn = async input => { window.__one = input; return { text: '4화\\n  밤에 범인을 떠올린다' }; }`);
  B('이 화 줄거리 채우기').click(); await wait(120);
  ok(w.__one.includes('## 채울 화: 4') && $('#dir-body .dir-batch-row') && $('#dir-body .dir-batch').textContent.includes('밤에 범인을 떠올린다'), '이 화 줄거리 채우기: 4화만 묻고 제안');
  $$('#dir-body button').find(b => b.textContent === '버리기' || b.textContent === '그만두기' || b.dataset.tip?.startsWith(run(`t('tip.dirDrop')`).split('\n')[0])).click(); await wait();
  ok(!$('#dir-body .dir-batch') && !run('outlineText').includes('범인을 떠올린다'), '[버리기]: 아무것도 안 바뀜');
  run(`window.__calls = 0; sampleFn = async input => { window.__calls++; return { text: '(채울 것 없음)' }; }`); // 빈 답은 이제 실패로 멈춤 (12-04)
  const ordersBig = Array.from({ length: 23 }, (_, i) => i + 1);
  await run(`dirFillPlots(${JSON.stringify(ordersBig)}, el('button'), el('div'))`); await wait();
  ok(run('window.__calls') === 3, '많은 화는 10화씩 나눠 물음 (23화 → 3번)');
  if ($('#prob-dlg').open) $('#prob-close').click();

  // 4. 고친 내용을 뒤 화에 반영: 고친 화 + 뒤 화 줄거리를 보내고, 바뀌는 것(지운 줄 → 새 줄)을 보여 줌
  run('openDirTab(2)'); await wait();
  run(`sampleFn = async input => { window.__ref = input; return { text: '## 3\\n  민수가 병원에서 친구 소식을 듣는다\\n이유: 2화에서 친구가 떨어졌으니\\n## 1\\n  (앞 화는 무시)' }; }`);
  B('고친 내용을 뒤 화에 반영').click(); await wait(120);
  ok(w.__ref.includes('## 고친 화\n2화 · 옥상') && w.__ref.includes('  친구가 옥상에서 떨어진다') && w.__ref.includes('## 뒤 화들\n### 3 · 병원') && !w.__ref.includes('### 1 '), '반영 요청: 고친 화 전체 + 뒤 화만 (앞 화는 안 보냄)');
  const box = $('#dir-body .dir-batch');
  ok(box && $$('#dir-body .dir-batch-row').length === 1 && box.querySelector('.old').textContent.includes('민수가 병원에서 깨어난다') && box.querySelector('.new').textContent.includes('친구 소식을 듣는다') && box.textContent.includes('2화에서 친구가 떨어졌으니'), '바뀌는 것 보여 주기: 원래 줄(지운 줄) → 새 줄 + 이유, 앞 화 답은 버림');
  $$('#dir-body button').find(b => b.textContent === '고른 것 적용').click(); await wait();
  ok(run('outlineText').includes('  민수가 병원에서 친구 소식을 듣는다') && !run('outlineText').includes('민수가 병원에서 깨어난다'), '확인하면 3화 줄거리가 바뀜');
  run(`sampleFn = async () => ({ text: '없음' })`); B('고친 내용을 뒤 화에 반영').click(); await wait(80);
  ok(!$('#dir-body .dir-batch') && !$('#prob-dlg').open, "고칠 화가 없으면 '없음' → 조용히 알림");

  // 5. Claude 없이 대본 틀: 줄거리 한 줄 = 씬, 컷 수 나눔, 첫 컷 = 연출 메모, 마지막 컷 = 끝 훅
  run(`sampleFn = null; editMasterEp(2, x => { x.cuts = 7; x.memo = '옥상 → 계단'; x.hookStyle = '위기 직전에 끊기'; })`);
  run('openDirTab(2)'); await wait();
  B('대본 틀 만들기').click(); await wait(80);
  const d = run('doc');
  ok(!$('#pane-conti').hidden && d.episode === '2' && d.scenes.length === 2 && d.scenes[0].heading === '친구가 옥상에서 떨어진다' && d.scenes[0].cuts.length + d.scenes[1].cuts.length === 7 && d.scenes[0].cuts.length === 4, '대본 틀: 줄거리 2줄 → 씬 2개, 컷 7개(4+3), 콘티 표로');
  ok(d.scenes[0].cuts[0].intent.includes('옥상 → 계단') && d.scenes[1].cuts[2].intent.includes('범인은 친구') && d.scenes[1].cuts[2].intent.includes('위기 직전에 끊기') && run('fileName') === '', '첫 컷 연출 의도 = 연출 메모, 마지막 컷 = 끝 훅 (저장하면 새 화 파일)');

  // 6. Claude 연결이 없으면 요청 글 복사 + 답 붙여 넣기 창
  run('dirty = false; openDirTab(4)'); await wait();
  run(`window.__pasteAnswer = '## 4\\n  붙여 넣은 줄거리'`);
  B('이 화 줄거리 채우기').click(); await wait(80);
  ok($('#dir-body .dir-batch')?.textContent.includes('붙여 넣은 줄거리'), 'Claude 없음: 붙여 넣은 답으로 같은 제안 화면');
  run('delete window.__pasteAnswer; dirBatch = null; renderDir()');
  // 복사가 되는 컴퓨터 (복사가 안 되면 2026-12-05부터 가운데 창으로 알림 → fail-box.test.js)
  Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: async () => { } } });
  const p = run(`claudeOrPaste('요청 글')`); await wait();
  ok($('#paste-dlg').open && w.document.activeElement === $('#paste-h') && $('#paste-ta') && $('#paste-copy').dataset.tip, '붙여 넣기 창: 제목에 포커스, 다시 복사·답 칸 (말풍선)');
  $('#paste-ta').value = 'Claude 답'; $('#paste-ok').click();
  ok(await p === 'Claude 답' && !$('#paste-dlg').open, '[답 적용] → 붙여 넣은 답을 돌려줌');
  const p2 = run(`claudeOrPaste('요청 글')`); await wait(); $('#paste-no').click();
  ok(await p2 === null, '[취소] → 아무것도 안 함');

  ok(html.includes('@media (pointer:coarse){#pane-dir button,#paste-dlg button{min-height:44px') && html.includes('.dir-batch-row input{width:24px;height:24px'), '터치 화면: 작은 버튼 높이 44px, 체크칸 24px');
  // 7. 번역 짝
  const keys = /^(btn\.dir(FillOne|FillAll|Reflect|Skel|ApplyPicked)|tip\.dir(FillOne|FillAll|Reflect|Skel|ApplyPicked)|dir\.(fill|reflect|batch|skel)|tip\.dir\.batchPick|paste\.|btn\.paste|tip\.paste)/;
  const ko = Object.keys(run('I18N.ko')).filter(k => keys.test(k)), en = Object.keys(run('I18N.en')).filter(k => keys.test(k));
  ok(ko.length >= 25 && ko.join() === en.join(), `번역 짝 (ko ${ko.length} / en ${en.length})`);
  run(`prefs.lang = 'en'; applyStatic(); openDirTab(3)`); await wait();
  ok(B('Make a script frame') && $('#paste-h').textContent === 'Ask Claude yourself', '영어판');
  setTimeout(() => process.exit(), 50);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
