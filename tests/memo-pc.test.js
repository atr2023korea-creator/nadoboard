// 나도보드(PC·태블릿)의 핸드폰 메모 (phone/DESIGN.md 10.2): 메모/ 읽기, 목차 나무 📝N, [📝 메모] 탭, 칸에 넣기, 다 씀(적용함으로 옮김), 새 메모 알림
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));

// 메모리 안 폴더 (File System Access 꼴)
function memDir(files, name = '나도') {
  const sub = pre => ({
    kind: 'directory', name: pre ? pre.split('/').slice(-2, -1)[0] : name,
    async *entries() {
      const seen = new Set();
      for (const p of Object.keys(files)) {
        if (!p.startsWith(pre)) continue;
        const rest = p.slice(pre.length), i = rest.indexOf('/');
        if (i < 0) yield [rest, fileH(pre + rest)];
        else if (!seen.has(rest.slice(0, i))) { seen.add(rest.slice(0, i)); yield [rest.slice(0, i), sub(pre + rest.slice(0, i) + '/')]; }
      }
    },
    async getDirectoryHandle(n, o = {}) { const p = pre + n + '/'; if (!o.create && !Object.keys(files).some(k => k.startsWith(p))) throw new DOMException('없음', 'NotFoundError'); return sub(p); },
    async getFileHandle(n, o = {}) { const p = pre + n; if (!(p in files)) { if (!o.create) throw new DOMException('없음', 'NotFoundError'); files[p] = ''; } return fileH(p); },
    async removeEntry(n) { delete files[pre + n]; },
  });
  const fileH = p => ({
    kind: 'file', name: p.split('/').pop(),
    async getFile() { const v = files[p]; const f = new File([v], p.split('/').pop(), { lastModified: 1764640000000 }); return f; },
    async createWritable() { let buf = ''; return { write: async d => { buf += typeof d === 'string' ? d : await d.text(); }, close: async () => { files[p] = buf; } }; },
  });
  return sub('');
}
const EP = ['---', 'format: ndc', 'title: 나도', 'episode: 1', '---', '', '## 씬 1 · 골목 · 밤', '',
  '### #1-1', '#### 장면', '비 오는 골목', '',
  '### #1-2', '#### 장면', '하루가 뛴다', '#### 대사', '하루: 헉헉', '',
  '### #1-3', '#### 장면', '빈 골목에 운동화 한 짝', '',
  '## 씬 2 · 방 · 밤', '', '### #2-1', '#### 장면', '방 안', ''].join('\n');
