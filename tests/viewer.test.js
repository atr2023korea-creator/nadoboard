// 나도 웹툰 뷰어 (viewer.html): 작품 폴더 열기, 화 고르기, 컷 그림 고르기(채택 → 콘티 → 빈 칸), 대사 말풍선, 말풍선·번역 짝
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'viewer.html'), 'utf8');
const SAMPLE = path.join(ROOT, 'samples', '나도웹툰');
const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window;
let blobN = 0;
w.URL.createObjectURL = () => 'blob:x' + blobN++;
w.URL.revokeObjectURL = () => {};
w.scrollTo = () => {};
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.addEventListener('error', e => errors.push(e.message));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const $ = s => w.document.querySelector(s);
const $$ = s => [...w.document.querySelectorAll(s)];
const run = s => w.eval(s);

// 작품 폴더를 경로 → Blob 묶음으로 (폴더 고르기와 같은 모양)
function folderMap(dir, extra = {}) {
  const map = new w.Map();
  const walk = (d, pre) => {
    for (const n of fs.readdirSync(d)) {
      const p = path.join(d, n), rel = pre + n;
      if (fs.statSync(p).isDirectory()) walk(p, rel + '/');
      else map.set(rel, new w.Blob([fs.readFileSync(p)]));
    }
  };
  walk(dir, '');
  for (const [k, v] of Object.entries(extra)) map.set(k, new w.Blob([v]));
  return map;
}

