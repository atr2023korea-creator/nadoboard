// 클라우드 [올리기]·[내려받기]와 빈 콘티 경고 (2026-12-02 대표님: "빈 나도콘티를 내용이 있는 클라우드 콘티에 동기화하려 하면 강력하게 물어보고",
// 클라우드 창 크게, 미리보기 칸에 클라우드 폴더 나무, 동기화 말고 올리기·내려받기, '맞추기' 대신 '동기화')
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const NadoCloud = require('../cloud/client.js');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const enc = s => new TextEncoder().encode(s);
const sha = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
const BIG = '---\nformat: ndc\ntitle: 거북이날다\nepisode: 1\n---\n\n' + Array.from({ length: 40 }, (_, i) => `### #1-${i + 1}\n#### 장면\n거북이가 하늘을 나는 장면 ${i + 1}\n`).join('\n');
const EMPTY = '---\nformat: ndc\ntitle: 거북이날다\nepisode: 1\n---\n';
// 흉내 서버: 바뀐 것을 그대로 받아 판을 올린다 (충돌 처리는 cloud.test.js 가 따로 봄)
function fakeServer(init) {
  const S = { rev: 1, files: {}, blobs: {}, commits: [] };
  const api = {
    S,
    async seed() { for (const [p, s] of Object.entries(init)) { const b = enc(s), h = await sha(b); S.blobs[h] = b; S.files[p] = { h, n: b.length }; } },
    missing: async hs => ({ missing: hs.filter(h => !S.blobs[h]) }),
    put: async (h, b) => { S.blobs[h] = b; return {}; },
    commit: async (id, base, changes) => {
      S.commits.push({ base, changes });
      for (const c of changes) { if (c.h) S.files[c.path] = { h: c.h, n: S.blobs[c.h].length }; else delete S.files[c.path]; }
      S.rev++; return { rev: S.rev, conflicts: [], files: { ...S.files } };
    },
    manifest: async (id, since) => since === S.rev ? { rev: S.rev, same: true } : { rev: S.rev, files: { ...S.files } },
    file: async (id, h) => S.blobs[h],
  };
  return api;
}
(async () => {
  /* ---------- 1. 모듈 (cloud/client.js) ---------- */
  const r1 = NadoCloud.emptyRisk({ 'a_1화.ndc': 90, '작품설정.md': 20 }, { 'a_1화.ndc': 4000, '작품설정.md': 300, 'assets/a.png': 9e5 });
  ok(r1.risky && r1.localText === 110 && r1.cloudText === 4300, '빈 콘티 위험: 이 폴더 글이 클라우드 글의 절반보다 적으면 위험');
  ok(!NadoCloud.emptyRisk({ 'a_1화.ndc': 3900 }, { 'a_1화.ndc': 4000 }).risky && !NadoCloud.emptyRisk({ 'a.ndc': 10 }, { 'a.ndc': 300 }).risky, '비슷하거나 클라우드가 거의 비었으면 위험 아님');

  // 내려받기: 이 폴더를 클라우드 모습으로 (다른 파일은 백업 뒤 바꿈, 이 폴더에만 있는 파일은 그대로), 올리지 않음
  let srv = fakeServer({ '거북이날다_1화.ndc': BIG, '작품설정.md': 'title: 거북이날다\n' }); await srv.seed();
  let folder = NadoCloud.createMemoryFolder({ '거북이날다_1화.ndc': EMPTY, '메모.md': '내 메모' });
  let r = await NadoCloud.syncWork(srv, 'w1', folder, { mode: 'down' });
  ok(!srv.S.commits.length && folder.text('거북이날다_1화.ndc') === BIG && folder.text('작품설정.md') === 'title: 거북이날다\n' && r.pulled === 2, '내려받기: 아무것도 올리지 않고 클라우드 것을 받음');
  ok(folder.backups.some(b => b.path === '거북이날다_1화.ndc') && folder.text('메모.md') === '내 메모', '내려받기: 바뀌는 파일은 백업, 이 폴더에만 있는 파일은 그대로');

  // 올리기: 클라우드를 이 폴더 모습으로 (기록과 상관없이 지금 클라우드 기준, 클라우드에만 있던 파일은 빠짐), 받지 않음
  srv = fakeServer({ '거북이날다_1화.ndc': BIG, '작품설정.md': 'title: 거북이날다\n', '옛메모.md': 'x' }); await srv.seed();
  folder = NadoCloud.createMemoryFolder({ '거북이날다_1화.ndc': BIG + '\n고침', '작품설정.md': 'title: 거북이날다\n' });
  r = await NadoCloud.syncWork(srv, 'w1', folder, { mode: 'up', allowMassDelete: true });
  const ch = srv.S.commits[0];
  ok(ch && ch.base === 1 && ch.changes.length === 2 && ch.changes.some(c => c.path === '거북이날다_1화.ndc' && c.h) && ch.changes.some(c => c.path === '옛메모.md' && c.h === null), '올리기: 지금 클라우드 판 기준으로 바뀐 것만, 클라우드에만 있던 파일은 지움');
  ok(!srv.S.files['옛메모.md'] && folder.text('거북이날다_1화.ndc') === BIG + '\n고침' && r.pulled === 0, '올리기: 받지 않고 이 폴더 모습 그대로');

  // 빈 콘티로 동기화 → guard 가 불리고, 거절하면 아무것도 바뀌지 않음
  srv = fakeServer({ '거북이날다_1화.ndc': BIG, '작품설정.md': 'title: 거북이날다\n' }); await srv.seed();
  folder = NadoCloud.createMemoryFolder({ '거북이날다_1화.ndc': EMPTY });
  let seen = null, err = null;
  try { await NadoCloud.syncWork(srv, 'w1', folder, { guard: async i => { seen = i; return false; } }); } catch (e) { err = e; }
  ok(seen && seen.risky && err?.code === 'cancelled' && !srv.S.commits.length && srv.S.files['거북이날다_1화.ndc'].n === enc(BIG).length, '빈 콘티로 동기화: 경고에서 멈추면 클라우드는 그대로');
  r = await NadoCloud.syncWork(srv, 'w1', folder, { guard: async () => true });
  ok(srv.S.commits.length === 1, '경고에서 "그래도 동기화"를 고르면 진행');
  // 같은 크기 고침은 묻지 않음
  srv = fakeServer({ '거북이날다_1화.ndc': BIG }); await srv.seed();
  folder = NadoCloud.createMemoryFolder({ '거북이날다_1화.ndc': BIG + '\n한 줄 고침' }); seen = null;
  await NadoCloud.syncWork(srv, 'w1', folder, { guard: async i => { seen = i; return true; } });
  ok(seen === null && srv.S.commits.length === 1, '보통 고침은 경고 없이 동기화');

  /* ---------- 2. 편집기 화면 ---------- */
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.File = File; w.Blob = Blob; w.showDirectoryPicker = async () => w.__d; Object.defineProperty(w, 'crypto', { value: globalThis.crypto }); w.TextEncoder = TextEncoder; } });
  const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; if (this.onclose) this.onclose(); };
  w.Element.prototype.scrollIntoView = () => { };
  w.URL.createObjectURL = () => 'blob:x';
  await wait(200); w.__autoAsk = true;
  ok(['btn.cloudUp', 'btn.cloudDown', 'cloudp.h', 'cloudg.h', 'btn.cloudgDown', 'tip.cloudgSure'].every(k => run(`I18N.ko['${k}'] && I18N.en['${k}']`)), '새 문구는 한국어·영어 짝');
  ok(!Object.entries(run('I18N.ko')).some(([k, v]) => /^(cloud|cloudw|cloudp|cloudg|btn\.cloud|tip\.cloud)/.test(k) && /맞추|맞춰|맞춘/.test(v)), "클라우드 문구에 '맞추기·맞춰짐' 없이 '동기화'");
  const srv2 = fakeServer({ '거북이날다_1화.ndc': BIG, '작품설정.md': 'title: 거북이날다\n' }); await srv2.seed();
  w.__client = { ...srv2, overview: async () => ({ used: 1048576, quota: 1073741824, works: [{ id: 'w1', name: '거북이날다', rev: srv2.S.rev, size: 5000, updatedAt: Date.now() }], trash: [] }), manifest: srv2.manifest };
  run(`nado.token = 't'; nado.email = 'a@b.c'; NadoCloud.createClient = () => window.__client;`);
  // 새로 만든 빈 콘티 폴더가 그 작품에 이어져 있음
  const files = { '거북이날다_1화.ndc': EMPTY };
  const fileH = n => ({ kind: 'file', name: n, getFile: async () => new File([files[n]], n), createWritable: async () => { const buf = []; return { write: async d => { buf.push(typeof d === 'string' ? Buffer.from(d) : Buffer.from(d.buffer ? d : await d.arrayBuffer())); }, close: async () => { files[n] = Buffer.concat(buf).toString(); } }; } });
  const subs = {};
  const mk = (name, fl) => ({ kind: 'directory', name, async *entries() { for (const n of Object.keys(fl)) yield [n, fileH(n)]; for (const n of Object.keys(subs)) yield [n, subs[n]]; },
    getFileHandle: async (n, o) => { if (!(n in fl)) { if (o?.create) fl[n] = ''; else throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); } return fileH(n); },
    getDirectoryHandle: async (n, o) => { if (!subs[n]) { if (!o?.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); const f2 = {}; subs[n] = { kind: 'directory', name: n, async *entries() { }, getFileHandle: async (m, oo) => { f2[m] = ''; return { createWritable: async () => ({ write: async () => { }, close: async () => { } }), getFile: async () => new File([''], m) }; }, getDirectoryHandle: async () => { throw new Error('x'); } }; } return subs[n]; },
    removeEntry: async n => { delete fl[n]; } });
  w.__d = mk('거북이날다', files);
  run(`{ const o = cloudStore(); o.on = true; const sc = cloudScope(o); sc.works = { 'b:거북이날다': 'w1' }; cloudKeep(o); }`);
  await run(`openDirHandle(window.__d, '거북이날다_1화.ndc')`); await wait(150);
  run('clearTimeout(cloud.timer)');
  // 클라우드 창: 크게, [동기화]·[올리기]·[내려받기] (말풍선)
  await run('openCloudWindow()'); await wait(150);
  ok(/width:min\(1100px/.test(html) && ['#cloudw-sync', '#cloudw-up', '#cloudw-down'].every(id => !$(id).hidden && $(id).dataset.tip) && $('#cloudw-up').textContent === '↑ 올리기' && $('#cloudw-down').textContent === '↓ 내려받기', '클라우드 창: 크게, 아래에 [☁ 동기화]·[↑ 올리기]·[↓ 내려받기] (말풍선)');
  // [동기화] → 빨간 경고 창 (자동 시험 답 없이 진짜 창)
  const before = srv2.S.commits.length;
  $('#cloudw-sync').click(); await wait(150);
  const g = $('#cloudg-dlg');
  ok(g.open && $('#cloudg-h').textContent.includes('클라우드의 내용이 사라질 수 있어요') && $('#cloudg-nums').textContent.includes('클라우드: 글') && $('#cloudg-go').disabled, '빈 콘티로 [동기화]: 가운데 빨간 경고 창, 숫자 비교, 빨간 버튼은 처음엔 못 누름');
  ok($$('#cloudg-dlg button, #cloudg-dlg input').every(b => b.dataset.tip), '경고 창의 모든 버튼·칸 말풍선');
  $('#cloudg-sure').checked = true; $('#cloudg-sure').dispatchEvent(new w.Event('change'));
  ok(!$('#cloudg-go').disabled && $('#cloudg-go').textContent === '그래도 동기화', '"알고 있어요"에 표시해야 [그래도 동기화]가 눌림');
  // 추천 [클라우드 것 내려받기] → 올리지 않고 받음
  $('#cloudg-down').click(); await wait(400);
  ok(srv2.S.commits.length === before && files['거북이날다_1화.ndc'] === BIG, '[클라우드 것 내려받기]: 클라우드는 그대로, 이 폴더에 내용 있는 콘티를 받음');
  // 미리보기 칸의 [☁ 클라우드]: 폴더 나무 + 버튼
  ok(!$('#cloudp-h').hidden && $('#cloudp-h').dataset.tip, '미리보기 칸에 [☁ 클라우드] 탭 (말풍선)');
  $('#cloudp-h').click(); await wait(300);
  const pb = $('#cloudp-body');
  ok(!pb.hidden && pb.textContent.includes('거북이날다') && pb.querySelector('.cloudw-file[data-path="거북이날다_1화.ndc"]') && pb.textContent.includes('✓ 동기화됨'), '[☁ 클라우드] 보기: 작품 폴더 나무, 지금 작품은 펼쳐서 파일과 상태');
  const pbs = [...pb.querySelectorAll('button')];
  ok(['☁ 동기화', '↑ 올리기', '↓ 내려받기'].every(x => pbs.some(b => b.textContent === x)) && pbs.every(b => b.dataset.tip), '[☁ 클라우드] 보기에도 [동기화]·[올리기]·[내려받기] (모든 버튼 말풍선)');
  // [올리기]: 확인 뒤 이 폴더 모습 그대로 (고친 1화)
  files['거북이날다_1화.ndc'] = BIG + '\n#### 새 컷\n';
  await run(`cloudRun('up')`); await wait(200);
  const last = srv2.S.commits[srv2.S.commits.length - 1];
  ok(last && last.changes.some(c => c.path === '거북이날다_1화.ndc' && c.h), '[올리기]: 이 폴더의 고친 파일을 클라우드에 올림');
  dom.window.close();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
