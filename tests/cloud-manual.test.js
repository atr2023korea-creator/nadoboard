// 자동 동기화 없음 (2026-12-03 대표님 결정: 태블릿 소설이 자동 동기화 뒤 사라진 사고. 작가가 [지금 동기화]를 누를 때 한 번만, 모든 프로그램)
// 저장·작품 열기·클라우드 켜기로는 동기화하지 않고, 누른 동기화만 돈다
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const shim = fs.readFileSync(path.join(__dirname, '..', 'tablet', 'web', 'tablet-shim.js'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const NDC = s => ['---', 'format: ndc', 'version: 0.3', 'title: 나도리', 'episode: 1', '---', '', '## 씬 1', '', '### #1-1', '#### 장면', s].join('\n');
function memDir(name, files) {
  const subs = {};
  const fileH = n => ({ kind: 'file', name: n, getFile: async () => new File([files[n]], n), createWritable: async () => { let buf = ''; return { write: async d => { buf += typeof d === 'string' ? d : (d && d.text ? await d.text() : ''); }, close: async () => { files[n] = buf; } }; } });
  return {
    kind: 'directory', name, files,
    async *entries() { for (const n of Object.keys(files)) yield [n, fileH(n)]; for (const n of Object.keys(subs)) yield [n, subs[n]]; },
    getFileHandle: async (n, o) => { if (!(n in files)) { if (o?.create) files[n] = ''; else throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); } return fileH(n); },
    getDirectoryHandle: async (n, o) => { if (!subs[n]) { if (!o?.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); subs[n] = memDir(n, {}); } return subs[n]; },
    removeEntry: async n => { delete files[n]; }, subs,
  };
}
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.File = File; w.Blob = Blob; w.showDirectoryPicker = async () => w.__d; } });
  const w = dom.window, run = s => w.eval(s);
  w.Element.prototype.scrollIntoView = () => { }; w.URL.createObjectURL = () => 'blob:x';
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(200); w.__autoAsk = true;
  const files = { '나도리_1화.ndc': NDC('나도리가 걷는다'), '작품설정.md': '---\nformat: ndc-setting\ntitle: 나도리\n---\n' };
  w.__d = memDir('나도리', files);
  // 클라우드 켜고 로그인한 상태, 동기화 횟수 세기
  run(`nado.token = 't'; const o = cloudStore(); o.on = true; cloudScope(o).works = { 'b:나도리': 'w1' }; cloudKeep(o);
    window.__n = 0; NadoCloud.createClient = () => ({ overview: async () => ({ works: [] }) });
    NadoCloud.syncWork = async () => { window.__n++; return { rev: 1, pushed: 0, pulled: 0, removed: 0, conflicts: [] }; };`);
  await run(`openDirHandle(__d, '나도리_1화.ndc')`);
  run(`doc.scenes[0].cuts[0].scene = '나도리가 뛴다'; touch()`);
  await run('save(false, { quiet: true })');
  run(`document.querySelector('#cloud-on') && (document.querySelector('#cloud-on').checked = true, document.querySelector('#cloud-on').dispatchEvent(new Event('change')))`);
  await wait(4500); // 예전 자동 동기화(열기 0.8초·저장 3초·켜기 0.3초)를 넘게 기다림
  ok(files['나도리_1화.ndc'].includes('나도리가 뛴다') && run('window.__n') === 0, '작품 열기·저장·클라우드 켜기로는 동기화하지 않음 (저장은 디스크에만)');
  await run('cloudSync(true)');
  ok(run('window.__n') === 1, '[지금 동기화]를 누르면 한 번 동기화');
  await wait(800);
  ok(run('window.__n') === 1, '누른 뒤 저절로 또 하지 않음');
  // 태블릿 앱(tablet-shim): 열기·쓰기·인터넷 연결로 따로 맞추지 않음
  ok(!/hooks\.opened = [^\n]*syncNow\(/.test(shim) && !/hooks\.wrote = [\s\S]{0,400}syncNow\(/.test(shim) && !/'online', \(\) => \{[^\n]*syncNow\(/.test(shim), '태블릿 앱도 저절로 동기화하지 않음');
  setTimeout(() => process.exit(), 50);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
