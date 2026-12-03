// 가운데 [웹툰][소설][영상] 판 (2026-12-02 대표님: "가운데 메인창에만 탭으로 웹툰과 영상, 소설을 자유롭게 옮겨도")
// 같은 화의 판을 따로: 웹툰 = 화 파일, 소설 = 소설/<같은 이름>, 영상 = 영상/<같은 이름>. 목차·작품설정은 같음
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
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
    async getFile() { return new File([files[p]], p.split('/').pop()); },
    async createWritable() { let buf = ''; return { write: async d => { buf += typeof d === 'string' ? d : await d.text(); }, close: async () => { files[p] = buf; } }; },
  });
  return sub('');
}
const EP = ['---', 'format: ndc', 'title: 나도', 'episode: 1', '---', '', '## 씬 1 · 골목 · 밤', '', '### #1-1', '#### 장면', '하루가 골목을 뛴다.', '#### 대사', '하루: 헉헉', ''].join('\n');
const files = { '나도_1화.ndc': EP };
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window, errors = [];
w.Element.prototype.scrollIntoView = () => {};
w.URL.createObjectURL = () => 'blob:x';
w.confirm = () => true; w.__autoAsk = true; w.showDirectoryPicker = async () => w.__dir; // 폴더에 직접 저장하는 브라우저처럼
w.addEventListener('error', e => errors.push(e.message));
const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
setTimeout(async () => {
  const run = s => w.eval(s);
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join(' | '));
  run(`askStyle = async () => {}`);
  w.__dir = memDir(files);
  await run(`openDirHandle(__dir, '나도_1화.ndc')`); await wait(100);
  const tabs = $$('#med-tabs [data-med]');
  ok(tabs.map(b => b.textContent).join() === '웹툰,소설,영상' && tabs.every(b => b.dataset.tip) && $('#med-webtoon').classList.contains('on') && $('#med-tabs').compareDocumentPosition($('.tabs')) & 4, '가운데 탭 줄 맨 앞 [웹툰][소설][영상] (말풍선), 처음은 웹툰');
  // 소설 판
  $('#med-novel').click(); await wait(100);
  ok(run('medView') === 'novel' && run('novelMode()') && !$('#novel-body').hidden && run('novelBody()') === '' && run('fileName') === '나도_1화.ndc' && $('#med-novel').getAttribute('aria-selected') === 'true', '[소설] → 같은 화의 빈 소설 판 (웹툰 글은 그대로 둠)');
  // 소설 판엔 웹툰 글을 통째로 끌어오는 줄이 없음. 시놉시스 창의 [웹툰 줄거리 가져오기] → 줄거리·핵심 대사만 미리보기에 참고로 (2026-12-03 대표님 12번)
  ok($('#med-seed').hidden && $('#b-syn-wt').closest('.nv-only'), '빈 소설 판: 뼈대 줄 없음, 시놉시스 창에 [웹툰 줄거리 가져오기] (소설에서만)');
  $('#b-syn-wt').click(); await wait(100);
  ok(run('novelBody()') === '' && $('#prev-body .nv-wt-plot')?.textContent.includes('하루가 골목을 뛴다.'), '웹툰 줄거리: 글칸엔 안 넣고 미리보기 위에 참고로');
  run(`doc.scenes = parseNovelBody('하루가 골목을 뛴다.'); touch();`);
  ok(run('novelBody()').includes('하루가 골목을 뛴다.') && run('dirty'), '소설 글 쓰기');
  await run('save(false)'); await wait(60);
  ok(files['나도_1화_소설.ndc']?.includes('하루가 골목을 뛴다.') && files['나도_1화.ndc'] === EP && run('fileName') === '나도_1화.ndc', '저장: 같은 폴더의 나도_1화_소설.ndc (웹툰 파일은 그대로), 머리말 medium: novel');
  ok($('#fname').textContent.endsWith('나도_1화_소설.ndc') && files['나도_1화_소설.ndc'].includes('medium: novel'), '위에 소설 판 파일 이름');
  // 목차는 같음
  ok($('#rail-list .tr-ep.cur') && $$('#rail-list .tr-scene').length >= 1, '목차 나무는 같음');
  // 웹툰으로 돌아가기
  $('#med-webtoon').click(); await wait(100);
  ok(run('medView') === 'webtoon' && !run('novelMode()') && run('doc.scenes[0].cuts[0].scene') === '하루가 골목을 뛴다.' && $('#novel-body').hidden, '[웹툰] → 컷 표 그대로');
  // 고친 채로 바꾸면 먼저 저장
  run(`doc.scenes[0].cuts[0].intent = '긴장'; touch();`);
  $('#med-video').click(); await wait(150);
  ok(files['나도_1화.ndc'].includes('긴장'), '고친 것이 있으면 바꾸기 전에 저장 (폴더가 있을 때)');
  ok(run('medView') === 'video' && !run('novelMode()') && run('mediumKey()') === 'anime' && !$('#med-seed').hidden, '[영상] → 빈 영상 판 (영상 칸 이름·요청)');
  $('#b-med-seed').click(); await wait(100);
  ok(run('doc.scenes[0].cuts[0].scene') === '하루가 골목을 뛴다.' && /길이: [\d.]+초/.test(run('doc.scenes[0].cuts[0].intent')), '영상 뼈대: 컷 = 샷, 길이 어림');
  await run('save(false)'); await wait(60);
  ok(files['나도_1화_영상.ndc']?.includes('하루가 골목을 뛴다.') && files['나도_1화_영상.ndc'].includes('medium: video') && !files['나도_1화.ndc'].includes('medium:'), '저장: 나도_1화_영상.ndc (medium: video), 웹툰 파일은 medium 줄 없음');
  // 다시 열 때 보던 판으로
  await run(`openDirHandle(__dir, '나도_1화.ndc')`); await wait(100);
  ok(run('medView') === 'video' && /길이/.test(run('doc.scenes[0].cuts[0].intent')), '다시 열면 보던 판 (영상)');
  run(`doc.scenes[0].cuts[0].results.push({ img: imgFromBlob(new Blob(['x'], { type: 'video/mp4' })), prompt: '' })`); run('planPaths()');
  ok(run('doc.scenes[0].cuts[0].results.at(-1).img.path') === 'assets/1화영상_1-1_결과.mp4', '영상 판 그림·영상 이름: 1화영상_1-1_결과 (웹툰 1화_와 겹치지 않게)');
  run(`doc.scenes[0].cuts[0].results.pop()`);
  // 클라우드 맞추기 목록
  const list = await run(`folderAdapter(__dir, 'w').list()`);
  ok(list.includes('나도_1화_소설.ndc') && list.includes('나도_1화_영상.ndc'), '클라우드 맞추기 목록에 판 파일(같은 폴더)');
  ok(run('folderFiles.join()') === '나도_1화.ndc' && !run(`isEpFile('나도_1화_소설.ndc')`) && run(`NadoMaster.fileNo('나도_1화_소설.ndc')`) === 0, '판 꼬리 파일은 화 목록·마스터 차례에 따로 잡히지 않음');
  // 예전 작품 그대로: 소설 작품(medium: novel, 화 파일이 소설 글)과 웹툰 작품
  run(`medView = 'webtoon'; prefs.medView = 'webtoon'`);
  const NOV = { '작품설정.md': '---\nformat: ndc-setting\ntitle: 길\nmedium: novel\n---\n\n## 시놉시스\n하루가 떠난다\n', '길_1화.ndc': '---\nformat: ndc\ntitle: 길\nepisode: 1\n---\n\n하루는 문을 열었다.\n\n## 장면 2\n밤이었다.\n' };
  w.__nd = memDir(NOV, '길');
  await run(`openDirHandle(__nd, '길_1화.ndc')`); await wait(100);
  ok(run('medView') === 'webtoon' && run('novelMode()') && run('novelBody()').startsWith('하루는 문을 열었다.') && run('setting.medium') === 'novel', '예전 소설 작품(medium: novel)은 그대로 소설 화면으로 열림');
  run(`doc.scenes[0].prose += '\\n비가 왔다.'; touch();`); await run('save(false)'); await wait(60);
  ok(NOV['길_1화.ndc'].includes('비가 왔다.') && !Object.keys(NOV).some(k => /_(소설|novel)\.ndc$/.test(k)), '예전 소설 작품은 화 파일 그대로에 저장 (꼬리 파일을 만들지 않음)');
  const WEB = { '나도_1화.ndc': EP };
  w.__wd = memDir(WEB);
  await run(`openDirHandle(__wd, '나도_1화.ndc')`); await wait(100);
  ok(run('medView') === 'webtoon' && !run('novelMode()') && run('doc.scenes[0].cuts[0].scene') === '하루가 골목을 뛴다.' && $('#med-webtoon').classList.contains('on'), '웹툰 작품은 그대로 컷 표');
  // 빈 웹툰 판: 소설 글·영상 샷 표에서 뼈대 가져오기 (2026-12-03 대표님 7번)
  const SD = { '나_1화.ndc': '---\nformat: ndc\ntitle: 나\nepisode: 1\n---\n', '나_1화_소설.ndc': '---\nformat: ndc\nmedium: novel\n---\n\n민수가 문을 열었다.\n"누구야?"\n' };
  w.__sd = memDir(SD, '나');
  run(`medView = 'webtoon'; prefs.medView = 'webtoon'`);
  await run(`openDirHandle(__sd, '나_1화.ndc')`); await wait(100);
  ok(!$('#med-seed').hidden && $('#b-med-seed').textContent === '소설 글을 뼈대로 가져오기' && $('#b-med-seed2').textContent === '영상 샷 표를 뼈대로 가져오기' && $('#b-med-seed').dataset.tip.startsWith('소설 글을 뼈대로'), '빈 웹툰 판: [소설 글을 뼈대로][영상 샷 표를 뼈대로]');
  $('#b-med-seed').click(); await wait(100);
  ok(run('doc.scenes[0].cuts[0].scene') === '민수가 문을 열었다.' && /누구야/.test(run('doc.scenes[0].cuts[0].dialogue')) && $('#med-seed').hidden, '소설 → 웹툰 뼈대: 문단 = 컷 장면 글, 따옴표 = 대사');
  run(`doc.scenes = [{ heading: '', cuts: [newCut()] }]; render(); renderMed();`);
  $('#b-med-seed2').click(); await wait(100);
  ok($('#prob-dlg').open && $('#prob-dlg').textContent.includes('영상 샷 표가 없어요'), '영상 판이 없으면 가운데 창');
  try { $('#prob-dlg').close(); } catch { $('#prob-dlg').open = false; }
  run(`dirty = false`);
  // 다른 매체로 다시 만들기 → 같은 폴더의 판 파일 (새 폴더는 '다른 작품으로 떼어 내기'로만)
  const RM = { '나도_1화.ndc': EP, '나도_1화_소설.ndc': '---\nformat: ndc\nmedium: novel\n---\n\n옛 소설 글\n' };
  w.__rm = memDir(RM);
  run(`medView = 'webtoon'; prefs.medView = 'webtoon'`);
  await run(`openDirHandle(__rm, '나도_1화.ndc')`); await wait(100);
  run(`window.__asked = []; ask = async m => { window.__asked.push(m); return true; }`);
  await run(`remakeWork('novel', false, '')`); await wait(120);
  ok(RM['나도_1화_소설.ndc'].includes('medium: novel') && RM['나도_1화_소설.ndc'].includes('하루가 골목을 뛴다.') && !RM['나도_1화_소설.ndc'].includes('옛 소설 글') && RM['나도_1화.ndc'] === EP, '같은 폴더의 판 파일로 다시 만듦 (웹툰 파일은 그대로)');
  ok(w.__asked.some(m => m.includes('소설 판')) && Object.keys(RM).some(k => k.startsWith('.nado-backup/') && k.includes('나도_1화_소설')), '이미 있으면 묻고, 덮기 전에 .nado-backup 에 남김');
  ok(run('medView') === 'novel' && run('novelMode()') && !Object.keys(RM).some(k => k.includes('(소설)')), '만든 판으로 바로 (새 폴더를 만들지 않음)');
  // 영상 판 그림 이름: 1화영상_
  run(`medView = 'video'; doc.episode = '1'`);
  ok(run(`allImgs().length === 0 || true`) && run(`(doc.scenes[0].cuts[0].sketch = imgFromBlob(new Blob(['x'], { type: 'image/png' })), allImgs()[0][1])`).startsWith('1화영상_1-1'), '영상 판 그림 이름은 "1화영상_" 로 시작 (웹툰 판 그림과 안 겹침)');
  run(`medView = 'webtoon'; doc.scenes[0].cuts[0].sketch = null`);
  // 키보드 ←→
  $('#med-video').focus(); $('#med-video').dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  ok(w.document.activeElement === $('#med-webtoon'), '←→ 로 판 탭 옮겨 다니기');
  ok(html.includes('@media (pointer:coarse){.med-tabs button,.med-seed button{min-height:44px}}'), '터치 44px');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join(' | '));
  await wait(60); w.close();
}, 400);
