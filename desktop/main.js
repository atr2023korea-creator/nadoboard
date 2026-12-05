// 나도보드 데스크톱판 (Electron). 웹판 편집기 nadoboard.html을 고치지 않고 그대로 감싼다.
// 실행: cd desktop && npm install && npm start      설치 파일: npm run dist:win
// 안전:
// - 화면에는 Node를 주지 않는다 (contextIsolation, sandbox, nodeIntegration 끔). 창구는 preload.js 하나.
// - 디스크는 lib/fsguard.js로만: 작품 폴더 밖 금지, 덮어쓰기 전 .nado-backup/ 백업 (커넥터와 같은 규칙).
// - 창은 편집기 주소(nado://app/) 밖으로 이동하지 않는다. 바깥 링크는 웹 브라우저로 연다. 새 창·권한 요청은 거절.
// 만든 곳: Atrnova · MIT License
'use strict';
const { app, BrowserWindow, Menu, dialog, ipcMain, nativeTheme, protocol, shell, session } = require('electron');
const fs = require('fs');
const path = require('path');
const { createGuard } = require('./lib/fsguard');
const { openInChrome } = require('./lib/chrome');
const recentLib = require('./lib/recent');
const { findOpenTarget } = require('./lib/args');
const { menuTemplate, contextTemplate, tr } = require('./lib/menu');
const { setupUpdater } = require('./lib/updater');
const { createWatcher } = require('./lib/watch');
const themeLib = require('./lib/theme');
const { createClaude } = require('./lib/claude');
const refsLib = require('./lib/refs');
const { googleLogin } = require('./lib/google');
const printLib = require('./lib/print');
const { createSecrets } = require('./lib/secret');
const { cspFor } = require('./lib/csp');
const channelLib = require('./lib/channel');
const { createDrafts } = require('./lib/drafts');
let drafts = null; // 자동 복구 초안 (userData/drafts, app 준비 뒤 만든다)
const PKG = require('./package.json');
const TEST_BUILD = channelLib.channelOf(PKG) === 'test'; // 시험판: 정식판 옆에 따로 깔린 비교용 판 (lib/channel.js)
let updater = null; // 자동 업데이트 (lib/updater.js, app 준비 뒤 만든다)
let secrets = null; // 나도 AI 토큰: 운영체제 암호화로 파일에 (app 준비 뒤 만든다)
const claude = createClaude();

const ORIGIN = 'nado://app';
// 개발 중에는 다른 브랜치의 편집기로 시험할 수 있게 NADO_EDITOR로 바꿀 수 있다 (포장판은 늘 함께 넣은 편집기)
const EDITOR = app.isPackaged ? path.join(__dirname, 'editor', 'nadoboard.html') : (process.env.NADO_EDITOR || path.join(__dirname, '..', 'nadoboard.html'));
const SHIM = path.join(__dirname, 'shim.js');
const SITE = 'https://nadocut.com';

