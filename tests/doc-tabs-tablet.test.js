// 태블릿판 작품 탭 (2026-12-05 대표님: "태블릿 판에서는 가운데 창에 프로젝트 탭이 왜 안들어가?" → "응, 만들어")
// 실기기(R54W701P9GW)에서 찾은 것: iframe 안에도 Capacitor 가 생기지만, 거기로 부르면 앱의 대답이 맨 위 창으로만 가서 영원히 기다린다.
// → 새 탭(iframe)의 tablet-shim.js 는 맨 위 창의 Capacitor 를 빌려 쓴다. 이 시험은 iframe 쪽 Capacitor 를 '대답 없음'으로 만들어 그 상황을 흉내 낸다.
const { JSDOM, ResourceLoader } = require('jsdom');
const fs = require('fs'), path = require('path');
const { TextEncoder, TextDecoder } = require('util');
const ROOT = path.join(__dirname, '..');
const editor = fs.readFileSync(process.env.NADO_EDITOR || path.join(ROOT, 'nadoboard.html'), 'utf8');
const shim = fs.readFileSync(path.join(ROOT, 'tablet', 'web', 'tablet-shim.js'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = f(); if (v) return v; } catch { } await wait(60); } return null; };

// iframe 쪽 Capacitor: 네이티브라고 하지만 어떤 부름에도 대답하지 않음 (실기기와 같음)
const HANG = `<script>if (window.top !== window) { const never = () => new Promise(() => {}); const P = new Proxy({}, { get: () => never });
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: new Proxy({}, { get: () => P }), registerPlugin: () => P }; window.__hang = true; }</script>`;
const page = editor.replace(/<head[^>]*>/i, m => m + '\n' + HANG + '\n<script>' + shim + '</script>');
class Loader extends ResourceLoader { fetch(url) { if (/doctab=/.test(url)) return Promise.resolve(Buffer.from(page)); return null; } }

