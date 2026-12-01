// 새 빈 폴더로 [이 컴퓨터로 받기]: 다른 폴더의 맞춘 기록을 쓰지 않아 클라우드 파일을 "지움"으로 올리지 않고, 다 받는다 (2026-12-01 사고)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
function memDir(name, files) {
  const subs = {};
  const fileH = n => ({ kind: 'file', name: n, getFile: async () => new File([files[n]], n), createWritable: async () => { let buf = []; return { write: async d => { buf.push(typeof d === 'string' ? Buffer.from(d) : Buffer.from(d.buffer ? d : await d.arrayBuffer())); }, close: async () => { files[n] = Buffer.concat(buf).toString(); } }; } });
  return {
    kind: 'directory', name, files,
    async *entries() { for (const n of Object.keys(files)) yield [n, fileH(n)]; for (const n of Object.keys(subs)) yield [n, subs[n]]; },
    getFileHandle: async (n, o) => { if (!(n in files)) { if (o?.create) files[n] = ''; else throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); } return fileH(n); },
    getDirectoryHandle: async (n, o) => { if (!subs[n]) { if (!o?.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); subs[n] = memDir(n, {}); } return subs[n]; },
    removeEntry: async n => { delete files[n]; }, subs,
  };
}
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.File = File; w.Blob = Blob; w.showDirectoryPicker = async () => w.__pick; Object.defineProperty(w, 'crypto', { value: globalThis.crypto }); w.TextEncoder = TextEncoder; } });
  const w = dom.window, run = s => w.eval(s);
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.Element.prototype.scrollIntoView = () => { };
  await wait(200); w.__autoAsk = true;
  const NDC = '---\nformat: ndc\ntitle: 거북이날다\nepisode: 1\n---\n\n## 씬 1\n\n### #1-1\n#### 장면\n옥상\n';
  // 서버: 파일 2개 (판 5)
  const enc = s => new TextEncoder().encode(s);
  const sha = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
  const server = { '거북이날다_1화.ndc': NDC, '작품설정.md': '---\ntitle: 거북이날다\n---\n' };
  const man = {}; for (const [p, s] of Object.entries(server)) man[p] = { h: await sha(enc(s)) };
  const byHash = {}; for (const [p, s] of Object.entries(server)) byHash[man[p].h] = enc(s);
  const commits = [];
  w.__client = {
    missing: async () => ({ missing: [] }), put: async () => ({}),
    commit: async (wid, rev, changes) => { commits.push(changes); return { files: man, rev: 6, conflicts: [] }; },
    manifest: async () => ({ files: man, rev: 5 }),
    file: async (wid, h) => byHash[h],
    overview: async () => ({ works: [] }),
  };
  run(`nado.token = 't'; NadoCloud.createClient = () => window.__client;`);
  // 이 PC는 같은 작품을 다른 폴더(나도작품)로 이미 맞춘 적이 있음 — 옛 기록(폴더 표시 없음)
  run(`{ const o = cloudStore(); o.on = true; const sc = cloudScope(o); sc.works = { 'b:나도작품': 'w1' }; sc.state = { w1: { work: 'w1', rev: 5, files: ${JSON.stringify(Object.fromEntries(Object.entries(man).map(([p, f]) => [p, f.h])))}, remote: {} } }; cloudKeep(o); }`);
  const files = {}; w.__pick = memDir('새 폴더', files);
  await run(`cloudReceive({ id: 'w1', name: '거북이날다', rating: '' })`); await wait(150);
  ok(!commits.some(c => c.some(x => x.h === null)), '빈 새 폴더로 받을 때 클라우드에 "지움"을 올리지 않음');
  ok(files['거북이날다_1화.ndc'] === NDC && '작품설정.md' in files, '클라우드 파일을 모두 받음');
  ok(run(`cloudScope(cloudStore()).state.w1.folder`) === 'b:새 폴더', '맞춘 기록에 어느 폴더인지 적음');
  // 다른 폴더의 기록이면 쓰지 않음 (원래 폴더로 돌아가도 새 폴더 기록으로 지우지 않음)
  const a = run(`folderAdapter({ name: '나도작품', async *entries() { yield ['x.ndc', { kind: 'file' }]; } }, 'w1')`);
  ok(await a.loadState() === null, '다른 폴더의 맞춘 기록은 쓰지 않음');
  // 같은 폴더인데 비어 있으면 처음부터 받기 (비었다고 다 지우지 않음)
  const empty = run(`folderAdapter({ name: '새 폴더', async *entries() { } }, 'w1')`);
  ok(await empty.loadState() === null, '같은 폴더라도 텅 비어 있으면 "다 지움"이 아니라 처음부터 받기');
  setTimeout(() => process.exit(), 50);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