setTimeout(async () => {
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));
  ok(!$('#start').hidden && $('#strip').hidden, '처음에는 열기 화면');

  // 1. 철칙 1: 모든 버튼·고르기·체크 칸에 말풍선
  const ctrls = $$('button,select,input:not([type=file])');
  const noTip = ctrls.filter(e => !e.dataset.tip);
  ok(ctrls.length >= 8 && !noTip.length, `모든 버튼·메뉴에 말풍선 (${ctrls.length}개) ${noTip.map(e => e.id).join(',')}`);
  ok(!$$('[title]').length, '브라우저 기본 title 툴팁은 쓰지 않음');

  // 2. 철칙 2: 번역 짝
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length} / en ${en.length})`);
  const used = [...html.matchAll(/(?:data-i18n|data-tip-key)="([^"]+)"|\bt\('([\w.]+)'/g)].map(m => m[1] || m[2]);
  const missing = [...new Set(used)].filter(k => !k.endsWith('.') && !ko.includes(k));
  ok(!missing.length, '쓰는 문구가 모두 사전에 있음 ' + missing.join(','));

  // 3. 형식 읽기와 대사 종류
  const d = run(`parseNdc(${JSON.stringify(fs.readFileSync(path.join(SAMPLE, '나도웹툰_1화.ndc'), 'utf8').replace(/\n/g, '\r\n'))})`);
  ok(d.episode === '1' && d.scenes.length === 2 && d.scenes[0].cuts.length === 3 && d.scenes[0].heading === '원룸 · 새벽 2시', '1화: 씬 2개, 첫 씬 컷 3개, 씬 제목 (CRLF도 읽음)');
  ok(d.scenes[0].cuts[0].sketch === 'assets/1화_1-1_콘티.svg', '콘티 그림 경로');
  const pl = s => JSON.stringify(run(`parseLine(${JSON.stringify(s)})`));
  ok(pl('민수(속마음): 나도... 할 수 있을까?') === JSON.stringify({ type: 'say', who: '민수', kind: 'thought', text: '나도... 할 수 있을까?' }), '속마음 → 생각 말풍선');
  ok(JSON.parse(pl('효과음: 딸깍')).type === 'sfx' && JSON.parse(pl('나레이션: 첫 컷이었다.')).type === 'narr' && JSON.parse(pl('Narration: hi')).type === 'narr', '효과음·나레이션 (영어도)');
  ok(JSON.parse(pl('민수(외침): 야!')).kind === 'shout' && JSON.parse(pl('지은: 안녕')).kind === '', '외침, 보통 대사');
  ok(run(`cutImage({ sketch: 'a.svg', results: [{ role: '', path: 'r1.png' }, { role: '채택', path: 'r2.png' }] })`) === 'r2.png', '컷 그림: 채택한 결과가 먼저');
  ok(run(`cutImage({ sketch: 'a.svg', results: [{ role: '', path: 'r1.png' }] })`) === 'a.svg' && run(`cutImage({ sketch: '', results: [] })`) === '', '채택이 없으면 콘티, 둘 다 없으면 빈 칸');
  // 3-1. 채택도 콘티도 없고 결과만 쌓인 컷 (작품 "거북이날다"): 마지막 결과 그림. 영상은 건너뜀
  const rOnly = run(`parseNdc(${JSON.stringify("---\nformat: ndc\nversion: 0.2\ntitle: 거북이\nepisode: 1\n---\n\n## 씬 1\n\n### #1-1\n#### 장면\n골목\n#### 결과\n- ![만든 그림](assets/1화_1-1_결과_3.jpg)\n- ![만든 그림](assets/1화_1-1_결과_4.jpg)\n- 영상: ![](assets/1화_1-1_결과.mp4)\n")})`).scenes[0].cuts[0];
  ok(run(`cutImage(${JSON.stringify(rOnly)})`) === 'assets/1화_1-1_결과_4.jpg', '채택·콘티가 없으면 마지막 결과 그림 (영상 말고)');
  ok(run(`cutImage({ sketch: '', results: [{ role: '영상', path: 'v.mp4' }] })`) === 'v.mp4', '결과가 영상뿐이면 그 영상');

  // 4. 예시 작품 폴더 열기 (+ 채택 그림이 있는 3화를 시험용으로 덧붙임. samples는 바꾸지 않음)
  const ep3 = '---\nformat: ndc\nversion: 0.2\ntitle: 나도 웹툰 작가\nepisode: 3\n---\n\n## 씬 1\n\n### #1-1\n#### 콘티\n![](assets/1화_1-1_콘티.svg)\n#### 장면\n아침\n#### 결과\n- ![후보](assets/3화_후보.png)\n- 채택: ![](assets/3화_1-1_결과.png)\n';
  const map = folderMap(SAMPLE, { '나도웹툰_3화.ndc': ep3, 'assets/3화_1-1_결과.png': 'png' });
  const opened = await run('openFiles')(map);
  ok(opened && $('#start').hidden && !$('#strip').hidden, '작품 폴더를 열면 웹툰 화면');
  ok($('#w-title').textContent === '나도 웹툰 작가' && w.document.title.startsWith('나도 웹툰 작가'), '작품 제목');
  ok($$('#ep-sel option').map(o => o.textContent.split(' · ')[0]).join(',') === '1화,2화,3화' && !$('#ep-sel').hidden, '화 고르기: 1화, 2화, 3화 (화 번호 순)');
  ok($$('#ep-sel option')[0].textContent.includes(' · ') && $('.ep-head h2').textContent !== $('#w-title').textContent, '화 고르기·화 머리에 마스터의 화 제목 (2026-12-05 점검)');

  // 5. 1화 그리기
  const cuts = $$('#strip .cut');
  ok(cuts.length === 5 && $$('#strip .scene').length === 2, '1화: 씬 2개, 컷 5개를 세로로');
  ok(!!cuts[0].querySelector('.panel img') && /^blob:/.test(cuts[0].querySelector('img').src), '#1-1: 콘티 그림 표시 (assets에서)');
  ok(cuts[1].querySelector('.panel.empty .desc')?.textContent === '모니터 화면. 빈 원고 파일.', '#1-2: 그림이 없으면 장면 글을 담은 빈 칸');
  const l1 = cuts[0].querySelector('.lines');
  ok(l1.querySelector('.say.thought .who').textContent === '민수' && l1.querySelector('.say.thought .bubble').textContent === '나도... 할 수 있을까?', '속마음 말풍선 (이름 + 대사)');
  ok(l1.querySelector('.sfx')?.textContent === '딸깍', '효과음은 다른 모양');
  ok(cuts[1].querySelector('.narr')?.textContent === '처음은 언제나 빈 칸이다.', '나레이션 상자');
  ok(!cuts[3].querySelector('.lines'), '대사 없는 컷은 말풍선 없음');
  ok($('#strip').textContent.indexOf('불 꺼진 방') === -1 && $('#strip').textContent.indexOf('외롭지만') === -1 && $('#strip').textContent.indexOf('webtoon panel') === -1, '그림이 있는 컷은 장면 글·연출 의도·프롬프트를 보이지 않음 (독자 화면)');
  ok(!w.document.body.classList.contains('show-ids'), '씬·컷 번호는 기본으로 숨김');
  const nextB = $$('#strip .ep-end button');
  ok(nextB.length === 2 && nextB.every(b => b.dataset.tip) && nextB[1].textContent.includes('다음 화'), '화 끝: 맨 위로·다음 화 (말풍선 있음)');

  // 6. 다음 화, 3화의 채택 그림
  nextB[1].click();
  ok($('#ep-sel').value === '1' && $('.ep-head .ep-no').textContent.startsWith('2화'), '다음 화 → 2화');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  ok($('.ep-head .ep-no').textContent.startsWith('3화'), '→ 키로 다음 화');
  const img3 = $('#strip .cut img');
  ok(!!img3 && run(`urls.get('assets/3화_1-1_결과.png')`) === img3.src, '3화: 콘티보다 채택한 결과 그림');
  ok($('#strip .ep-end').textContent.includes('마지막 화'), '마지막 화 안내');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  ok($('.ep-head .ep-no').textContent.startsWith('2화'), '← 키로 이전 화');

  // 7. 설정: 말풍선 끄기, 번호 보이기, 영어
  $('#b-prefs').click();
  ok($('#prefs-dlg').open, '설정 창');
  $('#p-tips').checked = false; $('#p-tips').dispatchEvent(new w.Event('change'));
  run('showTip(document.querySelector("#b-open"))');
  ok(!$('#tip').classList.contains('show'), '설정에서 말풍선을 끄면 뜨지 않음');
  $('#p-tips').checked = true; $('#p-tips').dispatchEvent(new w.Event('change'));
  run('showTip(document.querySelector("#b-open"))');
  ok($('#tip').classList.contains('show') && $('#tip b').textContent === '열기', '켜면 말풍선 (첫 줄은 이름)');
  $('#p-ids').checked = true; $('#p-ids').dispatchEvent(new w.Event('change'));
  ok(w.document.body.classList.contains('show-ids'), '씬·컷 번호 보이기');
  $('#p-lang').value = 'en'; $('#p-lang').dispatchEvent(new w.Event('change'));
  ok($('#b-open').textContent === 'Open' && $('.ep-head .ep-no').textContent.startsWith('Ep. 2') && $('#b-open').dataset.tip.startsWith('Open\n'), '영어로 바꾸면 버튼·말풍선·화 이름이 영어');
  ok(JSON.parse(w.localStorage.getItem('nadoviewer-prefs')).lang === 'en', '설정은 이 브라우저에 저장');
  $('#p-lang').value = 'ko'; $('#p-lang').dispatchEvent(new w.Event('change'));

  // 8. 간단 편집: 대사 고치기 (고친 칸만 바뀌고 나머지 글은 그대로)
  run('showEp(0)');
  ok(!$('#b-edit').hidden && $('#b-save').hidden, '작품을 열면 [편집] 버튼, 고친 게 없으면 [저장]은 숨김');
  $('#b-edit').click();
  ok(w.document.body.classList.contains('editing') && $('#b-edit').getAttribute('aria-pressed') === 'true', '[편집]을 누르면 편집 모드');
  const tools = $$('#strip .cut-tools button');
  ok(tools.length >= 5 && tools.every(b => b.dataset.tip), '컷마다 [대사 고치기] (말풍선 있음)');
  const ep1 = () => run('work.eps[0]');
  const before = ep1().text;
  [...$$('#strip .cut')[1].querySelectorAll('.cut-tools button')].find(b => b.textContent === '대사 고치기').click();
  ok($('#edit-dlg').open && $('#edit-ta').value === '나레이션: 처음은 언제나 빈 칸이다.' && $('#edit-h').textContent.includes('1-2'), '대사 고치기 창: 지금 대사가 들어 있음');
  $('#edit-ta').value = '나레이션: 처음은 언제나 하얀 칸이다.\n# 제목처럼 보이는 줄';
  $('#edit-ok').click();
  const after = ep1().text;
  ok(!$('#edit-dlg').open && $$('#strip .cut')[1].querySelector('.narr').textContent === '처음은 언제나 하얀 칸이다.', '고치면 화면에 바로 보임');
  ok(after.includes('#### 대사\n나레이션: 처음은 언제나 하얀 칸이다.\n\\# 제목처럼 보이는 줄\n\n### #1-3'), '파일에는 대사 칸만 바뀜 (# 줄은 \\로 보호)');
  ok(after.replace(/#### 대사\n나레이션[^\n]*\n\\#[^\n]*\n/, '') === before.replace(/#### 대사\n나레이션: 처음은 언제나 빈 칸이다.\n/, ''), '다른 줄은 한 글자도 안 바뀜');
  ok(!$('#b-save').hidden && ep1().dirty, '고치면 [저장]이 나타남');
  // 대사 없던 컷(#2-1)에 넣기: 칸 순서대로 연출 의도 뒤
  run(`setDialogue(work.eps[0], 1, 0, '민수: 음냐...')`);
  ok(ep1().text.includes('### #2-1\n#### 장면\n창밖이 밝다. 책상에 엎드려 잠든 민수.\n#### 연출 의도\n따뜻한 마무리\n#### 대사\n민수: 음냐...\n\n### #2-2'), '대사 칸이 없던 컷: 칸 순서에 맞는 자리에 새로 넣음');
  // #1-1은 대사 뒤에 레퍼런스·프롬프트가 있음: 대사를 다 지우면 칸째 없어지고 나머지는 그대로
  run(`setDialogue(work.eps[0], 0, 0, '')`);
  const t11 = ep1().text;
  ok(!/#### 대사\n민수\(속마음\)/.test(t11) && t11.includes('차가운 방 + 따뜻한 모니터 빛\n#### 레퍼런스\n- 분위기:') && t11.includes('#### 프롬프트\nwebtoon panel'), '대사를 다 지우면 칸째 지우고 레퍼런스·프롬프트는 그대로');
  ok(!$$('#strip .cut')[0].querySelector('.lines'), '화면에서도 말풍선이 사라짐');

  // 9. 그림 고르기 (3화: 콘티 + 결과 2개)
  run('showEp(2)');
  const pickB = $$('#strip .cut .cut-tools button').find(b => b.textContent.startsWith('그림 고르기'));
  ok(pickB && pickB.textContent === '그림 고르기 (3)' && !!pickB.dataset.tip, '그림 후보가 여럿이면 [그림 고르기 (3)]');
  pickB.click();
  const cands = $$('#pick-list .cand');
  ok($('#pick-dlg').open && cands.length === 3 && cands[2].classList.contains('on') && cands.every(b => b.dataset.tip), '후보 3개 (콘티, 결과 1, 결과 2), 지금 그림 표시, 말풍선');
  cands[1].click();
  const ep3t = run('work.eps[2].text');
  ok(ep3t.includes('- 채택: ![후보](assets/3화_후보.png)\n- ![](assets/3화_1-1_결과.png)'), '결과 1을 고르면 그 줄에 "채택:", 다른 줄의 채택은 뗌');
  ok(!!$('#strip .cut .panel.empty') && !$('#strip .cut img'), '화면 그림이 바뀜 (결과 1 그림 파일은 폴더에 없어 빈 칸)');
  run(`adoptImage(work.eps[2], 0, 0, null)`);
  ok(!/채택/.test(run('work.eps[2].text')) && run(`cutImage(work.eps[2].doc.scenes[0].cuts[0])`) === 'assets/1화_1-1_콘티.svg', '콘티를 고르면 채택을 모두 떼고 콘티를 보여 줌');

  // 10. 저장: 폴더 없이 열었으면 고친 .ndc 내려받기 (줄바꿈 방식 유지)
  const saved = [];
  run('downloadFile = (n, t) => window.__saved.push([n, t])'); w.__saved = saved;
  run(`loadZipLib = async () => class { file(n, t) { window.__saved.push([n, t]); } async generateAsync() { return new Blob(['z']); } }`);
  await run('saveAll()');
  ok(saved.map(s => s[0]).join(',') === '나도웹툰_1화.ndc,나도웹툰_3화.ndc,나도 웹툰 작가.zip' && saved[0][1] === ep1().text, '고친 화만 내려받기 (여러 화는 zip 하나로 묶어서, 브라우저가 두 번째 내려받기를 막지 않게)');
  ok($('#b-save').hidden && !ep1().dirty && $('#toast').textContent.includes('내려받았어요'), '저장하면 [저장] 숨김, 안내');
  // 폴더로 열었을 때: 그 자리에 저장 + .nado-backup/에 이전 내용
  const disk = {};
  const mkDir = pre => ({
    async getDirectoryHandle(n) { return mkDir(pre + n + '/'); },
    async getFileHandle(n) { return { async createWritable() { let buf = ''; return { async write(x) { buf += x; }, async close() { disk[pre + n] = buf; } }; } }; },
  });
  w.__dir = mkDir('');
  run(`work.dir = window.__dir; work.eps[1].crlf = true; setDialogue(work.eps[1], 0, 0, '민수: 저장 시험')`);
  await run('saveAll()');
  const bk = Object.keys(disk).find(k => k.startsWith('.nado-backup/'));
  ok(disk['나도웹툰_2화.ndc']?.includes('민수: 저장 시험\r\n') && bk && bk.endsWith('_나도웹툰_2화.ndc') && !disk[bk].includes('저장 시험'), '폴더에 바로 저장, 이전 내용은 .nado-backup/에 (CRLF 파일은 CRLF로)');
  // 10-1. 장면 글 고치기, 컷 순서 바꾸기 (예시 작품을 다시 열어서)
  await run('openFiles')(folderMap(SAMPLE));
  const e1 = () => run('work.eps[0]');
  const sceneB = [...$$('#strip .cut')[1].querySelectorAll('.cut-tools button')].find(b => b.textContent === '장면 글 고치기');
  ok(sceneB.textContent === '장면 글 고치기' && !!sceneB.dataset.tip, '[장면 글 고치기] 버튼 (말풍선 있음)');
  sceneB.click();
  ok($('#edit-dlg').open && $('#edit-h').textContent === '#1-2 장면 글 고치기' && $('#edit-ta').value === '모니터 화면. 빈 원고 파일.' && $('#edit-ta').dataset.tip.startsWith('장면\n'), '장면 글 고치기 창: 지금 장면 글, 장면용 말풍선');
  $('#edit-ta').value = '모니터. 커서만 깜빡인다.'; $('#edit-ok').click();
  ok(e1().text.includes('### #1-2\n#### 장면\n모니터. 커서만 깜빡인다.\n#### 연출 의도\n막막함') && $$('#strip .cut')[1].querySelector('.desc').textContent === '모니터. 커서만 깜빡인다.', '장면 칸만 바뀌고 빈 칸 글도 바뀜');
  const mv = i => [...$$('#strip .cut')[i].querySelectorAll('.cut-tools .mv')];
  ok(mv(0)[0].disabled && !mv(0)[1].disabled && mv(4)[1].disabled && mv(0).every(b => b.dataset.tip), '맨 앞 컷은 ↑, 맨 끝 컷은 ↓ 못 누름 (말풍선 있음)');
  mv(1)[0].click();
  const tm = e1().text;
  ok(/## 씬 1 · 원룸 · 새벽 2시\n\n### #1-1\n#### 장면\n모니터\. 커서만[\s\S]*?\n\n### #1-2\n#### 콘티\n!\[\]\(assets\/1화_1-1_콘티\.svg\)/.test(tm), '↑: #1-2가 #1-1 자리로, 번호 다시 매김, 빈 줄 그대로');
  ok($$('#strip .cut')[0].querySelector('.desc')?.textContent === '모니터. 커서만 깜빡인다.' && !!$$('#strip .cut')[1].querySelector('img'), '화면 순서도 바뀜');
  const beforeDown = e1().text;
  mv(2)[1].click();
  const td = e1().text;
  ok(td.includes('연출 의도\n외롭지만 포기하지 않는 느낌.') && /\n\n## 씬 2 · 원룸 · 다음 날 아침\n\n### #2-1\n#### 장면\n민수가 펜 태블릿을 잡는다\. 손 클로즈업\.[\s\S]*?\n\n### #2-2\n#### 장면\n창밖이 밝다[\s\S]*?\n\n### #2-3\n#### 장면\n모니터에 완성된 첫 컷/.test(td), '↓: 씬의 마지막 컷은 다음 씬의 처음으로 (#2-1), 뒤 컷 번호 밀림');
  ok(!td.includes('### #1-3') && $$('#strip .scene')[0].querySelectorAll('.cut').length === 2 && $$('#strip .scene')[1].querySelectorAll('.cut').length === 3, '씬 1은 컷 2개, 씬 2는 컷 3개');
  run('moveCut(work.eps[0], 1, 0, -1)');
  ok(e1().text === beforeDown, '다시 ↑ 하면 파일이 한 글자도 다르지 않게 돌아옴');
  const lone = '---\nformat: ndc\n---\n\n## 씬 1\n\n### #1-1\n#### 장면\n가\n\n## 씬 2\n\n### #2-1\n#### 장면\n나\n';
  ok(!run(`canMove({ doc: parseNdc(${JSON.stringify(lone)}) }, 0, 0, 1)`), '씬에 남은 컷이 하나뿐이면 씬 밖으로 못 옮김 (빈 씬 방지)');
  // 10-2. 되돌리기·다시 하기, 컷 지우기, 연출 의도·씬 제목 고치기
  const key = (k, o = {}) => w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, ctrlKey: true, bubbles: true, ...o }));
  ok(!$('#b-undo').disabled && $('#b-redo').disabled && !!$('#b-undo').dataset.tip && !!$('#b-redo').dataset.tip, '고친 게 있으면 [되돌리기], 없으면 [다시 하기]는 못 누름 (말풍선 있음)');
  const t0 = e1().text;
  const delB = $$('#strip .cut')[0].querySelector('.cut-tools .del');
  ok(delB.textContent === '컷 지우기' && !!delB.dataset.tip && !delB.disabled, '[컷 지우기] 버튼 (말풍선 있음)');
  delB.click();
  ok(!e1().text.includes('모니터. 커서만') && e1().text.includes('## 씬 1 · 원룸 · 새벽 2시\n\n### #1-1\n#### 콘티') && $('#toast').textContent.includes('Ctrl+Z'), '컷을 지우면 뒤 컷 번호가 당겨지고, 되돌리기 안내');
  key('z');
  ok(e1().text === t0 && !$('#b-redo').disabled, 'Ctrl+Z: 지운 컷이 그대로 돌아옴');
  key('y');
  ok(!e1().text.includes('모니터. 커서만'), 'Ctrl+Y: 다시 지움');
  key('z');
  run('deleteCut(work.eps[0], 1, 1); deleteCut(work.eps[0], 1, 0)');
  const ts = e1().text;
  ok(!ts.includes('## 씬 2') && /효과음: 사각사각\n$/.test(ts) && $$('#strip .scene').length === 1, '씬의 마지막 컷을 지우면 씬째 지움 (파일 끝도 깔끔)');
  $('#b-undo').click(); $('#b-undo').click();
  ok(e1().text === t0, '[되돌리기] 두 번이면 처음 그대로');
  ok(!run(`canDelete({ doc: parseNdc('---\\nformat: ndc\\n---\\n\\n## 씬 1\\n\\n### #1-1\\n#### 장면\\n가\\n') })`), '화에 컷이 하나뿐이면 못 지움');
  const intB = [...$$('#strip .cut')[0].querySelectorAll('.cut-tools button')].find(b => b.textContent === '연출 의도 고치기');
  intB.click();
  ok($('#edit-ta').value === '막막함' && $('#edit-h').textContent === '#1-1 연출 의도 고치기', '연출 의도 고치기 창');
  $('#edit-ta').value = '막막하지만 설렘'; $('#edit-ok').click();
  ok(e1().text.includes('#### 연출 의도\n막막하지만 설렘\n#### 대사'), '연출 의도 칸만 바뀜');
  const headB = $$('#strip .scene-label .head-edit')[0];
  ok(!!headB && !!headB.dataset.tip, '편집 모드에서 씬 제목 옆에 [씬 제목 고치기] (말풍선 있음)');
  headB.click();
  ok($('#edit-ta').value === '원룸 · 새벽 2시' && $('#edit-h').textContent === '씬 1 제목 고치기', '씬 제목 고치기 창: 지금 장소·시간');
  $('#edit-ta').value = '원룸 · 새벽 3시'; $('#edit-ok').click();
  ok(e1().text.includes('\n## 씬 1 · 원룸 · 새벽 3시\n') && $$('#strip .scene-label')[0].textContent.startsWith('씬 1 · 원룸 · 새벽 3시'), '씬 제목만 바뀜');
  run(`setSceneHeading(work.eps[0], 1, '')`);
  ok(e1().text.includes('\n## 씬 2\n'), '비우면 "## 씬 N"만 남음');
  run('showEp(1)');
  ok($('#b-undo').disabled, '되돌리기는 화마다 따로');
  run('showEp(0)');

  // 10-3. 컷 크기·말풍선 자리·모양 (#### 칸)
  await run('openFiles')(folderMap(SAMPLE));
  const orig = e1().text;
  ok(run('STYLE_IDS.length') === 30 && run('STYLE_IDS.every(id => I18N.ko["st." + id] && I18N.en["st." + id] && I18N.ko["tip.st." + id] && I18N.en["tip.st." + id] && !/\\s/.test(I18N.ko["st." + id]))'), '말풍선 모양 30가지 (플래시 계열 5가지·기호 4가지 포함), 모양마다 한국어·영어 이름과 말풍선 (파일용 이름은 띄어쓰기 없음)');
  // 기호 말풍선 (나도에서 직접 그린 모양): 파일에는 한국어 이름, 읽을 때는 영어 이름도
  ok(run(`parsePanel('- 말풍선 1: 50 20 빨간기호\\n- Bubble 2: 기호폭발')`).b[1].st === 'markred' && run(`serializePanel({ b: { 1: { x: 50, y: 20, st: 'markburst' } } })`) === '- 말풍선 1: 50 20 기호폭발', '기호 말풍선: 이름으로 읽고 쓰기');
  const mk = run(`bubbleBox('?!', 'markred', null).className`), mb = run(`bubbleBox('?!', 'markburst', null).querySelector('.ol').getAttribute('d')`);
  ok(/\bmark\b/.test(mk) && /\bmred\b/.test(mk) && mb.split('L').length > 12, '기호 말풍선: 큰 기호 글자, 빨간 테두리, 뾰족한 기호폭발 몸통');
  ok(run('STYLE_IDS.every(id => !!bubbleBox("가", id, "↓"))'), '모든 모양이 그려짐');
  const c0 = $$('#strip .cut')[0];
  ok(c0.querySelector('.say.thought .bubble').classList.contains('st-cloud') && c0.querySelector('.sfx').classList.contains('st-sfx'), '기본 모양: 속마음은 구름, 효과음은 효과음 글자');
  const L = '- 크기: 80 140\\n- 여백: 120\\n- 말풍선 1: 30 20 구름 ↙\\n- 말풍선 2: 폭발\\n- Bubble 3: 10 90 burst ·';
  const lay = run(`parsePanel('${L}')`);
  ok(lay.w === 80 && lay.h === 140 && lay.gap === 120 && lay.b[1].x === 30 && lay.b[1].y === 20 && lay.b[1].st === 'cloud' && lay.b[1].tail === '↙' && lay.b[2].x === null && lay.b[2].st === 'burst' && lay.b[3].st === 'burst' && lay.b[3].tail === '·', '#### 칸 읽기 (한국어·영어 모두)');
  ok(run(`serializePanel(parsePanel('${L}'), false)`) === '- 크기: 80 140\n- 여백: 120\n- 말풍선 1: 30 20 구름 ↙\n- 말풍선 2: 폭발\n- 말풍선 3: 10 90 폭발 ·', '#### 칸 쓰기 (한국어)');
  ok(run(`serializePanel(parsePanel('${L}'), true)`).includes('- Bubble 1: 30 20 cloud ↙'), '#### 칸 쓰기 (영어)');
  c0.querySelector('.item').click();
  const stBtns = () => $$('#bub-styles .st-btn');
  ok($('#bub-dlg').open && stBtns().length === 30 && stBtns().every(b => b.dataset.tip) && $('#bub-styles .st-btn.on').dataset.st === 'cloud', '편집 모드에서 말풍선을 누르면 꾸미기 창: 모양 30가지(말풍선 있음), 지금 모양 표시');
  ok($$('#bub-tails button').length === 10 && $$('#bub-tails button').every(b => b.dataset.tip) && !!$('#bub-place').dataset.tip, '꼬리 10가지 (자동·8방향·없음)');
  $('#bub-place').click();
  ok(e1().text.includes('#### 대사\n민수(속마음): 나도... 할 수 있을까?\n효과음: 딸깍\n#### 칸\n- 말풍선 1: 25 14\n#### 레퍼런스'), '그림 위에 놓기: 대사 다음, 레퍼런스 앞에 #### 칸');
  const ov1 = $$('#strip .cut')[0].querySelector('.panel .ov .item');
  ok(ov1 && ov1.style.left === '25%' && ov1.style.top === '14%' && ov1.querySelector('.bub').dataset.tail === '↓' && ov1.querySelectorAll('.bsvg .ol').length === 4 && ov1.querySelectorAll('.bsvg .fl').length === 4 && !!ov1.querySelector('.bsvg .fl') && $('#bub-place').textContent === '그림 아래로 내리기', '그림 위에 그려지고 꼬리는 자동(↓), 구름 꼬리는 동그라미 3개, 몸통과 함께 외곽선 위에 채우기');
  stBtns().find(b => b.dataset.st === 'burst').click();
  $$('#bub-tails button').find(b => b.textContent === '↙').click();
  ok(e1().text.includes('- 말풍선 1: 25 14 폭발 ↙') && $('#bub-styles .st-btn.on').dataset.st === 'burst', '모양·꼬리 고르기');
  stBtns().find(b => b.dataset.st === 'cloud').click();
  ok(e1().text.includes('- 말풍선 1: 25 14 ↙'), '기본 모양을 고르면 모양 이름은 생략 (토큰 최소)');
  $('#bub-close').click();
  const pe = (tg, type, x, y) => tg.dispatchEvent(new w.MouseEvent(type, { clientX: x, clientY: y, bubbles: true }));
  const rect = () => ({ left: 0, top: 0, width: 400, height: 500 });
  let pn = $$('#strip .cut')[0].querySelector('.panel'); pn.getBoundingClientRect = rect;
  pe(pn.querySelector('.ov .item'), 'pointerdown', 100, 70); pe(w, 'pointermove', 200, 250); pe(w, 'pointerup', 200, 250);
  ok(e1().text.includes('- 말풍선 1: 50 50 ↙') && !$('#bub-dlg').open, '그림 위 말풍선을 끌어서 옮김 (끈 뒤에는 꾸미기 창이 안 열림)');
  await new Promise(r => setTimeout(r, 5));
  pn = $$('#strip .cut')[0].querySelector('.panel'); pn.getBoundingClientRect = rect;
  const th1 = pn.querySelector('.th[data-n="1"]');
  ok(!!th1 && !!th1.dataset.tip, '편집 모드: 그림 위 말풍선 꼬리 끝에 파란 점 (말풍선 있음)');
  pe(th1, 'pointerdown', 0, 0); pe(w, 'pointermove', 160, 400); pe(w, 'pointerup', 160, 400);
  ok(e1().text.includes('- 말풍선 1: 50 50 @40,80'), '파란 점을 끌면 꼬리 끝 자리를 @가로,세로로 저장 (말하는 사람 쪽)');
  ok(run(`parsePanel('- 말풍선 1: 10 10 구름 @40,80').b[1].tail`) === '@40,80' && run(`serializePanel(parsePanel('- 말풍선 1: 10 10 구름 @40,80'), false)`) === '- 말풍선 1: 10 10 구름 @40,80', '@ 꼬리 읽기·쓰기');
  ok(run(`bubbleBox('쾅', 'dense', null).querySelector('.ln').getAttribute('d').split('M').length`) > 100 && !run(`bubbleBox('쾅', 'dense', null).querySelector('.ol')`), '빽빽플래시: 외곽선 없이 가는 선 100개 넘게');
  ok(run(`[...bubbleBox('안녕', 'round', '↓').querySelectorAll('.ol')].some(p => /Q/.test(p.getAttribute('d')))`) && run(`bubbleBox('안녕', 'round', '·').querySelectorAll('.ol').length`) === 1, '둥근 말풍선: 곡선 꼬리, 꼬리 없음(·)이면 몸통만');
  await new Promise(r => setTimeout(r, 5));
  await new Promise(r => setTimeout(r, 5));
  pn = $$('#strip .cut')[0].querySelector('.panel'); pn.getBoundingClientRect = rect;
  pe(pn.querySelector('.rs-h'), 'pointerdown', 200, 500); pe(w, 'pointermove', 200, 300); pe(w, 'pointerup', 200, 300);
  ok(e1().text.includes('#### 칸\n- 크기: 100 75\n- 말풍선 1') && $$('#strip .cut')[0].querySelector('.panel').classList.contains('fixed-h'), '아래 손잡이를 끌어 컷 높이 (폭 대비 75%)');
  ok(!!$$('#strip .rs-h')[0].dataset.tip && !!$$('#strip .rs-w')[0].dataset.tip, '크기 손잡이에도 말풍선');
  await new Promise(r => setTimeout(r, 5));
  const sizeB = [...$$('#strip .cut')[1].querySelectorAll('.cut-tools button')].find(b => b.textContent === '컷 크기');
  sizeB.click();
  ok($('#size-dlg').open && $('#size-h').textContent === '#1-2 컷 크기' && $('#sz-hv').textContent === '자동' && !!sizeB.dataset.tip, '[컷 크기] 창 (말풍선 있음)');
  $('#sz-w').value = '70'; $('#sz-w').dispatchEvent(new w.Event('input'));
  ok($$('#strip .cut')[1].querySelector('.panel').style.width.includes('70%') && $('#sz-wv').textContent === '70%', '밀면 화면에서 바로 미리 보기');
  $('#sz-w').dispatchEvent(new w.Event('change'));
  $('#sz-gap').value = '120'; $('#sz-gap').dispatchEvent(new w.Event('change'));
  ok(e1().text.includes('#### 대사\n나레이션: 처음은 언제나 빈 칸이다.\n#### 칸\n- 크기: 70\n- 여백: 120\n\n### #1-3') && $$('#strip .cut')[1].style.marginBottom === '120px', '폭·여백이 파일과 화면에');
  $('#sz-reset').click(); $('#size-close').click();
  run(`placeBubble(work.eps[0], 0, 0, 1, null); styleBubble(work.eps[0], 0, 0, 1, null, null); setSize(work.eps[0], 0, 0, { w: null, h: null, gap: null })`);
  ok(e1().text === orig, '모두 기본으로 돌리면 #### 칸이 사라지고 파일이 처음 그대로');
  run(`setField(work.eps[0], 0, 0, 'panel', '- 말풍선 1: 40 30 둥근네모 ↘')`);

  $('#b-edit').click();
  ok(!w.document.body.classList.contains('editing'), '[편집]을 다시 누르면 독자 화면');
  const rd = $$('#strip .cut')[0].querySelector('.ov .item');
  ok(rd && rd.querySelector('.bubble').classList.contains('st-soft') && rd.querySelector('.bub').dataset.tail === '↘' && !rd.dataset.tip, '독자 화면에서도 그림 위 말풍선(둥근네모, ↘), 말풍선 안내는 없음');
  run('work.eps.forEach(e => { e.dirty = false; })');

  // 10-35. 대사를 고쳐도 말풍선 자리가 그 대사를 따라감
  await run('openFiles')(folderMap(SAMPLE));
  const E = () => run('work.eps[0]');
  const pan = () => run('work.eps[0].doc.scenes[0].cuts[0].panel');
  const D0 = '민수(속마음): 나도... 할 수 있을까?\n효과음: 딸깍';
  run(`setField(work.eps[0], 0, 0, 'panel', '- 말풍선 1: 30 20 ↙\\n- 말풍선 2: 70 80')`);
  const hist0 = E().hist.length;
  run(`setDialogue(work.eps[0], 0, 0, ${JSON.stringify('민수: 음.\n' + D0)})`);
  ok(pan() === '- 말풍선 2: 30 20 ↙\n- 말풍선 3: 70 80' && E().hist.length === hist0 + 1, '맨 위에 줄을 넣으면 번호가 하나씩 밀림 (되돌리기 한 번 단위)');
  ok($$('#strip .cut')[0].querySelector('.ov .item[data-n="2"] .bubble').textContent === '나도... 할 수 있을까?', '그림 위 말풍선은 같은 대사 그대로');
  run(`setDialogue(work.eps[0], 0, 0, ${JSON.stringify('민수: 음.\n민수(속마음): 나도... 할 수 있을까?\n효과음: 딸깍딸깍')})`);
  ok(pan() === '- 말풍선 2: 30 20 ↙\n- 말풍선 3: 70 80', '같은 자리 줄의 글만 고치면(효과음 딸깍 → 딸깍딸깍) 자리를 이어받음');
  run(`setDialogue(work.eps[0], 0, 0, ${JSON.stringify('효과음: 딸깍딸깍\n민수: 음.\n민수(속마음): 나도... 할 수 있을까?')})`);
  ok(pan() === '- 말풍선 1: 70 80\n- 말풍선 3: 30 20 ↙', '줄 순서를 바꾸면 말풍선도 자기 대사를 따라감');
  run(`setDialogue(work.eps[0], 0, 0, '민수: 음.')`);
  ok(pan() === '' && !E().doc.scenes[0].cuts[0].f.panel && $('#toast').textContent.includes('2개를 지웠어요'), '대사가 없어진 말풍선 자리는 지우고 알려 줌');
  run('undo()');
  ok(pan() === '- 말풍선 1: 70 80\n- 말풍선 3: 30 20 ↙', '되돌리기 한 번이면 대사와 말풍선 자리가 함께 돌아옴');
  ok(JSON.stringify(run(`remapBubbles({ 1: 'a', 2: 'b' }, ['가', '가'], ['가'])`)) === JSON.stringify({ b: { 1: 'a' }, lost: 1 }), '같은 글 줄이 여럿이면 가까운 것부터, 남는 것은 지움');

  // 10-36. 말풍선 붓 (작품설정.md ## 말풍선, 편집기 balloon.html로 손으로 그린 SVG)
  const svgA = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none" data-nado-balloon="0.1" data-pad="18 26" data-tail="dots" data-pts="1,2"><script>window.__x=1</script><path vector-effect="non-scaling-stroke" d="M50 2Q98 2 98 50Q98 98 50 98Q2 98 2 50Q2 2 50 2Z" fill="#fffbe6" stroke="#333" stroke-width="2.5" stroke-dasharray="6 3" onclick="window.__x=2"/></svg>';
  const svgB = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" data-pad="12 20" data-tail="tri" data-dark="1"><path d="M10 10H90V90H10Z" fill="#111" stroke="#111" stroke-width="2"/></svg>';
  const svgBad = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M0 0&quot; onload=&quot;x" fill="url(javascript:x)"/></svg>';
  const setB = '---\nformat: ndc-setting\ntitle: 나도 웹툰 작가\n---\n\n## 말풍선\n- 별빛 구름: ![](assets/말풍선_별빛구름.svg)\n- 밤: ![](assets/말풍선_밤.svg)\n- 나쁜: ![](assets/말풍선_나쁜.svg)\n\n## 세계관\n서울\n';
  await run('openFiles')(folderMap(SAMPLE, { '작품설정.md': setB, 'assets/말풍선_별빛구름.svg': svgA, 'assets/말풍선_밤.svg': svgB, 'assets/말풍선_나쁜.svg': svgBad }));
  ok(JSON.stringify(run('[...brushes.keys()]')) === JSON.stringify(['별빛_구름', '밤']), '작품설정의 ## 말풍선을 읽음 (선 모양이 이상한 붓은 뺌, 이름의 띄어쓰기는 _)');
  ok(JSON.stringify(run(`parsePanel('- 말풍선 1: 30 20 별빛_구름 ↙').b[1]`)) === JSON.stringify({ x: 30, y: 20, st: 'b:별빛_구름', tail: '↙' }) && run(`serializePanel(parsePanel('- 말풍선 1: 30 20 별빛_구름 ↙'), false)`) === '- 말풍선 1: 30 20 별빛_구름 ↙', '#### 칸에 붓 이름 읽기·쓰기');
  ok(run(`parsePanel('- 말풍선 1: 구름').b[1].st`) === 'cloud', '기본 모양과 이름이 겹치면 기본 모양이 먼저');
  run(`setField(work.eps[0], 0, 0, 'panel', '- 말풍선 1: 30 20 별빛_구름 ↙\\n- 말풍선 2: 70 70 밤')`);
  const bA = $$('#strip .cut')[0].querySelector('.item[data-n="1"] .bub'), bB = $$('#strip .cut')[0].querySelector('.item[data-n="2"]');
  ok(!!bA && bA.querySelectorAll('.bsvg .ol').length === 4 && /scale\(/.test(bA.querySelector('.bsvg .ol').getAttribute('transform')) && bA.querySelector('.bsvg .ol').getAttribute('stroke-dasharray') === '6 3', '붓으로 그림: 글 크기에 맞게 늘이고, 점선 살림, 붓의 꼬리(동그라미 3개)');
  ok(bA.style.getPropertyValue('--bf') === '#fffbe6' && bA.style.getPropertyValue('--bs') === '#333', '붓의 바탕색·선 색 살림');
  ok(bB.classList.contains('inv'), '검은 바탕 붓(data-dark)은 흰 글자');
  ok(!w.document.querySelector('#strip script') && !w.document.querySelector('#strip [onclick]') && w.__x === undefined, 'SVG 안의 스크립트·onclick은 들어오지 않음');
  run('bubbleDialog(0, 0, 1)');
  const mineB = $$('#bub-styles .st-btn').filter(b => b.dataset.st.startsWith('b:'));
  ok(!!$('#bub-styles .st-sec') && mineB.length === 2 && mineB.every(b => b.dataset.tip) && mineB[0].classList.contains('on'), '꾸미기 창에 "내 말풍선 붓" 묶음 (말풍선 있음, 지금 붓 표시)');
  mineB[1].click();
  ok(run('work.eps[0].doc.scenes[0].cuts[0].panel').includes('- 말풍선 1: 30 20 밤 ↙'), '붓을 고르면 #### 칸에 붓 이름');
  $('#bub-close').click();
  run('work.eps.forEach(e => { e.dirty = false; })');

  // 10-37. 컷마다 [말풍선 모음] 버튼
  const bubB = $$('#strip .cut')[0].querySelectorAll('.cut-tools button')[0];
  ok(bubB.textContent === '말풍선 모음' && bubB.classList.contains('bub-open') && !!bubB.dataset.tip, '컷마다 맨 앞에 [말풍선 모음] (눈에 띄는 색, 말풍선 있음)');
  bubB.click();
  const lineBs = () => $$('#bub-lines button');
  ok($('#bub-dlg').open && lineBs().length === 2 && lineBs()[0].classList.contains('on') && lineBs().every(b => b.dataset.tip) && $$('#bub-styles .st-btn').length >= 26, '누르면 말풍선 모음 창: 대사 줄 목록(첫 줄 선택), 모양 26가지');
  lineBs()[1].click();
  ok(lineBs()[1].classList.contains('on') && $('#bub-h').textContent.includes('말풍선 2'), '대사 줄을 골라 다른 말풍선 꾸미기');
  $('#bub-close').click();
  [...$$('#strip .cut')[3].querySelectorAll('.cut-tools button')].find(b => b.textContent === '말풍선 모음').click();
  ok(!$('#bub-dlg').open && $('#edit-dlg').open && $('#edit-h').textContent.includes('대사 고치기') && $('#toast').textContent.includes('대사가 없어요'), '대사가 없는 컷이면 대사 고치기 창부터 열고 안내');
  $('#edit-cancel').click();

  // 10-38. 영상 결과 (편집기의 "컷에서 영상 만들기": #### 결과에 - 영상: ![](….mp4))
  const ep4 = '---\nformat: ndc\nversion: 0.2\ntitle: 나도 웹툰 작가\nepisode: 4\n---\n\n## 씬 1\n\n### #1-1\n#### 콘티\n![](assets/1화_1-1_콘티.svg)\n#### 결과\n- 영상: ![](assets/4화_1-1_결과.mp4)\n\n### #1-2\n#### 결과\n- 채택: ![](assets/4화_1-2_결과.webm)\n';
  await run('openFiles')(folderMap(SAMPLE, { '나도웹툰_4화.ndc': ep4, 'assets/4화_1-1_결과.mp4': 'mp4', 'assets/4화_1-2_결과.webm': 'webm' }));
  run('showEp(work.eps.length - 1)');
  const vc = $$('#strip .cut');
  ok(!!vc[0].querySelector('.panel img') && !vc[0].querySelector('video'), '채택하지 않은 영상은 그대로 두고 콘티 그림을 보여 줌');
  const vid = vc[1].querySelector('.panel video');
  ok(!!vid && !vc[1].querySelector('.panel img') && vid.hasAttribute('muted') && vid.hasAttribute('loop') && vid.hasAttribute('playsinline'), '채택한 영상은 <img>가 아니라 <video> (소리 없이 반복 재생)');
  run('pickImage(0, 0)');
  ok(!!$('#pick-list .cand video') && $$('#pick-list .cand')[1].textContent.includes('(영상)'), '그림 고르기 창에서도 영상은 영상 미리보기, "(영상)" 표시');
  $('#pick-cancel').click();
  await run('openFiles')(folderMap(SAMPLE));

  // 10-39. 작품 연령 등급 (작품설정.md 머리말 rating, 작품에 하나)
  const rb = () => $('#w-rating');
  ok(!rb().hidden && rb().textContent === '전체' && rb().classList.contains('rall') && rb().dataset.tip.startsWith('작품 등급: 전체') && !$('#strip .ep-19'), '등급이 없으면 "전체" 배지 (말풍선 있음), 19세 표시 없음');
  const setR = v => '---\nformat: ndc-setting\ntitle: 나도 웹툰 작가\n' + v + '\n---\n\n## 세계관\n서울\n';
  await run('openFiles')(folderMap(SAMPLE, { '작품설정.md': setR('rating: 15') }));
  ok(rb().textContent === '15' && rb().classList.contains('r15') && !$('#strip .ep-19'), 'rating: 15 → 15 배지');
  await run('openFiles')(folderMap(SAMPLE, { '작품설정.md': setR('등급: 19') }));
  const n19 = $('#strip .ep-19');
  ok(rb().textContent === '19' && rb().classList.contains('r19') && !!n19 && n19.textContent.includes('청소년유해매체물') && !!n19.dataset.tip && n19.tabIndex === 0, '등급: 19도 읽음 → 19 배지, 화 머리에 청소년유해매체물 표시 미리보기');
  run('prefs.lang = "en"; applyI18n()');
  ok(rb().dataset.tip.startsWith('Work rating: 19') && $('#strip .ep-19').textContent.includes('under 19'), '영어로 바꾸면 배지 말풍선·19세 표시도 영어');
  run('prefs.lang = "ko"; applyI18n()');
  await run('openFiles')(folderMap(SAMPLE, { '작품설정.md': setR('rating: 18') }));
  ok(rb().textContent === '전체', '모르는 값은 전체로');
  await run('openFiles')(folderMap(SAMPLE));

  // 10-4. 자동 스크롤: 시간 흐름을 손으로 돌려서 시험
  const rafQ = [];
  let H = 5000, scrolled = 0;
  w.requestAnimationFrame = f => { rafQ.push(f); return rafQ.length; };
  w.cancelAnimationFrame = () => { rafQ.length = 0; };
  Object.defineProperty(w, 'scrollY', { value: 0, writable: true, configurable: true });
  Object.defineProperty(w.document.documentElement, 'scrollHeight', { get: () => H, configurable: true });
  w.scrollBy = (x, y) => { w.scrollY += y; scrolled += y; };
  w.scrollTo = (x, y) => { w.scrollY = y || 0; };
  const frame = ts => { const f = rafQ.shift(); if (f) f(ts); };
  run('showEp(0)');
  ok(!$('#b-auto').hidden && !!$('#b-auto').dataset.tip && $('#auto-bar').hidden, '[자동 스크롤] 버튼 (말풍선 있음), 조작 막대는 처음엔 숨김');
  $('#b-auto').click();
  ok(!$('#auto-bar').hidden && w.document.body.classList.contains('auto-run') && $('#auto-play').textContent === '❚❚' && $('#auto-speed').textContent === '속도 4', '누르면 조작 막대 (멈춤 버튼, 속도 4), 위 막대는 숨김');
  ok($$('#auto-bar button').every(b => b.dataset.tip), '조작 막대 버튼마다 말풍선');
  frame(1000); frame(2000); frame(3000);
  ok(scrolled === 12 && w.scrollY === 12, '속도 4 = 1초에 60px (한 번에 0.1초까지만 계산)');
  $('#auto-faster').click();
  ok($('#auto-speed').textContent === '속도 5' && JSON.parse(w.localStorage.getItem('nadoviewer-prefs')).speed === 5, '[+] 빠르게, 고른 속도는 기억');
  $$('#strip .cut')[2].click();
  ok(!run('auto.run') && $('#auto-play').textContent === '▶' && !w.document.body.classList.contains('auto-run'), '웹툰을 누르면 멈춤 (위 막대가 다시 보임)');
  frame(3100);
  ok(w.scrollY === 12, '멈춘 동안은 안 내려감');
  $$('#strip .cut')[2].click();
  ok(run('auto.run'), '다시 누르면 이어서');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  ok(!run('auto.run'), '스페이스로 멈춤');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  w.scrollY = H - w.innerHeight; frame(4000);
  ok(run('cur') === 1 && run('auto.run') && $('#toast').textContent.includes('2화로 이어서'), '화 끝에 닿으면 다음 화로 이어서 (설정 켜짐이 기본)');
  w.scrollY = H - w.innerHeight; frame(4100); frame(4200);
  ok(!run('auto.run') && $('#toast').textContent.includes('마지막까지'), '마지막 화 끝에서는 멈춤');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  ok($('#auto-bar').hidden && !run('auto.on'), 'Esc로 자동 스크롤 끄기');
  $('#b-auto').click(); $('#b-edit').click();
  ok(!run('auto.on') && $('#auto-bar').hidden, '편집을 켜면 자동 스크롤은 꺼짐');
  $('#b-edit').click();
  $('#b-prefs').click();
  ok(!!$('#p-autonext').dataset.tip && $('#p-autonext').checked, '설정: 다음 화로 이어서 (말풍선 있음, 기본 켜짐)');
  ok(!!$('#p-paper').dataset.tip && !$('#p-paper').checked && !w.document.body.classList.contains('paper'), '설정: 흰 종이 배경 (말풍선 있음, 기본은 어두운 화면)');
  $('#p-paper').checked = true; $('#p-paper').dispatchEvent(new w.Event('change'));
  ok(w.document.body.classList.contains('paper') && JSON.parse(w.localStorage.getItem('nadoviewer-prefs')).paper === true, '흰 종이 배경을 켜면 바로 바뀌고 기억함');
  $('#p-paper').checked = false; $('#p-paper').dispatchEvent(new w.Event('change'));
  $('#prefs-close').click();

  // 10-2. 게시용 그림 굽기 (나도컷 게시: 말풍선까지 구운 세로 그림, 가로 800px · 1280px 조각)
  await run('openFiles')(folderMap(SAMPLE));
  ok(!$('#b-bake').hidden && !!$('#b-bake').dataset.tip && !/AI/.test($('#b-bake').textContent), '열면 [게시용 그림 굽기] (말풍선 있음, 크레딧 안 들어 AI 안 붙음)');
  const sl = JSON.stringify(run('sliceAt')(3000, [500, 1000, 1200, 2100, 2600]));
  ok(sl === '[[0,1200],[1200,2100],[2100,3000]]', '조각은 1280px 안에서 가장 아래 컷 틈에 맞춰 자름 ' + sl);
  ok(JSON.stringify(run('sliceAt')(3000, [])) === '[[0,1280],[1280,2560],[2560,3000]]' && JSON.stringify(run('sliceAt')(900, [400])) === '[[0,900]]', '틈이 없으면 1280px마다, 짧으면 한 장');
  ok(JSON.stringify(run('bakeDirOf(work.eps[0])')) === '["게시","1화"]', '저장 자리: 작품 폴더의 게시/1화/');
  $('#b-bake').click();
  ok($('#bake-dlg').open && /800px/.test($('#bake-msg').textContent) && /zip/.test($('#bake-msg').textContent), '굽기 창: 가로 800px·저장 방법 안내');
  w.HTMLCanvasElement.prototype.getContext = () => null;   // 그림판(canvas)이 없는 브라우저 흉내
  await run('runBake')(false);
  ok(/굽지 못했어요/.test($('#bake-msg').textContent) && !w.document.body.classList.contains('baking') && !$('#bake-one').disabled, '굽기가 안 되는 브라우저: 가운데 창에 이유, 화면·버튼은 원래대로');
  $('#bake-close').click();

  // 10-3. 회상·시공간 전환 씬: 검은 배경 + 전환 띠 ("- 전환: 회상(줄)", 자동 감지, 설정에서 끄기)
  const pt = v => run(`parseTrans(${JSON.stringify(v)})`);
  ok(pt('회상(줄)') === 'lines' && pt('회상') === 'lines' && pt('회상(집중선)') === 'rays' && pt('flashback(gradient)') === 'grad' && pt('꿈(번짐)') === 'blur' && pt('없음') === 'none' && pt('none') === 'none', '전환 줄 읽기 (효과 다섯 가지·괄호 없으면 줄·없음, 영어도)');
  ok(run(`transText('rays', false)`) === '회상(집중선)' && run(`transText('line', true)`) === 'flashback(line)' && run(`transText('none', false)`) === '없음', '전환 줄 쓰기 (파일 언어대로)');
  const t1 = fs.readFileSync(path.join(SAMPLE, '나도웹툰_1화.ndc'), 'utf8');
  const fbDoc = run(`parseNdc(${JSON.stringify(t1.replace(/^## 씬 2.*$/m, m => m + '\n- 전환: 회상(번짐)'))})`);
  ok(fbDoc.scenes[1].trans === 'blur' && fbDoc.scenes[1].cuts.length === run(`parseNdc(${JSON.stringify(t1)})`).scenes[1].cuts.length && !fbDoc.scenes[0].trans, '씬 제목 아래 "- 전환:" 줄은 그 씬의 전환 (컷 수는 그대로)');
  const sfx = s => run(`sceneFx(${JSON.stringify(s)})`);
  ok(sfx({ heading: '회상 · 10년 전', cuts: [] }) === 'lines' && sfx({ heading: '교실', cuts: [{ intent: '과거 회상 장면. 어린 민수.' }] }) === 'lines' && sfx({ heading: '원룸', cuts: [{ intent: '꿈속 장면' }] }) === 'lines', '자동: 씬 제목이나 연출 의도에 회상·과거·꿈이 있으면 줄 그라데이션');
  ok(sfx({ heading: '원룸', cuts: [{ intent: '민수는 그 일을 회상하지 않았다.' }, { intent: '꿈을 꾼다' }] }) === null && sfx({ heading: '회상', trans: 'none', cuts: [] }) === null && sfx({ heading: '원룸', trans: 'rays', cuts: [] }) === 'rays', '회상하다·꿈을 꾸다는 자동으로 안 잡음, "없음"이면 끄고 적은 효과가 먼저');
  run('prefs.fbAuto = false');
  ok(sfx({ heading: '회상', cuts: [] }) === null && sfx({ heading: '원룸', trans: 'grad', cuts: [] }) === 'grad', '설정에서 자동을 끄면 "- 전환:" 줄을 적은 씬만');
  run('prefs.fbAuto = true');
  for (const fx of ['grad', 'lines', 'rays', 'line', 'blur']) {
    const bi = run(`transBand('${fx}', 'in', 7)`), bo = run(`transBand('${fx}', 'out', 7)`);
    ok(bi.querySelector('svg') && parseFloat(bi.style.height) > 0 && /scale\(1 -1\)/.test(bo.innerHTML) && !/scale\(1 -1\)/.test(bi.innerHTML) && bi.classList.contains('trans-in'), `전환 띠 ${fx}: 들어가기(위 → 검정)·나오기(뒤집음)`);
  }
  ok(run(`transBand('rays', 'in', 3)`).innerHTML === run(`transBand('rays', 'in', 3)`).innerHTML.replace(/tb\d+/g, m => m), '같은 씬이면 같은 모양(씨앗)');
  await run('openFiles')(folderMap(SAMPLE, { '나도웹툰_1화.ndc': t1.replace(/^## 씬 2.*$/m, m => m + '\n- 전환: 회상(줄)') }));
  run('showEp(0)');
  ok($$('#strip .scene.fb').length === 1 && $$('#strip .trans-in').length === 1 && $$('#strip .trans-out').length === 1 && $('#strip .scene.fb').previousElementSibling.classList.contains('trans-in'), '회상 씬은 검은 배경, 앞에 들어가기 띠·뒤에 나오기 띠');
  $('#b-edit').click();
  const fsel = $$('#strip .fb-sel');
  ok(fsel.length === 2 && fsel.every(s => s.dataset.tip) && fsel[1].value === 'lines' && fsel[0].value === 'auto', '편집 모드: 씬마다 전환 고르기 (말풍선 있음)');
  fsel[0].value = 'grad'; fsel[0].dispatchEvent(new w.Event('change'));
  ok(/^## 씬 1.*\n- 전환: 회상\(그라데이션\)$/m.test(run('work.eps[0].text')) && $$('#strip .scene.fb').length === 2 && $$('#strip .trans').length === 2, '고르면 씬 제목 아래 한 줄로 저장, 이어진 회상 씬 사이에는 띠 없음');
  $$('#strip .fb-sel')[0].value = 'auto'; $$('#strip .fb-sel')[0].dispatchEvent(new w.Event('change'));
  $$('#strip .fb-sel')[1].value = 'none'; $$('#strip .fb-sel')[1].dispatchEvent(new w.Event('change'));
  ok(!/전환: 회상\(그라데이션\)/.test(run('work.eps[0].text')) && /- 전환: 없음/.test(run('work.eps[0].text')) && !$$('#strip .scene.fb').length, '자동으로 되돌리면 줄을 지우고, 없음은 "- 전환: 없음"');
  $('#b-edit').click();

  // 10-4. 말꼬리: 뿌리 자리·휨·길이 (#### 칸 "- 말풍선 1: 30 20 ↙ 뿌리=120 휨=-40 길이=150")
  const pb = run(`parsePanel('- 말풍선 1: 30 20 ↙ 뿌리=120 휨=-40 길이=150').b[1]`);
  ok(pb.root === 120 && pb.bend === -40 && pb.len === 150 && pb.tail === '↙' && pb.st === null, '꼬리 모양 읽기 (뿌리·휨·길이)');
  ok(run(`serializePanel(parsePanel('- 말풍선 1: 30 20 ↙ 뿌리=120 휨=-40 길이=150'), false)`) === '- 말풍선 1: 30 20 ↙ 뿌리=120 휨=-40 길이=150' && run(`serializePanel(parsePanel('- Bubble 1: 30 20 ↙ root=120 bend=-40'), true)`) === '- Bubble 1: 30 20 ↙ root=120 bend=-40', '꼬리 모양 쓰기 (영어 root·bend·len)');
  const G = { W: 100, H: 60, cx: 50, cy: 30, rx: 50, ry: 30, k: 1 };
  const gm = run(`tailGeom(${JSON.stringify(G)}, [50, 90], { root: 0 })`);
  ok(Math.abs(gm.E[0] - 100) < .01 && Math.abs(gm.E[1] - 30) < .01, '뿌리=0이면 꼬리가 말풍선 오른쪽 끝에서 나옴');
  const p0 = run(`tailPath('curve', ${JSON.stringify(G)}, [50, 90])`), pB = run(`tailPath('curve', ${JSON.stringify(G)}, [50, 90], 13, { bend: 80 })`), pS = run(`tailPath('curve', ${JSON.stringify(G)}, [50, 90], 13, { bend: 0 })`);
  ok(p0 && pB && pS && p0 !== pB && pB !== pS, '휨: 자동(조금)·곧게(0)·많이 휘기가 서로 다름');
  ok(run(`tailPath('curve', ${JSON.stringify(G)}, [52, 32])`) === '' && run(`tailGeom(${JSON.stringify(G)}, [52, 32])`) === null, '꼬리 끝이 말풍선 안이면 꼬리 없음');
  const yOf = len => +run(`bubbleBox('안녕하세요', 'round', '↓', ${len ? `{ len: ${len} }` : 'null'}).dataset.taily`);
  ok(yOf(250) > yOf(0) && yOf(0) > yOf(40), `길이: 길게 빼기·기본·짧게 넣기 (${yOf(250).toFixed(0)} > ${yOf(0).toFixed(0)} > ${yOf(40).toFixed(0)})`);
  ok(/^(\d+(\.\d+)?,){7}\d+(\.\d+)?$/.test(run(`bubbleBox('안녕', 'round', '↓').dataset.geo`)) && run(`bubbleBox('안녕', 'round', '·').dataset.geo`) === '', '그림 위 손잡이 자리(뿌리·휨)를 기억, 꼬리 없으면 없음');
  run(`placeBubble(work.eps[0], 0, 0, 1, 40, 30)`);
  run(`tailShape(work.eps[0], 0, 0, 1, { bend: 30, root: 200 })`);
  ok(/- 말풍선 1: 40 30 뿌리=200 휨=30/.test(run('work.eps[0].text')), '꼬리 모양을 #### 칸에 저장');
  $('#b-edit').click();
  ok($$('#strip .ov .th-root').length >= 1 && $$('#strip .ov .th-bend').length >= 1 && $$('#strip .ov .th').every(h => h.dataset.tip), '편집 모드: 그림 위 꼬리에 끝·뿌리·휨 손잡이 (말풍선 있음)');
  run('bubbleDialog(0, 0, 1)');
  ok($('#tl-bend').value === '30' && $('#tl-len').value === '100' && $('#tl-bendv').textContent === '30' && $('#tl-len').dataset.tip && $('#tl-reset').dataset.tip, '말풍선 창: 꼬리 길이·휨 막대 (말풍선 있음)');
  $('#tl-len').value = '200'; $('#tl-len').dispatchEvent(new w.Event('change'));
  ok(/길이=200/.test(run('work.eps[0].text')), '길이 막대를 밀면 저장');
  $('#tl-reset').click();
  ok(!/뿌리=|휨=|길이=/.test(run('work.eps[0].text')) && $('#tl-bendv').textContent === run(`t('size.auto')`), '[꼬리 모양 처음대로]: 뿌리·휨·길이를 지움');
  $('#bub-close').click(); $('#b-edit').click();

  // 11. .ndc 하나만 열기, 잘못된 파일
  ok(await run('openFiles')(new w.Map([['나도웹툰_2화.ndc', new w.Blob([fs.readFileSync(path.join(SAMPLE, '나도웹툰_2화.ndc'))])]])), '.ndc 하나만 열기');
  ok($('#ep-sel').hidden && $$('#strip .cut').length > 0, '화가 하나면 화 고르기를 숨김');
  ok(!(await run('openFiles')(new w.Map([['x.ndc', new w.Blob(['그냥 글'])]]))) && $('#err-dlg').open && $('#err-msg').textContent.includes('.ndc'), '머리말 없는 파일은 가운데 창으로 안내만 하고 열지 않음');
  $('#err-ok').click();
  // 출시 점검(12-03): 소설·영상 판은 화로 섞지 않고, 못 연 화는 이름과 함께 알림
  const okEp = '---\ntitle: 시험\nepisode: 1\n---\n\n## 씬 1 · 방\n\n### #1-1\n#### 장면\n방\n';
  await run('openFiles')(new w.Map([['시험_1화.ndc', new w.Blob([okEp])], ['시험_1화_소설.ndc', new w.Blob([okEp])], ['시험_1화_영상.ndc', new w.Blob([okEp])], ['시험_2화.ndc', new w.Blob(['그냥 글'])]]));
  ok(run('work.eps.length') === 1 && run('work.eps[0].name') === '시험_1화.ndc' && $('#err-dlg').open && $('#err-msg').textContent.includes('시험_2화.ndc'), '소설·영상 판은 화가 아님, 못 연 화는 가운데 창으로 알림');
  $('#err-ok').click();
  // 칸 다시 쓰기: 모르는 줄과 소수 그대로
  ok(run(`serializePanel(parsePanel('- 크기: 80.5\\n- 말풍선 1: 33.4 20 휨=12.5\\n- 메모: 손대지 말 것'))`) === '- 크기: 80.5\n- 말풍선 1: 33.4 20 휨=12.5\n- 메모: 손대지 말 것', '칸 다시 쓰기: 모르는 줄(메모)과 소수를 지우지 않음');
  // 게시 굽기(12-04): 그림 없는 컷의 장면 글(그림 AI용 설명)은 독자에게 나가지 않는다 — 상자·글을 그리지 않고, 말풍선 없는 빈 컷은 접는다
  ok(/body\.baking \.panel\.empty \.desc\{visibility:hidden\}/.test(html) && /body\.baking \.panel\.empty:not\(:has\(\.ov\)\)\{display:none\}/.test(html), '굽기: 빈 컷의 장면 글 숨김, 말풍선 없는 빈 컷은 접음');
  ok(/if \(p\.classList\.contains\('empty'\)\) \{ warn\.empty\+\+; continue; \}/.test(html) && !/kind: 'box'/.test(html), '굽기: 빈 컷은 세기만 하고 그리지 않음');
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join('|'));
}, 50);
