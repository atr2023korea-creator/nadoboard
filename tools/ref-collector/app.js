// 레퍼런스 수집기 프로그램 창 (크롬이 아닌 별도 프로그램)
// 실행: npm run refs-app
// - 창은 수집기 화면(내 컴퓨터 127.0.0.1)만 연다. 다른 사이트로 가는 요청은 창에서 모두 막는다.
//   (사이트 그림은 수집기 서버가 진짜 그림인지 확인한 뒤 중계한다)
// - 새 창·팝업·다른 주소로 이동·내려받기·권한 요청(카메라 등)을 모두 거절한다.
'use strict';
const { app, BrowserWindow, session, Menu } = require('electron');
const { start } = require('./server');

function isLocal(url, base) {
  try { return new URL(url).origin === new URL(base).origin; } catch { return false; }
}

async function main() {
  const { url } = await start(0);
  const ses = session.defaultSession;
  // 창이 내 컴퓨터 서버 말고 다른 곳에 요청하지 못하게 (devtools 내부 주소는 허용)
  ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !(isLocal(d.url, url) || /^(devtools|chrome-extension|data|blob):/.test(d.url)) }));
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(perm === 'clipboard-sanitized-write'));
  ses.on('will-download', e => e.preventDefault());

  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1200, height: 900, title: '나도보드 레퍼런스 수집기', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: false },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, to) => { if (!isLocal(to, url)) e.preventDefault(); });
  win.webContents.on('will-redirect', (e, to) => { if (!isLocal(to, url)) e.preventDefault(); });
  // 화면 오류는 터미널에 남긴다 (문제 찾기용)
  win.webContents.on('console-message', (e, level, message, line) => { if (level >= 2) console.log(`[화면 오류] ${message} (${line}줄)`); });
  win.webContents.on('render-process-gone', (e, d) => console.log(`[화면 멈춤] ${d.reason}`));
  console.log(`수집기 창: ${url}`);
  await win.loadURL(url);
}

app.whenReady().then(main);
app.on('window-all-closed', () => app.quit());