const memo = (to, hint, body, done) => ['---', 'format: ndc-memo', 'to: ' + to, hint && 'hint: ' + hint, done && 'done: ' + done, '---', body, ''].filter(x => x !== '' && x != null || x === '').join('\n');
const files = {
  '나도_1화.ndc': EP,
  '나도_2화.ndc': EP.replace('episode: 1', 'episode: 2'),
  '메모/나도_1화_1-2_1202-0900.md': memo('나도_1화.ndc #1-2', '하루가 뛴다', '숨을 더 거칠게\n발소리 크게'),
  '메모/나도_1화_1-1_1202-0901.md': memo('나도_1화.ndc #1-1', '빈 골목에 운동화', '운동화를 더 크게'),
  '메모/나도_1화_1202-0902.md': memo('나도_1화.ndc', '', '1화 끝을 더 세게'),
  '메모/나도_1화_씬2_1202-0903.md': memo('나도_1화.ndc 씬2', '방 · 밤', '방 사진\n![](assets/memo_1.png)'),
  '메모/나도_2화_1202-0904.md': memo('나도_2화.ndc', '', '2화 메모'),
  '메모/적용함/나도_1화_1202-0800.md': memo('나도_1화.ndc', '', '예전 메모', '봄'),
  '메모/그냥.md': '형식 아닌 글',
  'assets/memo_1.png': 'png',
};
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window, errors = []; globalThis.__W = w;
w.Element.prototype.scrollIntoView = () => {};
w.URL.createObjectURL = () => 'blob:x';
w.confirm = () => true; w.__autoAsk = true;
w.addEventListener('error', e => errors.push(e.message));
const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
setTimeout(async () => {
  const run = s => w.eval(s);
  ok(errors.length === 0 && run('typeof NadoMemo.locate') === 'function', '메모 엔진이 편집기 안에 (ndc-memo.js) ' + errors.join(' | '));
  w.__dir = memDir(files);
  await run(`openDirHandle(__dir, '나도_1화.ndc')`); await wait(150);
  ok(run('memos.length') === 6 && run('memos.filter(x => x.applied).length') === 1, '메모/ 읽기: 형식 아닌 .md 는 빼고, 적용함 폴더도 (6개, 1개는 쓴 메모)');
  // 목차 나무 📝N
  const badge = sel => $(`#rail-list ${sel} .memo-badge`)?.textContent;
  ok(badge('.tr-ep.cur') === '📝4' && badge('[data-scene="0"]') === '📝2' && badge('[data-scene="1"]') === '📝1' && badge('[data-cut="0,1"]') === '📝1' && badge('[data-cut="0,2"]') === '📝1' && !badge('[data-cut="0,0"]'), '목차 나무: 화 📝4 · 씬 · 컷 (번호가 밀린 메모는 장면 글로 찾은 #1-3 에)');
  ok($('#rail-list [data-cut="0,1"] .memo-badge').dataset.tip.startsWith('핸드폰 메모 1개\n'), '📝 말풍선');
  ok(!$('#memo-h').hidden && $('#memo-h').dataset.n === '5' && $('#memo-h').dataset.tip.startsWith('핸드폰 메모\n'), '오른쪽 창 [📝 메모] 탭 (안 쓴 메모 5개, 말풍선)');
  // 새 메모 알림
  ok(!$('#memo-note').hidden && $('#memo-note').textContent.startsWith('핸드폰에서 온 메모 5개') && $$('#memo-note button').every(b => b.dataset.tip), '새 메모 알림 + [보기] (말풍선)');
  // 컷 📝 누르기 → 그 자리 메모만
  $('#rail-list [data-cut="0,1"] .memo-badge').click(); await wait();
  let cards = $$('#memo-body .memo-card');
  ok(run('prevTab') === 'memo' && cards.length === 1 && cards[0].querySelector('.memo-t').textContent.startsWith('나도_1화 · 씬 1 · #1-2') && cards[0].querySelector('.memo-txt').textContent === '숨을 더 거칠게\n발소리 크게', '📝 누르면 그 컷 메모 (제목·글)');
  ok($$('#memo-body button').every(b => b.dataset.tip), '메모 창 모든 버튼 말풍선');
  // 칸에 넣기 (연출 의도)
  [...cards[0].querySelectorAll('button')].find(b => b.textContent === '연출 의도').click(); await wait(80);
  ok(run('doc.scenes[0].cuts[1].intent') === '숨을 더 거칠게\n발소리 크게' && run('dirty'), '[칸에 넣기: 연출 의도] → 그 컷 칸에');
  ok(!('메모/나도_1화_1-2_1202-0900.md' in files) && files['메모/적용함/나도_1화_1-2_1202-0900.md'].includes('done: 메모칸') && files['메모/적용함/나도_1화_1-2_1202-0900.md'].includes('숨을 더 거칠게'), '넣은 메모는 적용함 폴더로 (done: 메모칸, 지우지 않음)');
  ok($('#rail-list [data-cut="0,1"] .memo-badge') == null && $('#memo-h').dataset.n === '4', '📝 개수 줄어듦');
  // 번호가 밀린 메모: 노란 한 줄
  run(`openMemos({ file: '나도_1화.ndc', kind: 'cut', si: 0, ci: 2 })`); await wait();
  ok($('#memo-body .memo-warn')?.textContent === '컷 번호가 바뀌어 #1-3에서 찾았어요.', '번호가 밀린 메모: "#1-3에서 찾았어요"');
  // 사진 메모 (씬 메모) → 장면 칸에 넣으면 사진은 레퍼런스로
  run(`openMemos({ file: '나도_1화.ndc', kind: 'scene', si: 1 })`); await wait(80);
  cards = $$('#memo-body .memo-card');
  ok(cards.length === 1 && cards[0].querySelectorAll('.memo-imgs img').length === 1 && cards[0].querySelector('.memo-txt').textContent === '방 사진', '사진 메모: 글과 사진 작게');
  [...cards[0].querySelectorAll('button')].find(b => b.textContent === '장면').click(); await wait(80);
  ok(run('doc.scenes[1].cuts[0].scene') === '방 안\n방 사진' && run('doc.scenes[1].cuts[0].refs.length') === 1 && run('doc.scenes[1].cuts[0].refs[0].img.path') === 'assets/memo_1.png' && run('doc.scenes[1].cuts[0].refs[0].role') === '핸드폰 메모', '씬 메모 → 그 씬 첫 컷 장면 칸, 사진은 레퍼런스');
  // 다 씀
  run(`openMemos({ file: '나도_1화.ndc', kind: 'ep' })`); await wait();
  const epCard = $$('#memo-body .memo-card').find(c => c.textContent.includes('1화 끝을 더 세게'));
  [...epCard.querySelectorAll('button')].find(b => b.textContent === '✓ 다 씀').click(); await wait(80);
  ok(files['메모/적용함/나도_1화_1202-0902.md']?.includes('done: 봄') && !('메모/나도_1화_1202-0902.md' in files) && !run('doc.scenes.some(s => s.cuts.some(c => c.scene.includes("1화 끝")))'), '[다 씀] → 아무것도 안 바꾸고 적용함으로 (done: 봄)');
  // 다른 화 메모: 그 화 열기
  run(`openMemos(null)`); await wait();
  const ep2 = $$('#memo-body .memo-card').find(c => c.textContent.includes('2화 메모'));
  ok(ep2 && [...ep2.querySelectorAll('button')].some(b => b.textContent === '그 화 열기') && ![...ep2.querySelectorAll('button')].some(b => b.textContent === '장면'), '다른 화 메모: [그 화 열기] (칸에 넣기는 그 화를 연 뒤)');
  // 쓴 메모 보기
  const cb = $('#memo-body .memo-head input[type=checkbox]');
  ok(!$$('#memo-body .memo-card.applied').length, '처음엔 쓴 메모 숨김');
  cb.checked = true; cb.dispatchEvent(new w.Event('change')); await wait();
  ok($$('#memo-body .memo-card.applied').length === 4 && $$('#memo-body .memo-card.applied').every(c => !c.querySelector('button')), '[쓴 메모도 보기] → 적용한 메모 (버튼 없이)');
  // 클라우드 맞추기 목록에 메모 폴더
  const list = await run(`folderAdapter(__dir, 'w').list()`);
  ok(list.includes('메모/나도_2화_1202-0904.md') && list.includes('메모/적용함/나도_1화_1202-0902.md') && list.includes('나도_1화.ndc'), '클라우드 맞추기가 메모/·메모/적용함/ 도 봄');
  // 다시 열 때 이미 본 메모는 알림 없음
  $('#memo-note').hidden = true; run(`memoToasted = ''`);
  await run(`loadMemos(true)`); await wait();
  ok($('#memo-note').hidden, '이미 본 메모는 다시 알리지 않음');
  files['메모/나도_1화_1-3_1202-1000.md'] = memo('나도_1화.ndc #1-3', '빈 골목에 운동화', '새 메모');
  await run(`loadMemos(true)`); await wait();
  ok(!$('#memo-note').hidden && $('#memo-note').textContent.startsWith('핸드폰에서 온 메모 1개'), '새로 들어온 메모만 알림');
  // 영어판
  run(`prefs.lang = 'en'; applyStatic(); updateMemoTab()`); await wait();
  ok($('#memo-h').textContent === '📝 Memos', '영어판 탭');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  ok(html.includes('@media (pointer:coarse){.memo-card button,.memo-note button,.memo-head button{min-height:44px'), '터치 화면 44px');
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join(' | '));
  await wait(60); w.close();
}, 400);
