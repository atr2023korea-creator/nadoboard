// 결제는 크롬으로 (2026-12-02 대표님 "요금제 결제는 무조건 크롬 브라우저로 연결해"): desktop/lib/chrome.js + 편집기 payOpen
const path = require('path'), fs = require('fs');
const { JSDOM } = require('jsdom');
const C = require(path.join(__dirname, '..', 'desktop', 'lib', 'chrome.js'));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const env = { PROGRAMFILES: 'C:\\Program Files', 'PROGRAMFILES(X86)': 'C:\\Program Files (x86)', LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' };
const ps = C.chromePaths(env, 'win32');
ok(ps.length === 3 && ps.every(p => p.endsWith(path.join('Google', 'Chrome', 'Application', 'chrome.exe'))), '윈도우 크롬 자리 3곳 (Program Files·x86·사용자)');
ok(C.findChrome(p => p === ps[2], env, 'win32') === ps[2], '사용자 설치 크롬도 찾음');
ok(C.findChrome(() => false, env, 'win32') === null, '없으면 null');
let ran = null;
const run = (cmd, args) => { ran = { cmd, args }; return { unref() {} }; };
ok(C.openInChrome('https://nadocut.com/pay', { run, find: () => 'C:\\chrome.exe', platform: 'win32' }) === true && ran.cmd === 'C:\\chrome.exe' && ran.args[0] === 'https://nadocut.com/pay', '크롬이 있으면 그 주소로 띄움');
ok(C.openInChrome('https://nadocut.com/pay', { run, find: () => null }) === false, '크롬이 없으면 false (기본 브라우저로)');
let threw = false; try { C.openInChrome('file:///c:/x', { run, find: () => 'x' }); } catch { threw = true; }
ok(threw, 'https 주소만');
const main = fs.readFileSync(path.join(__dirname, '..', 'desktop', 'main.js'), 'utf8'), pre = fs.readFileSync(path.join(__dirname, '..', 'desktop', 'preload.js'), 'utf8');
ok(main.includes("ipcMain.handle('nado:open-chrome'") && main.includes('fromEditor(e)') && pre.includes("openChrome: url => unwrap(inv('open-chrome'"), '데스크톱판 창구 openChrome (편집기에서만)');
// 편집기: 데스크톱판이면 결제창 대신 크롬
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.__opened = []; w.nadoDesktop = { version: 't', platform: 'win32', openChrome: async u => { w.__opened.push(u); return { chrome: w.__hasChrome !== false }; } }; } });
const w = dom.window; w.Element.prototype.scrollIntoView = () => {}; w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
setTimeout(async () => {
  const run2 = s => w.eval(s), $ = s => w.document.querySelector(s);
  run2(`nado.token = 'tk'`);
  await run2('payOpen()');
  ok(w.__opened[0] === 'https://nadotool.com/pay.html?from=app&product=plan%3Abasic' && !$('#pay-dlg').open && $('#toast').textContent === '크롬에서 결제 페이지를 열었어요', '[요금제·결제] → 앱 안 결제창 대신 크롬으로 결제 페이지 (from=app·요금제만, 금액·토큰 없음)');
  ok(run2(`nado.plan = 'pass'; payPageUrl()`).endsWith('product=plan%3Abasic') && run2(`nado.plan = 'creator'; payPageUrl()`).endsWith('product=plan%3Acreator') && run2(`nado.plan = 'x-y'; payPageUrl()`).endsWith('plan%3Abasic'), '이용권(pass)·무료·이상한 이름은 basic, 정기 요금제는 그대로');
  run2(`nado.plan = ''`);
  w.__hasChrome = false; await run2('payOpen()');
  ok($('#prob-dlg').open && $('#prob-dlg').textContent.includes('크롬을 찾지 못해'), '크롬이 없으면 기본 브라우저로 열고 가운데 창으로 안내');
  w.close();
}, 400);
