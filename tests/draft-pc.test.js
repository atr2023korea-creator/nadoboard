// 2026-12-05 점검(워드 자동 복구·포토샵 복구 정보와 비교): PC판은 갑자기 꺼지면 저장 안 한 고침이 모두 사라졌다(초안은 터치 기기만).
// → PC도 30초마다 이 컴퓨터에 초안(작품 파일은 안 건드림), 다시 켜면 되살릴지 묻는다. 정상으로 닫으면 지운다.
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const mk = (seed = {}) => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { for (const [k, v] of Object.entries(seed)) x.localStorage.setItem(k, v); x.window.__autoAsk = undefined; x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; } }).window;
const drafts = w => { const o = {}; for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); if (k.startsWith('nadoboard-draft')) o[k] = w.localStorage.getItem(k); } return o; };
(async () => {
  const w = mk(); await wait(400);
  const run = s => w.eval(s);
  ok(!run('isTouch()'), 'PC로 시험');
  run(`addCut(); doc.scenes[0].cuts[0].scene = '꺼지기 전에 쓴 글'; touch(); keepDraftPc()`);
  let d = drafts(w), keys = Object.keys(d);
  ok(keys.length === 1 && keys[0].startsWith('nadoboard-draft:pc:') && JSON.parse(d[keys[0]]).doc.includes('꺼지기 전에 쓴 글'), '저장 안 한 고침이 있으면 PC 초안을 남김 (창마다 따로)');
  ok(/setInterval\(keepDraftPc, DRAFT_EVERY\)/.test(html) && run('DRAFT_EVERY') === 30000, '30초마다 남김');
  run(`dirty = false; keepDraftPc()`);
  ok(Object.keys(drafts(w)).length === 0, '저장해서 고칠 것이 없으면 초안을 지움');
  run(`dirty = true; keepDraftPc()`);
  w.dispatchEvent(new w.Event('pagehide'));
  ok(Object.keys(drafts(w)).length === 0, '정상으로 닫으면(저장 / 저장 안 하고 닫기) 초안을 지움');

  // 갑자기 꺼진 뒤 다시 켬: 오래된 초안이 남아 있음 → 되살릴지 묻고 되살림
  run(`keepDraftPc()`); d = drafts(w); const k0 = Object.keys(d)[0], old = JSON.parse(d[k0]); old.at = Date.now() - 5 * 60000; old.folder = '나도웹툰';
  let asked = '';
  const w2 = mk({ [k0]: JSON.stringify(old) });
  w2.eval(`ask = m => { window.__asked = m; return Promise.resolve(true); }`);
  await wait(600);
  asked = w2.eval('window.__asked || ""');
  ok(/저장하지 않은 초안이 있어요 \(나도웹툰\//.test(asked), '다시 켜면 가운데 창으로 되살릴지 물음 (작품 폴더 이름도)');
  ok(w2.eval('doc.scenes[0].cuts[0].scene') === '꺼지기 전에 쓴 글' && w2.eval('dirty'), '되살린 글은 저장 안 한 상태로');
  ok(Object.keys(drafts(w2)).filter(k => k === k0).length === 0, '물어본 초안은 지움 (다음에 또 묻지 않음)');

  // 다른 창이 지금 쓰는 중인 초안(90초 안)은 묻지도 지우지도 않음
  const live = { ...old, at: Date.now() - 10000 };
  const w3 = mk({ 'nadoboard-draft:pc:other': JSON.stringify(live) });
  w3.eval(`ask = m => { window.__asked = m; return Promise.resolve(true); }`);
  await wait(600);
  ok(!w3.eval('window.__asked') && w3.localStorage.getItem('nadoboard-draft:pc:other'), '다른 창이 살아 있으면 그 창의 초안은 건드리지 않음');
  // 데스크톱판: localStorage 대신 기록 폴더 파일(fsync)로 — 강제 종료 때 localStorage 는 사라졌다(실제로 꺼 보고 확인)
  const fake = store => `window.nadoDesktop = { draftPut: (k, d) => { window.__store[k] = d; return Promise.resolve(true); }, draftDel: k => { delete window.__store[k]; return true; }, draftAll: () => Promise.resolve(Object.entries(window.__store).map(([key, data]) => ({ key, data }))) }; window.__store = ${JSON.stringify(store)};`;
  const w4 = mk(); await wait(400);
  w4.eval(fake({}));
  w4.eval(`addCut(); doc.scenes[0].cuts[0].scene = '파일 초안 글'; touch(); keepDraftPc()`);
  const st = w4.eval('window.__store'), sk = Object.keys(st);
  ok(sk.length === 1 && sk[0].startsWith('nadoboard-draft:pc:') && JSON.parse(st[sk[0]]).doc.includes('파일 초안 글') && !Object.keys(drafts(w4)).length, '데스크톱: 초안을 기록 폴더 파일로 (localStorage 아님)');
  w4.dispatchEvent(new w4.Event('pagehide'));
  ok(!Object.keys(w4.eval('window.__store')).length, '데스크톱: 정상으로 닫으면 초안 파일 지움');
  // 다시 켬: 방금(10초 전) 것이어도 묻는다 (한 번에 하나만 켜지는 앱이라 남은 것은 지난번 것)
  const disk = { 'nadoboard-draft:pc:gone': JSON.stringify({ ...old, at: Date.now() - 10000, folder: '나도소설' }) };
  const w5 = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.eval(fake(disk)); x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; } }).window;
  w5.eval(`ask = m => { window.__asked = m; return Promise.resolve(true); }`);
  await wait(600);
  ok(/나도소설\//.test(w5.eval('window.__asked || ""')) && w5.eval('doc.scenes[0].cuts[0].scene') === '꺼지기 전에 쓴 글', '데스크톱: 다시 켜면 초안 파일을 되살림');
  const left = Object.keys(w5.eval('window.__store'));
  ok(left.filter(k => k.startsWith('nadoboard-draft:pc:')).every(k => JSON.parse(w5.eval('window.__store')[k]).folder === '나도소설'), '폴더 없이 되살린 글의 새 초안에도 원래 작품 폴더 이름이 남음 (다음에 또 꺼져도 폴더를 찾음)');
  ok(!left.includes('nadoboard-draft:pc:gone') && left.some(k => k.startsWith('nadoboard-draft:pc:')), '되살린 뒤 옛 초안은 지우고, 되살린 글은 새 초안으로 곧바로 남김');

  // 데스크톱: 초안의 작품 폴더가 최근 작품에 있으면 그 폴더를 먼저 열고 되살림 (그림이 깨지지 않게)
  const disk6 = { 'nadoboard-draft:pc:gone2': JSON.stringify({ ...old, at: Date.now() - 60000, folder: '나도웹툰', name: '나도웹툰_1화.ndc' }) };
  const w6 = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.eval(fake(disk6) + `nadoDesktop.appMenu = () => Promise.resolve([{ action: 'recent:0', label: '최근 작품: 1. 나도웹툰 · 나도웹툰_1화.ndc' }]); nadoDesktop.runMenu = a => { window.__ran = a; setTimeout(() => window.nadoOpenDir({ name: '나도웹툰', fake: 1 }, ''), 10); };`); x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; } }).window;
  w6.eval(`ask = m => Promise.resolve(true); openDirHandle = async (h, f) => { dir = h; fileName = f; window.__opened = h.name + '/' + f; }; loadImages = async () => { window.__imgs = dir?.name; }`);
  await wait(700);
  ok(w6.eval('window.__ran') === 'recent:0' && w6.eval('window.__opened') === '나도웹툰/나도웹툰_1화.ndc', '데스크톱: 초안의 작품 폴더(최근 작품)를 먼저 열고 그 화로');
  ok(w6.eval('dir?.name') === '나도웹툰' && w6.eval('doc.scenes[0].cuts[0].scene') === '꺼지기 전에 쓴 글' && w6.eval('dirty'), '폴더가 열린 채 초안 글로 되살림'); ok(w6.eval('window.__imgs') === '나도웹툰', '컷 그림도 그 폴더에서 다시 읽음 (그림이 깨지지 않음)');
  w6.eval(`homeRows().then(r => window.__rows = r)`); await wait(50);
  ok(w6.eval('window.__rows[0].k') === '나도웹툰' && w6.eval('window.__rows[0].file') === '나도웹툰_1화.ndc', '홈 최근 작품 이름에 메뉴 묶음 이름("최근 작품: 1.")이 붙지 않음');

  // 켤 때 다른 창(화 고르기)이 떠 있으면 그 창이 닫힌 뒤에 묻는다 (두 창이 겹쳐 뜨지 않게)
  const w7 = mk({ 'nadoboard-draft:pc:late': JSON.stringify({ ...old, at: Date.now() - 5 * 60000 }) });
  w7.eval(`ask = m => { window.__asked = m; return Promise.resolve(false); }; document.querySelector('#picker').showModal()`);
  await wait(700);
  ok(!w7.eval('window.__asked'), '화 고르기 창이 떠 있는 동안은 초안을 묻지 않음');
  w7.eval(`document.querySelector('#picker').close()`); await wait(400);
  ok(/저장하지 않은 초안/.test(w7.eval('window.__asked || ""')), '화 고르기 창을 닫으면 그때 물음');

  // 기록 폴더 쓰기 (desktop/lib/drafts.js)
  const os = require('os'); const { createDrafts } = require('../desktop/lib/drafts.js');
  const dd = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-drafts-')), D = createDrafts(path.join(dd, 'drafts'));
  D.put('nadoboard-draft:pc:ab12', '{"a":1}');
  ok(D.all().length === 1 && D.all()[0].key === 'nadoboard-draft:pc:ab12' && D.all()[0].data === '{"a":1}' && !fs.readdirSync(path.join(dd, 'drafts')).some(n => n.endsWith('.tmp')), 'drafts.js: 쓰고 읽기 (임시 파일 안 남음)');
  let bad = false; try { D.put('../x', 'y'); } catch { bad = true; }
  ok(bad, 'drafts.js: 이상한 이름(폴더 밖)은 거절');
  D.del('nadoboard-draft:pc:ab12'); ok(D.all().length === 0, 'drafts.js: 지우기');
  fs.rmSync(dd, { recursive: true, force: true });
  process.exit();
})();