protocol.registerSchemesAsPrivileged([{ scheme: 'nado', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

const guard = createGuard();
let win = null, lang = 'ko', current = null, pendingOpen = null;
let recentFile = '', recent = [], prefsFile = '', theme = 'system';
// 바깥(커넥터로 Claude 등)에서 지금 작품 폴더의 파일이 바뀌면 편집기에 알린다
const watcher = createWatcher((names, dir) => { if (win && current?.dir === dir) win.webContents.send('nado:external', names); });

/* ---------- 최근 작품 ---------- */
function remember(dir, file) {
  const prev = recent.find(r => r.path === dir);
  recent = recentLib.add(recent, { path: dir, file: file ?? prev?.file ?? '' });
  try { recentLib.save(recentFile, recent); } catch { /* 기록 실패는 무시 */ }
  if (file) app.addRecentDocument(path.join(dir, file));
  current = { dir, file: file ?? prev?.file ?? '' };
  watcher.watch(dir);
  buildMenu();
}

/* ---------- 화면에 작품 열기 (최근 작품, 파일 두 번 누르기) ---------- */
function openTarget(t) {
  if (!win) { pendingOpen = t; return; }
  let r;
  try { r = guard.addRoot(t.dir); } catch {
    dialog.showMessageBox(win, { type: 'warning', message: tr(lang, 'dlg.missing'), detail: t.dir, buttons: [tr(lang, 'dlg.ok')] });
    recent = recent.filter(x => x.path !== t.dir); buildMenu(); return;
  }
  if (win.isMinimized()) win.restore();
  win.focus();
  win.webContents.send('nado:open', { id: r.id, name: r.name, file: t.file || '' });
}

/* ---------- 레퍼런스 보관함 폴더 고르기 (읽기만) ---------- */
async function pickRefsDir() {
  const r = await dialog.showOpenDialog(win, { title: tr(lang, 'refs'), defaultPath: refsLib.getRefsDir(prefsFile) || undefined, properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return;
  const dir = r.filePaths[0];
  if (!refsLib.isRefsDir(dir)) { dialog.showMessageBox(win, { type: 'warning', message: tr(lang, 'dlg.notRefs'), detail: dir, buttons: [tr(lang, 'dlg.ok')] }); return; }
  refsLib.setRefsDir(prefsFile, dir);
  dialog.showMessageBox(win, { message: tr(lang, 'dlg.refsSet', { n: refsLib.loadRefs(dir).items.length }), detail: dir, buttons: [tr(lang, 'dlg.ok')] });
}

/* ---------- 메뉴 ---------- */
const clickEditor = id => win?.webContents.executeJavaScript(`document.getElementById(${JSON.stringify(id)})?.click()`).catch(() => {});
function runAction(a) {
  if (a.startsWith('recent:')) { const r = recent[+a.slice(7)]; if (r) openTarget({ dir: r.path, file: r.file }); return; }
  switch (a) {
    case 'new': return clickEditor('b-new');
    case 'open': return clickEditor('b-open');
    case 'save': return clickEditor('b-save');
    case 'saveas': return clickEditor('b-saveas');
    case 'reveal': if (current) shell.openPath(current.dir); return;
    case 'refs-dir': return pickRefsDir();
    case 'recent-clear': recent = []; try { recentLib.save(recentFile, recent); } catch { } app.clearRecentDocuments(); return buildMenu();
    case 'quit': return app.quit();
    case 'reload': return win?.webContents.reload();
    case 'devtools': return win?.webContents.toggleDevTools();
    case 'site': return shell.openExternal(SITE);
    case 'update': return updater?.check(true).then(st => { if (st?.state === 'dev' || st?.state === 'test') sendUpdate({ ...st, manual: true }); }); // 결과는 편집기가 보여 준다
    case 'about': return dialog.showMessageBox(win, { title: tr(lang, 'about'), message: tr(lang, 'dlg.about', { v: app.getVersion() }), buttons: [tr(lang, 'dlg.ok')] });
  }
}
// 편집기가 이미 Ctrl+S·Ctrl+O를 처리하므로 그 단축키는 메뉴에 표시만 하고 가로채지 않는다 (두 번 저장 방지)
const PAGE_KEYS = new Set(['save', 'saveas', 'open']);
function toElectron(items) {
  return items.map(({ tip, action, submenu, ...m }) => ({
    ...m,
    ...(tip ? { toolTip: tip } : {}), // 메뉴 말풍선 (맥)
    ...(PAGE_KEYS.has(action) ? { registerAccelerator: false } : {}),
    ...(submenu ? { submenu: toElectron(submenu) } : {}),
    ...(action ? { click: () => runAction(action) } : {}),
  }));
}
function buildMenu() {
  const isMac = process.platform === 'darwin';
  const t = toElectron(menuTemplate(lang, { recent, isMac, hasFolder: !!current }));
  if (isMac) t.unshift({ role: 'appMenu' });
  Menu.setApplicationMenu(Menu.buildFromTemplate(t));
  win?.webContents.send('nado:menu-changed');
}
// 편집기의 글자 메뉴(홈·파일·편집·보기)에 넣을 앱 전용 항목. 윈도우에서는 창의 기본 메뉴 줄을 숨기고(단축키는 그대로) 편집기 메뉴 하나만 보인다.
// 편집기에 이미 있는 것(새 화·열기·저장·다른 이름)은 뺀다. 돌려주는 값: [{ group: file|edit|view|help, label, tip, kbd, action, enabled }]
const EDITOR_HAS = new Set(['new', 'open', 'save', 'saveas']);
function appMenuItems() {
  const groups = ['file', 'edit', 'view', 'help'], out = [];
  const kbd = a => (a || '').replace('CmdOrCtrl', 'Ctrl');
  const walk = (items, group, prefix = '') => {
    for (const m of items) {
      if (m.type === 'separator') continue;
      if (m.submenu) { walk(m.submenu, group, m.label + ': '); continue; }
      if (m.enabled === false && !m.action && !m.role) continue;
      const action = m.action || (m.role ? 'role:' + m.role : '');
      if (!action || EDITOR_HAS.has(action)) continue;
      out.push({ group, label: prefix + m.label, tip: m.tip || '', kbd: kbd(m.accelerator), action, enabled: m.enabled !== false });
    }
  };
  menuTemplate(lang, { recent, isMac: process.platform === 'darwin', hasFolder: !!current }).forEach((g, i) => walk(g.submenu, groups[i]));
  return out;
}
const ROLE_RUN = {
  undo: wc => wc.undo(), redo: wc => wc.redo(), cut: wc => wc.cut(), copy: wc => wc.copy(), paste: wc => wc.paste(), selectAll: wc => wc.selectAll(),
  zoomIn: wc => wc.setZoomLevel(wc.getZoomLevel() + 0.5), zoomOut: wc => wc.setZoomLevel(wc.getZoomLevel() - 0.5), resetZoom: wc => wc.setZoomLevel(0),
  togglefullscreen: () => win?.setFullScreen(!win.isFullScreen()),
};
function runMenuAction(a) {
  a = String(a || '');
  if (a.startsWith('role:')) { const f = ROLE_RUN[a.slice(5)]; if (f && win) f(win.webContents); return; }
  runAction(a);
}

/* ---------- 테마 ---------- */
function applyTheme(v) {
  theme = themeLib.normalize(v);
  nativeTheme.themeSource = themeLib.nativeOf(theme);
  if (win) win.setBackgroundColor(themeLib.bgFor(theme, nativeTheme.shouldUseDarkColors));
  try { if (prefsFile && themeLib.loadTheme(prefsFile) !== theme) themeLib.saveTheme(prefsFile, theme); } catch { /* 무시 */ }
}

function sendUpdate(st) { try { win?.webContents.send('nado:update', st); } catch { /* 창이 없으면 무시 */ } }

/* ---------- 저장하고 닫기: 편집기 저장 함수(setSaver)를 불러 결과를 기다린다 ---------- */
const saveWaits = new Map();
let saveSeq = 0;
function askEditorSave() {
  return new Promise(res => { const id = ++saveSeq; saveWaits.set(id, res); win.webContents.send('nado:save-now', id); });
}

/* ---------- 디스크 창구 (preload.js → 여기) ---------- */
const wrap = fn => async (e, ...a) => {
  if (!win || e.sender !== win.webContents || !e.senderFrame?.url.startsWith(ORIGIN + '/')) return { error: { code: 'NotAllowed', message: '허용되지 않은 화면이에요.' } };
  try { return { value: await fn(...a) }; }
  catch (err) { return { error: { code: err.code === 'ENOENT' ? 'NotFound' : (err.code || 'Error'), message: err.message } }; }
};
const topNdc = rel => typeof rel === 'string' && /^[^\\/]+\.ndc$/i.test(rel);
function registerIpc() {
  ipcMain.handle('nado:pick', wrap(async () => {
    const r = await dialog.showOpenDialog(win, { title: tr(lang, 'dlg.pick'), buttonLabel: tr(lang, 'dlg.pickBtn'), defaultPath: current?.dir, properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    const root = guard.addRoot(r.filePaths[0]);
    remember(root.path, '');
    return { id: root.id, name: root.name };
  }));
  // 자동 복구 초안: 쓰기·모두 읽기는 비동기, 지우기는 창이 닫힐 때도 끝나도록 동기 (lib/drafts.js)
  ipcMain.handle('nado:draft-put', wrap((k, v) => drafts.put(k, v)));
  ipcMain.handle('nado:draft-all', wrap(() => drafts.all()));
  ipcMain.on('nado:draft-del', (e, k) => { try { e.returnValue = !!(String(e.senderFrame?.url || '').startsWith(ORIGIN + '/') && drafts.del(k)); /* 창이 닫히는 중(win 없음)에도 지운다 */ } catch { e.returnValue = false; } });
  ipcMain.handle('nado:stat', wrap((id, rel) => guard.stat(id, rel)));
  ipcMain.handle('nado:list', wrap((id, rel) => guard.list(id, rel)));
  ipcMain.handle('nado:read', wrap((id, rel) => {
    const v = guard.read(id, rel);
    if (topNdc(rel)) remember(guard.roots.get(id), rel); // 연 화를 최근 작품에 기억
    return { data: new Uint8Array(v.data), mtime: v.mtime, type: v.type };
  }));
  ipcMain.handle('nado:write', wrap((id, rel, data, note) => {
    if (typeof rel === 'string' && !/[\/]/.test(rel)) watcher.markOwn(rel); // 내가 쓴 건 바깥 변경으로 치지 않는다
    const r = guard.write(id, rel, data, new Date(), typeof note === 'string' ? note : '');
    if (topNdc(rel)) remember(guard.roots.get(id), rel);
    return r;
  }));
  ipcMain.handle('nado:mkdir', wrap((id, rel) => guard.mkdir(id, rel)));
  ipcMain.handle('nado:remove', wrap((id, rel) => { if (typeof rel === 'string' && !/[\/]/.test(rel)) watcher.markOwn(rel); return guard.remove(id, rel, new Date()); }));
  ipcMain.handle('nado:backups', wrap((id, file) => guard.backups(id, file)));
  ipcMain.handle('nado:read-backup', wrap((id, name) => { const v = guard.readBackup(id, name); return { data: new Uint8Array(v.data), type: v.type }; }));
  const fromEditor = e => e.sender === win?.webContents && e.senderFrame?.url.startsWith(ORIGIN + '/');
  // 끌어다 놓은 .ndc: preload가 준 경로를 다시 확인(.ndc 파일인지)한 뒤 그 작품 폴더를 연다
  ipcMain.on('nado:drop', (e, p) => { if (!fromEditor(e) || typeof p !== 'string') return; const t = findOpenTarget(['', p]); if (t && t.file) openTarget(t); });
  ipcMain.on('nado:show-folder', e => { if (fromEditor(e) && current) shell.openPath(current.dir); });
  ipcMain.on('nado:save-result', (e, id, ok) => { const cb = saveWaits.get(id); if (cb && fromEditor(e)) { saveWaits.delete(id); cb(!!ok); } });
  // 내 Claude 연결: 이 컴퓨터의 Claude Code를 사용자 구독 로그인으로 (lib/claude.js)
  ipcMain.handle('nado:claude-status', wrap(() => claude.status()));
  ipcMain.handle('nado:claude-sample', wrap(req => claude.sample(req)));
  ipcMain.handle('nado:claude-connect', wrap(async () => {
    if (!claude.findExe()) {
      const c = await dialog.showMessageBox(win, { type: 'info', message: tr(lang, 'dlg.noClaude'), detail: tr(lang, 'dlg.noClaude.detail'), buttons: [tr(lang, 'dlg.getClaude'), tr(lang, 'dlg.cancel')], defaultId: 0, cancelId: 1, noLink: true });
      if (c.response === 0) shell.openExternal('https://claude.ai/download');
      return claude.status({ fresh: true });
    }
    const c = await dialog.showMessageBox(win, { type: 'info', message: tr(lang, 'dlg.login'), detail: tr(lang, 'dlg.login.detail'), buttons: [tr(lang, 'dlg.loginGo'), tr(lang, 'dlg.cancel')], defaultId: 0, cancelId: 1, noLink: true });
    if (c.response !== 0) return claude.status({ fresh: true });
    return claude.connect();
  }));
  ipcMain.handle('nado:refs', wrap(() => refsLib.loadRefs(refsLib.getRefsDir(prefsFile))));
  // Google 로그인: 기본 브라우저 + 루프백(lib/google.js). 결과 { code, verifier, redirectUri } (서버가 구글과 바꿈)
  ipcMain.handle('nado:google-login', wrap(() => googleLogin({ openExternal: u => shell.openExternal(u) })));
  // 결제 페이지는 크롬으로 (없으면 기본 브라우저, 편집기가 안내). https 만
  ipcMain.handle('nado:open-chrome', wrap(url => { /* 보낸 화면 확인은 wrap 이 한다 (예전엔 fromEditor(undefined)로 늘 막혀 크롬이 안 열렸음, 보안 점검 12-04) */ if (!/^https:\/\//i.test(String(url))) throw new Error('bad url'); if (openInChrome(String(url))) return { chrome: true }; shell.openExternal(String(url)); return { chrome: false }; }));
  ipcMain.handle('nado:app-menu', wrap(() => appMenuItems()));
  // 비밀(나도 AI 토큰): 편집기가 켜질 때 한 번에 읽어야 해서 읽기는 sendSync. 못 쓰는 컴퓨터면 '' / false
  ipcMain.on('nado:secret-get', (e, k) => { e.returnValue = fromEditor(e) && secrets ? secrets.get(String(k)) : ''; });
  ipcMain.handle('nado:secret-set', wrap((k, v) => !!secrets?.set(String(k), v)));
  // 인쇄·PDF로 저장: 보이지 않는 창에서 A4 PDF로 만들고 저장 위치를 묻는다 (저장한 파일 이름, 취소면 null)
  ipcMain.handle('nado:print-pdf', wrap(req => printLib.printPdf(req, { BrowserWindow, dialog, parent: win, defaultDir: current?.dir })));
  ipcMain.on('nado:menu-run', (e, a) => { if (fromEditor(e)) runMenuAction(a); });
  // 자동 업데이트: 지금 상태 / 지금 확인 / 받은 새 버전으로 다시 시작 (편집기가 저장을 끝낸 뒤 부른다)
  ipcMain.handle('nado:update-state', wrap(() => updater ? updater.state() : { state: 'idle' }));
  ipcMain.handle('nado:update-check', wrap(() => updater ? updater.check(true) : { state: 'idle' }));
  ipcMain.handle('nado:update-restart', wrap(async () => {
    if (!updater || !win) return { restarted: false, reason: 'none' };
    // 한 번 더 확인: 저장 안 한 글·도는 AI 일이 있으면 다시 시작하지 않는다 (설치 프로그램이 창을 닫으므로)
    let busy = true; try { busy = !!(await win.webContents.executeJavaScript('!!(window.nadoIsDirty?.() || window.nadoAiBusy?.())')); } catch { }
    if (busy) return { restarted: false, reason: 'busy' };
    return { restarted: updater.restart() };
  }));
  ipcMain.on('nado:claude-cancel', e => { if (fromEditor(e)) claude.cancel(); });
  // 편집기가 테마를 바꾸면(시작할 때 한 번 + 설정에서) 창·메뉴·대화상자도 맞춘다
  ipcMain.on('nado:theme', (e, v) => { if (fromEditor(e)) applyTheme(v); });
  ipcMain.on('nado:lang', (e, l) => { if (e.sender === win?.webContents && (l === 'ko' || l === 'en') && l !== lang) { lang = l; buildMenu(); } });
}

/* ---------- 편집기 내보내기: nado://app/ 아래에는 편집기·웹툰뷰어와 연결 코드만 있다 ---------- */
// 화면 HTML 은 콘텐츠 보안 정책과 함께 (작품 파일에 섞여 온 스크립트가 돌지 못하게, 보안 점검 4)
const htmlRes = html => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': cspFor(html, ORIGIN) } });
function registerProtocol() {
  protocol.handle('nado', req => {
    const u = new URL(req.url);
    if (u.host !== 'app') return new Response('', { status: 404 });
    if (u.pathname === '/' || u.pathname === '/nadoboard.html') {
      const html = fs.readFileSync(EDITOR, 'utf8').replace(/<head[^>]*>/i, m => `${m}\n<script src="${ORIGIN}/desktop-shim.js"></script>`);
      return htmlRes(html);
    }
    // 웹툰뷰어: 편집기의 [웹툰뷰어로 보기] 창 안에서 연다 (작품은 편집기가 넘겨준다)
    if (u.pathname === '/viewer.html') return htmlRes(fs.readFileSync(path.join(path.dirname(EDITOR), 'viewer.html'), 'utf8'));
    if (u.pathname === '/desktop-shim.js') return new Response(fs.readFileSync(SHIM), { headers: { 'content-type': 'text/javascript; charset=utf-8' } });
    // 그림 도구 (가운데 [그림판]·컷 [그리기]·[펜]·말풍선): 정해진 파일과 vendor/jszip·klecks 아래만 (.. 금지)
    const TOOL = /^\/(pen\.html|draw\.html|balloon\.html|ndx-core\.js|ndc-master\.js|video\/(?:editor\.html|editor-core\.js|animatic-core\.js)|vendor\/(?:jszip|klecks)\/[\w./-]+)$/;
    const m = TOOL.exec(decodeURIComponent(u.pathname));
    if (m && !m[1].includes('..')) {
      const f = path.join(path.dirname(EDITOR), ...m[1].split('/'));
      if (fs.existsSync(f)) {
        const ext = path.extname(f).toLowerCase(), type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm' }[ext] || 'application/octet-stream';
        if (ext === '.html') return htmlRes(fs.readFileSync(f, 'utf8'));
        return new Response(fs.readFileSync(f), { headers: { 'content-type': type } });
      }
    }
    return new Response('', { status: 404 });
  });
}

/* ---------- 창 ---------- */
function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 920, minWidth: 720, minHeight: 500, title: '나도보드', icon: path.join(__dirname, 'lib', 'app-icon.png'), show: false, backgroundColor: themeLib.bgFor(theme, nativeTheme.shouldUseDarkColors),
    webPreferences: { additionalArguments: [`--nado-version=${app.getVersion()}`], preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: false },
  });
  // 윈도우·리눅스: 기본 메뉴 줄은 숨긴다 (편집기의 글자 메뉴 하나만, 단축키는 그대로 동작). Alt를 눌러도 다시 나오지 않는다
  if (process.platform !== 'darwin') { win.setAutoHideMenuBar(false); win.setMenuBarVisibility(false); }
  const wc = win.webContents;
  wc.setWindowOpenHandler(({ url }) => { if (/^https:\/\//i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  wc.on('will-navigate', (e, to) => { if (!to.startsWith(ORIGIN + '/')) { e.preventDefault(); if (/^https:\/\//i.test(to)) shell.openExternal(to); } });
  // 오른쪽 클릭 메뉴: 글 칸에서 붙여넣기 등 (편집기가 그림·컷 위에서 자기 메뉴를 띄우면 그쪽이 먼저)
  wc.on('context-menu', (_e, p) => { const t = contextTemplate(lang, p); if (t.length) Menu.buildFromTemplate(t).popup({ window: win }); });
  wc.on('will-redirect', (e, to) => { if (!to.startsWith(ORIGIN + '/') && e.isMainFrame) e.preventDefault(); });
  // 저장 안 한 내용이 있으면 편집기가 닫기·새로 고침을 막는다 → 운영체제 대화상자로 묻는다 (저장하고 닫기 / 저장 안 하고 닫기 / 취소)
  let closing = false;
  win.on('close', () => { closing = true; });
  wc.on('will-prevent-unload', e => {
    const wasClosing = closing; closing = false;
    const c = dialog.showMessageBoxSync(win, { type: 'question', message: tr(lang, 'dlg.unsaved'), detail: tr(lang, 'dlg.unsaved.detail'), buttons: [tr(lang, 'dlg.saveClose'), tr(lang, 'dlg.discard'), tr(lang, 'dlg.cancel')], defaultId: 0, cancelId: 2, noLink: true });
    if (c === 1) { e.preventDefault(); return; }
    if (c === 0) askEditorSave().then(ok => { if (ok && win) { if (wasClosing) win.close(); else wc.reload(); } });
  });
  wc.on('did-finish-load', async () => {
    try { const l = await wc.executeJavaScript(`(JSON.parse(localStorage.getItem('nadoboard-prefs') || '{}').lang) || 'ko'`); if (l === 'ko' || l === 'en') { lang = l; buildMenu(); } } catch { }
    if (pendingOpen) { const t = pendingOpen; pendingOpen = null; openTarget(t); }
    // 띄워 보기 시험 (NADO_SMOKE=1): 편집기가 떴는지, 화면에 Node가 없는지 찍고 끝낸다
    if (process.env.NADO_SMOKE) {
      await new Promise(r => setTimeout(r, +process.env.NADO_SMOKE_WAIT || 2500));
      if (process.env.NADO_SMOKE_JS) { await wc.executeJavaScript(process.env.NADO_SMOKE_JS).catch(() => {}); await new Promise(r => setTimeout(r, 300)); }
      const r = await wc.executeJavaScript(`({ title: document.title, picker: typeof showDirectoryPicker, bridge: Object.keys(window.nadoDesktop || {}).join(','), node: typeof require + '/' + typeof process, open: !!document.getElementById('b-open'), desk: (typeof renderDesktop === 'function' && renderDesktop(), document.getElementById('desk-ver')?.textContent || ''), ver: window.nadoDesktop?.version, theme: document.documentElement.getAttribute('data-theme') || 'system', bg: getComputedStyle(document.body).backgroundColor, dialog: [...document.querySelectorAll('dialog[open]')].map(d => d.innerText.trim().slice(0, 80)).join(' | '), canFolder: typeof canFolder === 'function' && canFolder() })`).catch(e => ({ error: e.message }));
      console.log('NADO_SMOKE ' + JSON.stringify({ ...r, menu: Menu.getApplicationMenu()?.items.map(i => i.label).join('/'), winBg: win?.getBackgroundColor(), osDark: nativeTheme.shouldUseDarkColors }));
      setTimeout(() => app.exit(0), 300);
    }
  });
  // 시험판: 창 제목에 [시험판]을 붙여 정식판과 헷갈리지 않게
  if (TEST_BUILD) win.on('page-title-updated', (e, t) => { e.preventDefault(); win.setTitle(t + ' [시험판]'); });
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => { win = null; });
  win.loadURL(ORIGIN + '/nadoboard.html');
}

/* ---------- 시작 ---------- */
// 개발판은 설치판과 기록·"한 개만 켜기"를 따로 쓴다 (개발판을 켜도 설치판 창에 파일이 넘어가지 않게)
// NADO_USER_DATA: 점검·시험 때 기록 폴더를 따로 (대표님 실제 최근 작품을 건드리지 않게)
if (process.env.NADO_USER_DATA) app.setPath('userData', process.env.NADO_USER_DATA);
else if (!app.isPackaged) app.setPath('userData', app.getPath('userData') + '-dev');
// 시험판은 이름부터 달라 기록 폴더가 따로지만, 혹시 이름이 같아져도 섞이지 않게 한 번 더 나눈다
else if (TEST_BUILD) app.setPath('userData', app.getPath('userData') + channelLib.TEST.suffix);
// 창의 앱 ID = 설치기가 바로 가기에 적는 앱 ID(package.json build.appId). 같아야 작업 표시줄 고정 아이콘과 켜진 창이 한 아이콘으로 묶이고 판을 올려도 고정이 남는다
if (app.isPackaged && process.platform === 'win32') app.setAppUserModelId(process.env.NADO_APP_ID || channelLib.appIdOf(PKG));
if (!app.requestSingleInstanceLock()) app.quit();
else {
  // 이미 켜져 있을 때 .ndc를 두 번 누르면 새로 켜지지 않고 지금 창에서 연다
  app.on('second-instance', (_e, argv, cwd) => { const t = findOpenTarget(argv, cwd); if (t) openTarget(t); else if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  // 맥: 파인더에서 .ndc를 열 때
  app.on('open-file', (e, p) => { e.preventDefault(); const t = findOpenTarget(['', p]); if (t) { if (app.isReady()) openTarget(t); else pendingOpen = t; } });
  app.whenReady().then(() => {
    recentFile = path.join(app.getPath('userData'), 'recent.json');
    prefsFile = path.join(app.getPath('userData'), 'desktop.json');
    drafts = createDrafts(path.join(app.getPath('userData'), 'drafts'));
    secrets = createSecrets(path.join(app.getPath('userData'), 'secrets.json'), require('electron').safeStorage);
    applyTheme(themeLib.loadTheme(prefsFile));
    nativeTheme.on('updated', () => { if (win && theme === 'system') win.setBackgroundColor(themeLib.bgFor(theme, nativeTheme.shouldUseDarkColors)); });
    recent = recentLib.existing(recentLib.load(recentFile));
    session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'clipboard-sanitized-write' || perm === 'fullscreen'));
    registerProtocol();
    registerIpc();
    buildMenu();
    pendingOpen = pendingOpen || findOpenTarget(process.argv.slice(app.isPackaged ? 0 : 1));
    createWindow();
    // 시험판은 자동 업데이트를 하지 않는다 (정식판 새 버전으로 바뀌면 비교할 수 없다). 편집기에는 '개발판'과 같은 안내
    updater = setupUpdater({ app, send: sendUpdate, disabled: TEST_BUILD });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
  app.on('activate', () => { if (!win && app.isReady()) createWindow(); });
}