// 맨 위 창의 가짜 Capacitor (메모리 파일)
const files = new Map([['NadoBoard', null], ['NadoBoard/첫작품', null], ['NadoBoard/둘째작품', null]]);
const listeners = {}; let addCount = 0;
function fakeCap(w) {
  const norm = p => p.replace(/\/+$/, '');
  const kids = p => [...files.keys()].filter(k => k.startsWith(norm(p) + '/') && !k.slice(norm(p).length + 1).includes('/'));
  const Filesystem = {
    async stat({ path: p }) { p = norm(p); if (!files.has(p)) throw new Error('File does not exist'); return { type: files.get(p) === null ? 'directory' : 'file', mtime: 1 }; },
    async readdir({ path: p }) { if (files.get(norm(p)) !== null) throw new Error('Folder does not exist'); return { files: kids(p).map(k => ({ name: k.split('/').pop(), type: files.get(k) === null ? 'directory' : 'file' })) }; },
    async readFile({ path: p }) { const v = files.get(norm(p)); if (!v) throw new Error('File does not exist'); return { data: Buffer.from(v).toString('base64') }; },
    async writeFile({ path: p, data }) { files.set(norm(p), new Uint8Array(Buffer.from(data, 'base64'))); return { uri: 'file:///x/' + p }; },
    async mkdir({ path: p }) { const parts = norm(p).split('/'); for (let i = 1; i <= parts.length; i++) if (!files.has(parts.slice(0, i).join('/'))) files.set(parts.slice(0, i).join('/'), null); },
    async deleteFile({ path: p }) { files.delete(norm(p)); },
    async checkPermissions() { return { publicStorage: 'granted' }; }, async requestPermissions() { return { publicStorage: 'granted' }; },
  };
  const App = { addListener: (n, f) => { addCount++; listeners[n] = f; }, minimizeApp: () => { w.__minimized = true; }, getInfo: async () => ({ version: '1.0.3', build: '103' }) };
  const any = { async print() { }, async openChrome() { return { app: 'chrome' }; }, async share() { }, async initialize() { }, async login() { return {}; }, async logout() { } };
  const P = { Filesystem, App, Share: any, SocialLogin: any, NadoPrint: any, NadoBrowser: any };
  w.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: P, registerPlugin: n => P[n] || any };
  w.fetch = async () => ({ ok: false, status: 404, json: async () => ({}) });
}
const patch = w => {
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { if (!this.open) return; this.open = false; this.dispatchEvent(new w.Event('close')); };
};
const dom = new JSDOM(page, {
  runScripts: 'dangerously', resources: new Loader(), pretendToBeVisual: true, url: 'https://localhost/',
  beforeParse(w) { fakeCap(w); patch(w); w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.matchMedia = q => ({ matches: false, media: q, addEventListener() { }, removeEventListener() { } }); },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
(async () => {
  await wait(400);
  ok(run('onTablet()') && run('isTouch()'), '태블릿판으로 뜸 (tablet-shim 연결)');
  const bar = $('#doc-tabs');
  ok(!bar.hidden && bar.querySelectorAll('.doc-tab').length === 1 && bar.querySelector('.dt-add') && run('!!window.__nadoHub'), '태블릿에서도 가운데 칸 맨 위에 작품 탭 줄 (PC판과 같은 모양: 탭 + [+])');
  ok($('.dt-add').dataset.tip.startsWith('새 탭 (Ctrl+T)\n') && $('.dt-add').dataset.tip.includes('5개까지') && run('DT_MAX') === 5, '태블릿은 메모리가 적어 탭 5개까지 (말풍선에도)');
  ok(/@media \(pointer:coarse\)\{\.doc-tab\{[^}]*\}\.doc-tab>\.dt-go\{min-height:44px/.test(editor) && /\.doc-tab>\.dt-x\{min-width:44px;min-height:44px/.test(editor) && /\.dt-add\{min-width:48px;min-height:44px/.test(editor), '손가락으로 누르기 쉽게: 탭·닫기·[+] 높이 44px 이상');
  ok(addCount === 1, '뒤로 가기는 맨 위 창이 한 번만 받음');
  // 새 탭 (iframe)
  $('.dt-add').click();
  const frame = $('#doc-frames iframe');
  ok(frame && run('__nadoHub.active') === 1, '[+] → 새 탭(iframe)이 앞에');
  ok(await until(() => frame.contentWindow.__dtOk), '새 탭에 편집기가 따로 뜸');
  const fw = frame.contentWindow, f$ = s => fw.document.querySelector(s);
  patch(fw); fw.TextEncoder = TextEncoder; fw.TextDecoder = TextDecoder;
  ok(fw.__hang && fw.nadoTablet && typeof fw.showDirectoryPicker === 'function', '새 탭에도 태블릿 폴더 통로가 있음 (iframe 쪽 Capacitor 는 대답 없음)');
  const works = await Promise.race([fw.nadoTablet.works(), wait(3000).then(() => 'TIMEOUT')]);
  ok(Array.isArray(works) && works.includes('첫작품') && works.includes('둘째작품'), '새 탭에서 작품 폴더 읽기: 맨 위 창의 통로를 빌려 대답을 받음 (' + JSON.stringify(works) + ')');
  const d = await fw.nadoTablet.workDir('둘째작품');
  const fh = await d.getFileHandle('둘째작품_1화.ndc', { create: true });
  const wr = await fh.createWritable(); await wr.write('---\ntitle: 둘째\n---\n'); await wr.close();
  ok(Buffer.from(files.get('NadoBoard/둘째작품/둘째작품_1화.ndc') || []).toString().includes('title: 둘째'), '새 탭에서 저장하면 태블릿 작품 폴더에 실제로 써짐');
  ok(addCount === 1, '새 탭은 뒤로 가기를 따로 받지 않음 (숨은 탭이 앱을 내리지 않게)');
  // 뒤로 가기: 지금 보이는 탭의 창부터 닫는다
  const dlg = f$('#prefs') || f$('dialog');
  dlg.showModal();
  listeners.backButton();
  ok(!dlg.open && !w.__minimized, '뒤로 가기 → 지금 보이는 탭의 열린 창을 닫음 (앱은 그대로)');
  // 탭마다 따로인 작품·초안
  fw.eval(`closeHome(); doc.title = '둘째 작품'; render(); touch();`);
  run(`closeHome(); doc.title = '첫 작품'; render(); touch();`); await wait(100);
  ok(run('__nadoHub.slots[1].dirty') && run('__nadoHub.slots[1].name').startsWith('둘째 작품') && $('#doc-tabs').querySelectorAll('.doc-tab')[1].querySelector('.dt-dirty'), '새 탭의 작품은 따로, 저장 안 했으면 탭 이름 뒤 *');
  run('keepDraft()');
  const d0 = JSON.parse(w.localStorage.getItem('nadoboard-draft') || 'null'), d1 = JSON.parse(w.localStorage.getItem('nadoboard-draft:1') || 'null');
  ok(d0 && d0.doc.includes('첫 작품') && d1 && d1.doc.includes('둘째 작품'), '앱이 내려가면 모든 탭의 저장 안 한 글을 탭마다 따로 남김 (서로 덮어쓰지 않음)');
  // 다시 켰을 때: 남은 초안을 모두 되살리고, 두 번째부터는 새 탭에
  fw.eval('dirty = false; updateTitle()');
  await w.eval('dtClose(1)');
  ok(run('__nadoHub.slots.length') === 1 && w.localStorage.getItem('nadoboard-draft:1') === null, '탭을 닫으면 그 탭의 초안도 지움');
  w.localStorage.setItem('nadoboard-draft:1', JSON.stringify(d1));
  run(`doc = newDoc(); dirty = false; fileName = ''; render(); updateTitle()`);
  w.__autoAsk = true;
  await w.eval('offerDraft()');
  const fr2 = await until(() => { const f = $('#doc-frames iframe'); return f && f.contentWindow.__dtOk && f.contentWindow.eval('doc.title') === '둘째 작품' && f; });
  ok(run('doc.title') === '첫 작품' && run('dirty') && fr2 && fr2.contentWindow.eval('dirty'), '다시 켜면 첫 탭과 새 탭의 초안을 모두 되살림 (사라지지 않음)');
  ok(w.localStorage.getItem('nadoboard-draft') === null || JSON.parse(w.localStorage.getItem('nadoboard-draft')).doc.includes('첫 작품'), '되살린 초안 칸은 비우거나 지금 글로만');
  // 닫기: 저장 안 했으면 묻는다 (PC판과 같은 창)
  fr2.contentWindow.__autoAsk = false;
  await w.eval(`dtClose(${run('__nadoHub.slots[1].id')})`);
  ok(run('__nadoHub.slots.length') === 2, '저장 안 한 탭 닫기 → 묻고, 취소하면 안 닫힘');
  // 탭 5개까지
  for (let i = 0; i < 4; i++) { $('.dt-add').click(); await wait(50); }
  ok(run('__nadoHub.slots.filter(s => !s.free).length') === 5, '탭은 5개까지만 열림 (여섯 번째는 가운데 창으로 알림)');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  w.close();
  process.exit();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; process.exit(); });
