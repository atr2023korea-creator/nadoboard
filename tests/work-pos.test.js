// 2026-12-05 대표님: "일주일에 한 화씩만 나도컷에 연재하는 유저 … 몇일 뒤에 켰을 때 나도보드 홈화면에서 최근연 작품의 폴더를 골랐을 때 연재된 작품의 마지막 부분이 열리는 건가? 아니라면 그렇게 되도록 해줘."
// 작품별로 마지막 화·판·탭·스크롤을 기억하고 최근 작품으로 열면 그 자리로, "나도컷 N화까지 연재 · M화 쓰는 중" 한 줄
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
function memDir(w, name, files = {}) {
  const kids = new Map();
  const h = {
    kind: 'directory', name, _kids: kids,
    async getDirectoryHandle(n, o = {}) { if (!kids.has(n)) { if (!o.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); kids.set(n, memDir(w, n)); } return kids.get(n); },
    async getFileHandle(n, o = {}) {
      if (!kids.has(n)) { if (!o.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); kids.set(n, { kind: 'file', name: n, data: '' }); }
      const f = kids.get(n);
      return { kind: 'file', name: n, async getFile() { const x = new w.File([f.data], n); x.text = async () => f.data; return x; }, async createWritable() { let buf = ''; return { async write(x) { buf += typeof x === 'string' ? x : await x.text(); }, async close() { f.data = buf; } }; } };
    },
    async *entries() { for (const [n, v] of kids) yield [n, v.kind === 'directory' ? v : { kind: 'file', name: n }]; },
    async removeEntry(n) { kids.delete(n); },
  };
  for (const [n, d] of Object.entries(files)) kids.set(n, { kind: 'file', name: n, data: d });
  return h;
}
const master = `---\nformat: ndc-master\nversion: 0.3\ntitle: 연재\nlang: ko\n---\n\n## 1부\n\n### 1화 · 시작\n- 줄거리: 시작\n\n### 2화 · 중간\n- 줄거리: 중간\n\n### 3화 · 끝\n- 줄거리: 끝\n`;
const ep = n => `---\nformat: ndc\ntitle: 연재\nepisode: ${n}\n---\n\n## 씬 1\n\n### 컷 1\n- 대사: ${n}화 대사\n`;
(async () => {
  const w = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; } }).window;
  const run = s => w.eval(s);
  await wait(400);
  const a = memDir(w, '연재', { '_마스터.ndc': master, '연재_1화.ndc': ep(1), '연재_2화.ndc': ep(2), '연재_3화.ndc': ep(3) });
  const b = memDir(w, '딴작품', { '딴작품_1화.ndc': ep(1) });
  w.__a = a; w.__b = b; w.__autoAsk = true;
  await run(`openDirHandle(window.__a, '연재_1화.ndc')`);
  await run(`openDirHandle(window.__a, '연재_2화.ndc')`); // 같은 작품 안에서 2화로
  run(`showTab('chars'); 1`); await wait(20);
  run(`(() => { const m = document.querySelector('body>.layout>main'); Object.defineProperty(m, 'scrollTop', { get() { return this._st || 0; }, set(v) { this._st = v; }, configurable: true }); m.scrollTop = 777; workPosSave(); })()`);
  // 나도컷에 1화 올린 것으로 (실제 올리기 대신 성공 뒤 기록만)
  run(`workPosSave({ pub: { n: 1, at: Date.now() } }); 1`);
  const pos = run(`JSON.parse(localStorage.getItem('nadoboard-work-pos'))['연재']`);
  ok(pos.file === '연재_2화.ndc' && pos.tab === 'chars' && pos.top === 777 && pos.pub.n === 1, '작품별로 마지막 화·탭·스크롤·연재 화를 기억 (' + JSON.stringify(pos) + ')');
  // 다른 작품을 열었다가 (며칠 뒤) 최근 작품 기록이 1화를 가리켜도 마지막 자리로
  await run(`openDirHandle(window.__b, '딴작품_1화.ndc')`);
  ok(run(`dir === window.__b && curTab`) !== false, '다른 작품 열림');
  run(`document.querySelector('body>.layout>main').scrollTop = 0; 1`);
  await run(`openDirHandle(window.__a, '연재_1화.ndc', { resume: true })`); await wait(150);
  ok(run(`fileName`) === '연재_2화.ndc', '최근 작품으로 열면 기억한 2화가 열림 (홈 기록은 1화였어도)');
  ok(run(`curTab`) === 'chars', '마지막 탭(캐릭터)으로');
  ok(run(`document.querySelector('body>.layout>main').scrollTop`) === 777, '마지막 스크롤 자리로');
  const tx = run(`document.querySelector('#toast').textContent`);
  ok(/나도컷 1화까지 연재 · 2화 쓰는 중/.test(tx), '한 줄: ' + tx);
  // 열기 창에서 화를 직접 고르면(resume 없음) 고른 화
  await run(`openDirHandle(window.__b, '딴작품_1화.ndc')`);
  await run(`openDirHandle(window.__a, '연재_3화.ndc')`);
  ok(run(`fileName`) === '연재_3화.ndc', '화를 직접 골라 열면 고른 화 그대로');
  ok(['wp.pub', 'wp.writing', 'wp.at', 'wp.opened'].every(k => run(`!!I18N.ko['${k}'] && !!I18N.en['${k}']`)), '새 문구 한국어·영어 짝');
  process.exit();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exit(1); });
