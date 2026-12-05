// 2026-12-05 대표님: "미로 라는 소설작품을 AI로 전체 만드는 중에 거북이날다 소설을 열기를 했거든? 그런데 미로와 다른 프로젝트로 안열리고 미로는 사라져 버리고 거북이날다가 덮어졌어!!!!!!"
// AI가 쓰는 중에 다른 작품을 열어도 AI는 시작한 작품 폴더에만 쓰고, 다른 작품은 새 탭(탭이 없으면 묻기)으로 연다
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const until = async (f, n = 200) => { for (let i = 0; i < n && !f(); i++) await wait(25); return f(); };
let reply = null; const calls = [];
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
const mkWin = () => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.__sample = async (input, o) => { calls.push(input); return reply(input, o); }; x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; } }).window;
const master = t => `---\nformat: ndc-master\nversion: 0.3\ntitle: ${t}\nlang: ko\n---\n\n## 1부\n\n### 1화 · 시작\n- 줄거리: 시작\n\n### 2화 · 끝\n- 줄거리: 끝\n`;
const setting = t => `---\nformat: ndc-setting\ntitle: ${t}\nmedium: novel\n---\n\n## 시놉시스\n${t} 이야기\n\n## 문체\n- 한 회 분량: 7000\n`;
const ep1 = t => `---\nformat: ndc\ntitle: ${t}\nepisode: 1\nmedium: novel\n---\n\n작가가 쓴 1화 글이다.\n`;
(async () => {
  const w = mkWin(), run = s => w.eval(s), $ = s => w.document.querySelector(s);
  await wait(400);
  run('sampleFn = window.__sample; window.__aiRetryMs = 5');
  const miro = memDir(w, '미로', { '_마스터.ndc': master('미로'), '미로_1화.ndc': ep1('미로'), '작품설정.md': setting('미로') });
  const turtle = memDir(w, '거북이날다', { '_마스터.ndc': master('거북이날다'), '거북이날다_1화.ndc': ep1('거북이날다'), '작품설정.md': setting('거북이날다') });
  w.__miro = miro; w.__turtle = turtle; w.__autoAsk = true;
  await run(`openDirHandle(window.__miro, '미로_1화.ndc')`);
  const turtleFiles0 = [...turtle._kids.keys()].sort().join();

  // 1. 탭이 없는 화면(태블릿·휴대폰): AI가 쓰는 중에 열기 → 가운데 창 [기다리기]/[AI 멈추고 열기]
  run(`try { delete dtTop.__nadoHub; } catch { } window.__nadoHub = undefined; 1`);
  let gates = []; reply = (input, o) => new Promise((res, rej) => { gates.push(() => res({ text: '미로의 벽이 움직였다' + '가'.repeat(2900) + '.' })); o?.signal?.addEventListener('abort', () => rej({ code: 'cancelled' })); });
  const job = run(`novelWriteAll(null)`);
  await until(() => gates.length === 1);
  w.__autoAsk = undefined;
  let op = run(`openDirHandle(window.__turtle, '거북이날다_1화.ndc')`); await wait(40);
  const acts = [...w.document.querySelectorAll('#prob-acts button')];
  ok($('#prob-dlg').open && /AI가 「미로」을 쓰는 중이에요/.test($('#prob-h').textContent) && acts.map(b => b.textContent).join('|') === '기다리기|AI 멈추고 열기' && acts.every(b => b.dataset.tip), '탭이 없는 화면: AI가 쓰는 중에 다른 작품을 열면 가운데 창 [기다리기]/[AI 멈추고 열기] (말풍선)');
  acts[0].click(); await op; await wait(20);
  ok(run('dir === window.__miro'), '[기다리기]: 미로 그대로, 거북이날다는 열지 않음');
  // AI 조각 하나를 받아 미로에 저장 (이어 쓰기 기록)
  gates.shift()(); await until(() => gates.length === 1);
  const m2a = miro._kids.get('미로_2화_소설.ndc')?.data || miro._kids.get('미로_2화.ndc')?.data || '';
  ok(/미로의 벽이 움직였다/.test(m2a), '첫 조각은 미로 폴더의 2화에 저장');

  // 2. 어떤 길로든 같은 창의 작품이 바뀌면(열기를 우회한 경우까지) AI는 다른 폴더에 절대 쓰지 않고 멈춤
  run(`dir = window.__turtle; 1`);
  gates.shift()(); await job; await wait(60);
  ok([...turtle._kids.keys()].sort().join() === turtleFiles0 && !turtle._kids.has('.nado-backup'), '거북이날다 폴더에는 아무것도 쓰지 않음 (' + [...turtle._kids.keys()].join(',') + ')');
  ok($('#prob-dlg').open && /「미로」의 AI 쓰기를 멈췄어요/.test($('#prob-h').textContent) && /이어서 쓰기/.test($('#prob-why').textContent), '멈췄다고 가운데 창으로, [AI 작품 전체 이어서 쓰기] 안내');
  ok(run(`JSON.parse(localStorage.getItem('nadoboard-ai-partial') || '{}')['b:미로'] || []`).some(x => /미로_2화/.test(x)), '미로 2화는 이어 쓰기 기록이 미로 이름으로 남음 (다시 열면 그 화부터)');
  ok(!run(`(JSON.parse(localStorage.getItem('nadoboard-ai-partial') || '{}')['b:거북이날다'] || []).length`), '거북이날다에는 이어 쓰기 기록이 생기지 않음');
  $('#prob-close').click();

  // 3. 다시 미로를 열고 [AI 작품 전체 이어서 쓰기] → 2화부터, 미로 폴더에만
  run(`dir = null; 1`); w.__autoAsk = true;
  await run(`openDirHandle(window.__miro, '미로_1화.ndc')`);
  calls.length = 0; reply = async () => ({ text: '이어 쓴 미로' + '나'.repeat(2900) + '.' });
  await run(`novelWriteAll(null)`); await wait(60);
  const m2b = miro._kids.get('미로_2화_소설.ndc')?.data || miro._kids.get('미로_2화.ndc')?.data || '';
  ok(/미로의 벽이 움직였다/.test(m2b) && /이어 쓴 미로/.test(m2b) && /이 화에 이미 쓴 글/.test(calls[0] || ''), '이어서 쓰기: 이미 쓴 조각은 그대로 두고 그 뒤부터 이어 씀');
  ok([...turtle._kids.keys()].sort().join() === turtleFiles0, '거북이날다 폴더는 끝까지 그대로');

  // 4. 탭이 있는 PC: AI가 쓰는 중에 열기·최근 작품 → 새 탭에서, 미로는 원래 탭에 그대로
  const opened = [];
  run(`window.__nadoHub = { slots: [], active: 0 }; 1`);
  w.__fakeTab = { closeHome() { }, toast() { }, openDirHandle: async (d, f) => { opened.push([d.name, f]); }, homeOpenRow: async r => { opened.push(['home', r.k]); } };
  run(`dtNew = async () => window.__fakeTab; 1`);
  gates = []; reply = (input, o) => new Promise((res, rej) => { gates.push(() => res({ text: '또 미로' + '다'.repeat(100) + '.' })); o?.signal?.addEventListener('abort', () => rej({ code: 'cancelled' })); });
  run(`localStorage.removeItem('nadoboard-ai-partial'); 1`);
  miro._kids.delete('미로_2화_소설.ndc'); miro._kids.delete('미로_2화.ndc');
  const job2 = run(`novelWriteAll(null)`); await until(() => gates.length === 1);
  await run(`openDirHandle(window.__turtle, '거북이날다_1화.ndc')`);
  await run(`homeOpenRow({ k: '거북이날다' })`);
  ok(opened.length === 2 && opened[0][0] === '거북이날다' && opened[1][1] === '거북이날다' && run('dir === window.__miro'), 'PC: AI가 쓰는 중에 열기·최근 작품은 새 탭에서 열고, 미로는 지금 탭에 그대로 (' + JSON.stringify(opened) + ')');
  reply = async () => ({ text: '또 미로' + '다'.repeat(2900) + '.' }); gates.shift()(); await job2; await wait(40);
  ok(/또 미로/.test(miro._kids.get('미로_2화_소설.ndc')?.data || miro._kids.get('미로_2화.ndc')?.data || '') && [...turtle._kids.keys()].sort().join() === turtleFiles0, 'AI는 미로에 끝까지 씀, 거북이날다는 그대로');
  ok(['aib.h', 'aib.why', 'btn.aibWait', 'tip.aibWait', 'btn.aibStop', 'tip.aibStop', 'aib.newTab', 'aib.movedH', 'aib.moved', 'tip.pickCancel'].every(k => run(`!!I18N.ko['${k}'] && !!I18N.en['${k}']`)), '새 문구 한국어·영어 짝');
  process.exit();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exit(1); });
