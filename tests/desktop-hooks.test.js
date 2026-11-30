// 데스크톱판(desktop/)이 쓰는 편집기 이음새: 특정 화 열기, 저장하고 닫기, .ndc 끌어다 놓기, 바깥 변경 다시 읽기, 설정 줄
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const NDC = n => ['---', 'format: ndc', 'version: 0.2', 'title: 시험', `episode: ${n}`, '---', '', '## 씬 1', '', '### #1-1', '#### 장면', `${n}화 장면`].join('\n');

// 메모리 폴더 핸들 (File System Access 흉내)
function memDir(name, files) {
  const fileH = n => ({ kind: 'file', name: n, getFile: async () => new File([files[n]], n), createWritable: async () => { let buf = ''; return { write: async d => { buf += typeof d === 'string' ? d : await d.text(); }, close: async () => { files[n] = buf; } }; } });
  return {
    kind: 'directory', name,
    async *entries() { for (const n of Object.keys(files)) yield [n, fileH(n)]; },
    getFileHandle: async (n, o) => { if (!(n in files)) { if (o?.create) files[n] = ''; else throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); } return fileH(n); },
    getDirectoryHandle: async () => memDir('assets', {}),
  };
}
function page(desktop) {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { if (desktop) { w.nadoDesktop = desktop; w.showDirectoryPicker = async () => w.__d; } w.File = globalThis.File; w.Blob = globalThis.Blob; } });
  const w = dom.window;
  w.Element.prototype.scrollIntoView = () => { };
  w.URL.createObjectURL = () => 'blob:x';
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  return { w, $: s => w.document.querySelector(s), run: s => w.eval(s) };
}

(async () => {
  const dropped = [], saver = [];
  const desk = { version: '0.1.0', platform: 'win32', openDropped: f => dropped.push(f.name), setSaver: fn => saver.push(fn), showFolder: n => desk.shown = n };
  const A = page(desk), { w, $, run } = A;
  await wait(200);
  w.__autoAsk = true;
  ok(saver.length === 1 && typeof w.nadoSaveNow === 'function', '저장 함수를 데스크톱판에 알려 줌 (저장하고 닫기)');
  const files = { '나도_1화.ndc': NDC(1), '나도_2화.ndc': NDC(2) };
  w.__d = memDir('나도작품', files);
  ok(await run(`nadoOpenDir(__d, '나도_2화.ndc')`) === true && run('fileName') === '나도_2화.ndc' && run('doc.scenes[0].cuts[0].scene') === '2화 장면' && !$('#picker').open, '특정 화 바로 열기 (고르기 창 없이)');
  run(`doc.scenes[0].cuts[0].scene = '고친 장면'; touch();`);
  ok(run('nadoIsDirty()') === true, '저장 안 한 내용 알기');
  ok(await run('nadoSaveNow()') === true && files['나도_2화.ndc'].includes('고친 장면') && run('nadoIsDirty()') === false, '저장하고 닫기용 저장 (폴더에 씀)');
  // 바깥 변경
  files['나도_2화.ndc'] = NDC(2).replace('2화 장면', '커넥터가 고친 장면');
  ok(await run(`nadoExternalChange(['나도_9화.ndc'])`) === false, '다른 화가 바뀐 건 묻지 않음');
  ok(await run(`nadoExternalChange(['나도_2화.ndc'])`) === true && run('doc.scenes[0].cuts[0].scene') === '커넥터가 고친 장면', '지금 화가 바뀌면 물어보고 다시 읽음');
  // 끌어다 놓기
  const ev = new w.Event('drop', { bubbles: true, cancelable: true }); ev.dataTransfer = { files: [new File(['x'], '나도_3화.ndc')] };
  w.document.dispatchEvent(ev);
  ok(dropped[0] === '나도_3화.ndc', '.ndc를 끌어다 놓으면 데스크톱판에 넘김');
  // 설정 줄
  $('#b-prefs').click();
  ok(!$('#desk-box').hidden && $('#desk-ver').textContent === '버전 0.1.0 · win32' && $('#desk-folder').dataset.tip.startsWith('작품 폴더 보기\n'), '설정에 데스크톱판 버전과 [작품 폴더 보기] (말풍선)');
  $('#desk-folder').click();
  ok(desk.shown === '나도작품', '작품 폴더 보기');

  // 웹판: 그대로
  const B = page(null);
  await wait(200);
  B.$('#b-prefs').click();
  ok(B.$('#desk-box').hidden, '웹판에서는 데스크톱판 줄을 숨김');
  const ev2 = new B.w.Event('drop', { bubbles: true, cancelable: true }); ev2.dataTransfer = { files: [new File(['x'], 'a.ndc')] };
  B.w.document.dispatchEvent(ev2);
  ok(B.$('#toast').textContent.length > 0, '웹판에서 .ndc를 놓으면 예전처럼 안내');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
