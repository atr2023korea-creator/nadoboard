// 나도보드 [보기 → 웹툰뷰어로 보기]: viewer.html 을 창 안에 띄우고 지금 연 작품(폴더·저장 안 한 이 화)을 넘긴다
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8');
const vhtml = fs.readFileSync(path.join(ROOT, 'viewer.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const NDC = (n, s) => ['---', 'format: ndc', 'version: 0.3', 'title: 나도', `episode: ${n}`, '---', '', '## 씬 1', '', '### #1-1', '#### 장면', s].join('\n');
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
  const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  // 뷰어는 따로 띄우고, 창 안 iframe 이 그 뷰어를 보여 주는 것처럼 꾸민다
  const vdom = new JSDOM(vhtml, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/viewer.html?embed=1', beforeParse(v) { v.File = File; v.Blob = Blob; v.URL.createObjectURL = () => 'blob:x'; v.URL.revokeObjectURL = () => { }; } });
  const vw = vdom.window; vw.Element.prototype.scrollIntoView = () => { }; vw.scrollTo = () => { };
  vw.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  await wait(200);
  const fr = $('#wv-frame'); let src = '';
  Object.defineProperty(fr, 'contentWindow', { get: () => (src.startsWith('viewer.html') ? vw : null) });
  Object.defineProperty(fr, 'src', { get: () => src, set: v => { src = v; setTimeout(() => fr.onload?.(), 5); } });
  w.__autoAsk = true;

  // 1. 메뉴: 보기 메뉴 안, 말풍선, ko/en
  const b = $('#v-webtoon');
  ok(b && b.closest('#m-view') && b.dataset.tip?.startsWith('웹툰뷰어로 보기\n') && b.textContent.includes('웹툰뷰어로 보기'), "보기 메뉴에 [웹툰뷰어로 보기] (말풍선)");
  ok(vw.document.documentElement.classList.contains('embed') && /html\.embed #b-open\{display:none\}/.test(vhtml), '창 안 뷰어는 [열기] 단추를 숨김');

  // 2. 폴더가 열린 작품: 다른 화·그림까지, 저장 안 한 이 화는 지금 글로
  const files = { '나도_1화.ndc': NDC(1, '첫 화 장면'), '나도_2화.ndc': NDC(2, '디스크의 2화'), 'assets': '' };
  delete files.assets;
  w.__d = memDir('나도', files);
  await run(`openDirHandle(__d, '나도_2화.ndc')`); await wait();
  run(`doc.scenes[0].cuts[0].scene = '저장 안 한 2화'; dirty = true;`);
  // 저장 안 한 고침이 있으면 먼저 저장할지 묻고, [취소]면 열지 않음 (뷰어가 디스크와 다른 글을 원본으로 알고 백업·덮어쓰기 하지 않게)
  w.__autoAsk = false; run(`window.__ask0 = ask; ask = async () => false`);
  b.click(); await wait(150);
  ok(!$('#wv-dlg').open && run('dirty') && files['나도_2화.ndc'].includes('디스크의 2화'), '저장 안 한 고침 → 먼저 저장할지 묻고, [취소]면 뷰어를 열지 않음');
  run(`ask = window.__ask0`); w.__autoAsk = true;
  w.showDirectoryPicker = async () => w.__d; // 폴더에 저장할 수 있는 브라우저
  b.click(); await wait(150);
  ok(!run('dirty') && files['나도_2화.ndc'].includes('저장 안 한 2화'), '[확인]이면 먼저 저장하고 연다');
  ok($('#wv-dlg').open && w.document.activeElement === $('#wv-h'), '웹툰뷰어 창이 열리고, 첫 포커스는 제목');
  ok(vw.eval('work') && vw.eval('work').eps.length === 2 && vw.eval('work').dir === w.__d, '작품 폴더째 넘김 (화 2개, 뷰어에서 저장할 폴더도)');
  ok(vw.eval('cur') === 1, '지금 편집 중인 2화부터 보여 줌');
  ok(vw.eval('work.eps[1].text').includes('저장 안 한 2화'), '저장 안 한 이 화는 편집기의 지금 글로');

  // 3. 닫기: 뷰어에서 고친 게 남아 있으면 묻기 (Esc 도 같음)
  vw.eval(`work.eps[0].dirty = true`);
  w.__autoAsk = false; run(`window.__askRes = false`);
  const askOrig = run('ask'); run(`ask = async () => false`);
  $('#wv-dlg').dispatchEvent(new w.Event('cancel', { cancelable: true })); await wait();
  ok($('#wv-dlg').open, '뷰어에 저장 안 한 고침이 있으면 닫기 전에 묻고, [취소]면 그대로');
  run(`ask = async () => true`);
  $('#wv-dlg .dlg-x').click(); await wait();
  ok(!$('#wv-dlg').open && src === 'about:blank', '[확인]이면 닫고 뷰어를 비움');
  w.ask = askOrig; w.__autoAsk = true;

  // 4. 뷰어에서 저장했으면 편집기가 그 화를 다시 읽음 (편집기에 저장 안 한 고침이 없을 때)
  run(`dirty = false`);
  b.click(); await wait(150);
  vw.eval(`work.eps[1].orig = 'saved'`); files['나도_2화.ndc'] = NDC(2, '뷰어에서 저장');
  $('#wv-dlg .dlg-x').click(); await wait(100);
  ok(run('doc.scenes[0].cuts[0].scene') === '뷰어에서 저장', '뷰어에서 저장하면 닫을 때 이 화를 다시 읽음');

  // 5. 폴더 없이 새로 쓴 화: 이 화만 넘김
  run(`dir = null; fileName = ''; doc = { ...newDoc(), title: '새 작품' }; doc.scenes[0].cuts[0].scene = '새 컷'; render();`);
  b.click(); await wait(150);
  ok(vw.eval('work').eps.length === 1 && vw.eval('work').dir === null && vw.eval('work.eps[0].text').includes('새 컷'), '폴더가 없으면 지금 화만 (저장 폴더 없음)');
  $('#wv-dlg .dlg-x').click(); await wait();

  // 6. 데스크톱판: 앱 안 주소로 뷰어를 내주고, 설치판에 함께 담음
  const main = fs.readFileSync(path.join(ROOT, 'desktop', 'main.js'), 'utf8'), pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop', 'package.json'), 'utf8')), prep = fs.readFileSync(path.join(ROOT, 'desktop', 'tools', 'prepare.js'), 'utf8');
  ok(main.includes("u.pathname === '/viewer.html'") && pkg.build.files.includes('editor/viewer.html') && prep.includes("'viewer.html'"), '데스크톱판: nado://app/viewer.html 로 내주고, 설치판에 담음');

  // 7. 영어
  run(`prefs.lang = 'en'; applyStatic();`);
  ok(b.textContent.includes('View in webtoon viewer') && b.dataset.tip.startsWith('View in webtoon viewer\n') && $('#wv-h').textContent === 'Webtoon viewer', '영어판');
  const ko = Object.keys(run('I18N.ko')).filter(k => /^(view\.webtoon|tip\.view\.webtoon|wv\.)/.test(k)), en = Object.keys(run('I18N.en')).filter(k => /^(view\.webtoon|tip\.view\.webtoon|wv\.)/.test(k));
  ok(ko.length === 9 && ko.join() === en.join(), '번역 짝 (ko/en 9개씩)');
  setTimeout(() => process.exit(), 50);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
