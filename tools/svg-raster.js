// SVG → PNG (Electron 화면 없이). tools/build-icons.js 가 쓴다. 사용: electron tools/svg-raster.js <일감.json>
// 일감: [{ svg, size(또는 w·h), out }] — 크롬과 같은 그리기 엔진이라 글자 획 가장자리가 고르다.
'use strict';
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const jobs = JSON.parse(fs.readFileSync(process.argv[process.argv.length - 1], 'utf8'));
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true, sandbox: true } });
  await win.loadURL('data:text/html,<meta charset="utf-8">');
  for (const j of jobs) {
    const url = await win.webContents.executeJavaScript(`new Promise((ok, no) => {
      const im = new Image(); im.onerror = no;
      im.onload = () => { const c = document.createElement('canvas'); c.width = ${j.w || j.size}; c.height = ${j.h || j.size}; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, ${j.w || j.size}, ${j.h || j.size}); ok(c.toDataURL('image/png')); };
      im.src = 'data:image/svg+xml;base64,' + ${JSON.stringify(Buffer.from(j.svg).toString('base64'))};
    })`);
    fs.mkdirSync(path.dirname(j.out), { recursive: true });
    fs.writeFileSync(j.out, Buffer.from(url.split(',')[1], 'base64'));
  }
  app.quit();
}).catch(e => { console.error(e); app.exit(1); });
