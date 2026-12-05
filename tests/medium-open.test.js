// 2026-12-05 대표님: "소설 거북이 날다를 시놉시스와 목차까지 새로 만들어서 저장했거든? 그런데 열기로 여니까 웹툰으로 되어 있는데 확인해봐"
// 작품설정이 소설인 작품은 (마지막에 웹툰을 보고 있었어도) 소설로 연다. 예전 웹툰 대본 화는 웹툰 판으로 그대로, 소설 판은 빈 채로.
// 열기 창의 매체 라벨과 실제로 열리는 판이 같아야 한다.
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
// 대표님 작품 폴더와 같은 모양 (작품설정 medium: novel, 새 목차, 예전에 만든 웹툰 대본 1화 · 소설 판 없음)
const setting = `---\nformat: ndc-setting\nversion: 0.2\ntitle: 거북이날다\nlang: ko\nmedium: novel\n---\n\n## 시놉시스\n하늘을 날고 싶은 거북이 이야기\n`;
const master = `---\nformat: ndc-master\nversion: 0.3\ntitle: 거북이날다\nlang: ko\n---\n\n## 1부\n\n### 1화 · 바다를 떠나다\n- 줄거리: 거북이가 집을 나선다\n\n### 2화 · 산 아래\n- 줄거리: 산을 만난다\n`;
const webtoonEp = `---\nformat: ndc\nversion: 0.2\ntitle: 거북이날다\nepisode: 1\nsetting: 작품설정.md\nlang: ko\n---\n\n## 씬 1 · 반지하 방\n\n### #1-1\n- 장면: 어두운 방\n- 대사: 거북이: 나갈 거야\n`;
const legacyNovel = `---\nformat: ndc\ntitle: 옛소설\nepisode: 1\nmedium: novel\n---\n\n작가가 쓴 1화 글이다.\n`;
(async () => {
  const w = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; } }).window;
  const run = s => w.eval(s), $ = s => w.document.querySelector(s);
  await wait(400);
  w.__autoAsk = true;
  const turtle = memDir(w, '거북이날다 (소설)', { '작품설정.md': setting, '_마스터.ndc': master, '거북이날다_1화.ndc': webtoonEp });
  const other = memDir(w, '웹툰작품', { '웹툰작품_1화.ndc': webtoonEp.replace(/거북이날다/g, '웹툰작품') });
  w.__t = turtle; w.__o = other;
  // 마지막에 웹툰을 보던 채로 (프로그램 전체 판 = 웹툰)
  await run(`openDirHandle(window.__o, '웹툰작품_1화.ndc')`);
  ok(run('medView') === 'webtoon', '먼저 웹툰 작품을 웹툰으로 봄');
  // 데스크톱 최근 작품처럼 화 이름을 주고 열기
  await run(`openDirHandle(window.__t, '거북이날다_1화.ndc')`); await wait(30);
  ok(run('medView') === 'novel' && run('novelMode()'), '소설 작품(작품설정 medium: novel)은 소설로 열림 (지금 판: ' + run('medView') + ')');
  ok(run(`doc.scenes.every(s => !(s.prose || '').trim())`) && run(`!doc.scenes.some(s => s.cuts.some(c => c.dialogue))`), '소설 판(_소설.ndc)은 아직 없으니 빈 글로 (웹툰 대사가 섞이지 않음)');
  // 저장하면 소설 판에만 쓰고 웹툰 대본은 그대로
  run(`doc.scenes[0].prose = '거북이는 바다를 떠났다.'; dirty = true; canFolder = () => true; 1`);
  await run(`save()`); await wait(30);
  ok(/거북이는 바다를 떠났다/.test(turtle._kids.get('거북이날다_1화_소설.ndc')?.data || '') && turtle._kids.get('거북이날다_1화.ndc').data === webtoonEp, '저장: 소설 판 파일(거북이날다_1화_소설.ndc)에 쓰고 웹툰 대본은 그대로');
  // 열기 창: 화를 고를 때 라벨과 열리는 판이 같게
  turtle._kids.set('거북이날다_2화.ndc', { kind: 'file', name: '거북이날다_2화.ndc', data: webtoonEp.replace('episode: 1', 'episode: 2') });
  await run(`openDirHandle(window.__o, '웹툰작품_1화.ndc')`);
  const rows = await run(`(async () => { const n = [], tl = []; for await (const [k, h] of window.__t.entries()) if (h.kind === 'file') { if (isEpFile(k)) n.push(k); else if (MED_TAIL_RE.test(k)) tl.push(k); } return JSON.stringify(await epRows(window.__t, n, tl, '', 'novel')); })()`);
  const r = JSON.parse(rows), r2 = r.find(x => /2화/.test(x.n)), r1 = r.find(x => /1화/.test(x.n));
  ok(r2.vers[0].v === 'novel' && r2.vers[0].open === 'novel' && r2.vers.some(x => x.v === 'webtoon' && x.open === 'webtoon'), '열기 창: 소설 판이 없는 화도 첫 라벨 [소설] → 소설로 열림, [웹툰] 라벨은 웹툰 대본');
  ok(r1.vers[0].v === 'novel' && r1.vers.every(x => x.v === x.open), '열기 창: 소설 판이 있는 화도 첫 라벨 [소설], 라벨마다 그 판으로 열림 (' + JSON.stringify(r1.vers) + ')');
  // 화 이름 없이 열기 → 고르기 창 → 첫 줄(라벨 소설)을 누르면 소설
  run(`localStorage.removeItem('nadoboard-work-pos'); 1`); // 지난 자리 기록이 없을 때 (처음 여는 컴퓨터)
  const op = run(`openDirHandle(window.__t, '')`); await wait(60);
  const first = $('#picker-list .pk-open'), grp = $('#picker-list .pk-group');
  ok($('#picker').open && grp && /소설/.test(grp.textContent), '고르기 창 묶음 라벨: 소설');
  first.click(); await op; await wait(30);
  ok(run('medView') === 'novel' && run('novelMode()'), '고르기 창에서 [소설] 줄을 누르면 소설로 열림');
  // 예전 소설 작품(화 파일 자체가 소설 글): 글이 빈 소설 판에 가려지지 않음
  const old = memDir(w, '옛소설', { '작품설정.md': setting.replace(/거북이날다/g, '옛소설'), '옛소설_1화.ndc': legacyNovel });
  w.__old = old;
  await run(`openDirHandle(window.__o, '웹툰작품_1화.ndc')`);
  await run(`openDirHandle(window.__old, '옛소설_1화.ndc')`); await wait(30);
  ok(run('novelMode()') && /작가가 쓴 1화 글이다/.test(run(`novelBody()`)), '예전 소설 작품: 화 파일의 글이 그대로 소설로 보임');
  // 웹툰 작품은 웹툰으로
  await run(`openDirHandle(window.__t, '거북이날다_1화.ndc')`);
  const wt = memDir(w, '웹툰2', { '작품설정.md': setting.replace('medium: novel', 'medium: webtoon').replace(/거북이날다/g, '웹툰2'), '웹툰2_1화.ndc': webtoonEp });
  w.__wt = wt; await run(`openDirHandle(window.__wt, '웹툰2_1화.ndc')`);
  ok(run('medView') === 'webtoon' && !run('novelMode()'), '웹툰 작품은 (소설을 보던 채로 열어도) 웹툰으로');
  process.exit();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exit(1); });
