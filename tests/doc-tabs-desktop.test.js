// 문서 탭 × 데스크톱판: 새 탭(iframe)은 맨 위 창의 nadoDesktop 을 빌리고 shim 을 다시 넣는다.
// 메뉴의 최근 작품·파일 두 번 누르기(nado:open)는 맨 위 창이 받아, 지금 탭이 비었으면 거기, 작품이 열려 있으면 새 탭에 연다. 저장하고 닫기는 모든 탭을 저장
const { JSDOM, ResourceLoader } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const SHIM = fs.readFileSync(path.join(ROOT, 'desktop', 'shim.js'), 'utf8');
// jsdom 의 Blob 에는 text() 가 없어 채운다 (iframe 에도 들어가게 페이지 맨 앞에)
const POLY = 'if (!Blob.prototype.text) Blob.prototype.text = function () { return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsText(this); }); };' +
  'if (!window.TextEncoder) window.TextEncoder = class { encode(s) { return Uint8Array.from(unescape(encodeURIComponent(s)), c => c.charCodeAt(0)); } };';
// desktop/main.js 처럼 편집기를 내보낼 때 <head> 바로 뒤에 shim 을 넣는다
const html = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8').replace(/<head[^>]*>/i, m => `${m}\n<script>${POLY}</script>\n<script src="/desktop-shim.js"></script>`);
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
class Loader extends ResourceLoader {
  fetch(url) {
    if (/desktop-shim\.js/.test(url)) return Promise.resolve(Buffer.from(SHIM));
    if (/nadoboard\.html/.test(url)) return Promise.resolve(Buffer.from(html));
    return null;
  }
}
const ep = n => `---\nformat: ndc\ntitle: 작품\nepisode: ${n}\n---\n\n## 씬 1 · 방\n\n### #1-1\n#### 장면\n${n}화 장면.\n`;
const files = { '작품_1화.ndc': ep(1), '작품_2화.ndc': ep(2) };
const writes = [];
let openCb = null, onOpenCalls = 0;
const v = x => Promise.resolve({ value: x });
const D = {
  version: '시험', platform: 'win32', tablet: false,
  pickFolder: () => v(null),
  stat: (root, rel) => v(rel === '' ? { kind: 'directory' } : files[rel] != null ? { kind: 'file' } : null),
  list: (root, rel) => v(rel ? [] : Object.keys(files).map(name => ({ name, kind: 'file' }))),
  read: (root, rel) => files[rel] == null ? Promise.resolve({ error: { code: 'NotFound', message: 'x' } }) : v({ data: files[rel], type: 'text/plain', mtime: 1 }),
  write: (root, rel, data) => { const s = typeof data === 'string' ? data : Buffer.from(data).toString('utf8'); files[rel] = s; writes.push(rel); return v({ backup: '' }); },
  mkdir: () => v(true), remove: () => v(true), backups: () => v([]), readBackup: () => v(null),
  setLang() { }, setTheme() { }, setSaver(fn) { D.saver = fn; }, openDropped() { }, showFolder() { },
  onMenu() { }, onOpen(cb) { onOpenCalls++; openCb = cb; }, onExternal() { },
};
const dom = new JSDOM(html, {
  runScripts: 'dangerously', resources: new Loader(), pretendToBeVisual: true, url: 'https://nado.app/nadoboard.html',
  beforeParse(w) {
    w.nadoDesktop = D;
    w.Element.prototype.scrollIntoView = () => { };
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
const until = async (f, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (f()) return true; } catch { } await wait(100); } return false; };
(async () => {
  ok(await until(() => w.__nadoShim && w.__nadoHub), '맨 위 창: shim + 탭 목록');
  w.__autoAsk = true;
  ok(onOpenCalls === 1 && typeof openCb === 'function', '맨 위 창의 shim 이 열기 신호를 받음');
  openCb({ id: 'r1', name: '작품', file: '작품_1화.ndc' });
  ok(await until(() => run('fileName') === '작품_1화.ndc'), '지금 탭이 비었으면 그 탭(첫 탭)에 열기');
  openCb({ id: 'r1', name: '작품', file: '작품_2화.ndc' });
  const frame = () => $('#doc-frames iframe');
  ok(await until(() => frame()?.contentWindow?.fileName === '작품_2화.ndc' || frame()?.contentWindow?.eval('fileName') === '작품_2화.ndc'), '작품이 열려 있으면 새 탭에 열기');
  const fw = frame().contentWindow;
  ok(run('fileName') === '작품_1화.ndc' && run('__nadoHub.active') === 1, '첫 탭의 작품은 그대로, 새 탭이 앞에');
  ok(fw.nadoDesktop && fw.nadoDesktop !== D && fw.nadoDesktop.read === D.read && onOpenCalls === 1, '새 탭은 데스크톱 창구를 빌려 씀 (열기 신호는 맨 위 창만 받음)');
  ok(await until(() => !!fw.__nadoShim), '새 탭에도 shim (작품 폴더 밖 금지·백업은 데스크톱이 지킴)');
  ok(fw.eval('dir && dir._root') === 'r1' && /2화$/.test(fw.eval('dtName()')), '새 탭은 같은 작품 폴더를 데스크톱 창구로 읽음');
  // 저장하고 닫기: 모든 탭을 저장
  fw.eval(`doc.scenes[0].cuts[0].scene = '2화 고친 장면.'; touch();`);
  run(`doc.scenes[0].cuts[0].scene = '1화 고친 장면.'; touch();`);
  ok(run('nadoIsDirty()'), '저장 안 한 탭이 있음');
  fw.__autoAsk = true; // 저장 때 뜨는 스타일 정의 창(철칙 4)은 이 시험에서 건너뜀
  const saved = await D.saver();
  ok(saved && files['작품_1화.ndc'].includes('1화 고친 장면.') && files['작품_2화.ndc'].includes('2화 고친 장면.') && !run('nadoIsDirty()'), '데스크톱 "저장하고 닫기": 모든 탭을 저장');
  // 같은 화를 두 탭에서 열지 않음 (서로 덮어쓰지 않게)
  run('dtShow(0)');
  openCb({ id: 'r1', name: '작품', file: '작품_2화.ndc' }); await wait(300);
  ok(run('__nadoHub.slots.length') === 2 && run('__nadoHub.active') === 1 && $('#toast').textContent === '이미 열려 있는 탭으로 옮겼어요', '최근 작품에서 이미 열린 화를 고르면 새 탭 대신 그 탭으로');
  run('dtShow(0)');
  await w.eval(`openDirHandle(dir, '작품_2화.ndc')`); await wait(100);
  ok(run('fileName') === '작품_1화.ndc' && run('__nadoHub.active') === 1 && fw.document.querySelector('#prob-dlg').open && fw.document.querySelector('#prob-h').textContent === '이미 다른 탭에 열려 있어요', '첫 탭에서 2화를 열려 하면: 첫 탭은 그대로, 2화 탭으로 옮기고 가운데 창으로 알림');
  fw.document.querySelector('#prob-dlg').open = false;
  // 프로그램을 닫을 때: 다른 탭에서 AI 가 돌면 확인
  fw.eval(`window.__pr = aiProgress(null, { label: 'AI 시험' })`); await wait(400);
  const ev = new w.Event('beforeunload', { cancelable: true }); w.dispatchEvent(ev);
  ok(ev.defaultPrevented, '프로그램을 닫을 때 AI가 도는 탭이 있으면 확인 (데스크톱은 닫기 전에 물음)');
  fw.eval('__pr.done()');
  w.close();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
