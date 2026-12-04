// 인쇄·PDF로 저장: 편집기가 만든 인쇄용 HTML(그림은 data: 주소)을 보이지 않는 창에 열어 A4 PDF로 저장한다.
// 머리글(작품명·화)과 쪽 번호는 Chromium 의 printToPDF 머리글·바닥글로 넣는다. 표지(첫 장)에도 들어간다.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// PDF 창이 읽어도 되는 주소: 이 인쇄 파일 하나와 data: 그림
const allowUrl = (u, self) => u === self || /^data:/i.test(u) || u === 'about:blank';
const safeName = s => (String(s || '').replace(/[\\/:*?"<>|\r\n]+/g, '_').trim() || 'nado').slice(0, 120);

function pdfOptions({ landscape, header }) {
  return {
    pageSize: 'A4', landscape: !!landscape, printBackground: true, preferCSSPageSize: false,
    displayHeaderFooter: true,
    headerTemplate: `<div style="font-size:8px;width:100%;padding:0 16mm;color:#555;font-family:sans-serif">${esc(header)}</div>`,
    footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;font-family:sans-serif"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
    margins: { marginType: 'custom', top: 0.7, bottom: 0.65, left: 0.63, right: 0.63 },
  };
}

// req: { html, name, landscape, header } · deps: { BrowserWindow, dialog, parent, defaultDir }
async function printPdf(req, { BrowserWindow, dialog, parent, defaultDir }) {
  if (!req || typeof req.html !== 'string' || req.html.length > 200 * 1024 * 1024) throw Object.assign(new Error('인쇄할 내용이 없어요.'), { code: 'BadInput' });
  const tmp = path.join(os.tmpdir(), `nado-print-${process.pid}-${Date.now()}.html`);
  fs.writeFileSync(tmp, req.html, 'utf8');
  // 스크립트·바깥 연결 없이 그리기만 하는 창
  // 따로 떼어 낸 세션(메모리)에서: 이 임시 파일과 data: 그림 말고는 아무것도 읽지 않는다 (2026-12-04 보안 점검 7: 다른 로컬 파일·인터넷 주소 막기)
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false, contextIsolation: true, nodeIntegration: false, partition: `nado-print-${process.pid}-${Date.now()}` } });
  const self = require('url').pathToFileURL(tmp).href;
  w.webContents.session.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !allowUrl(d.url, self) }));
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', e => e.preventDefault());
  try {
    await w.loadFile(tmp);
    const pdf = await w.webContents.printToPDF(pdfOptions(req));
    // 띄워 보기 시험(NADO_SMOKE_PDF=저장할 경로)에서는 묻지 않고 그 자리에 저장
    if (process.env.NADO_SMOKE && process.env.NADO_SMOKE_PDF) { fs.writeFileSync(process.env.NADO_SMOKE_PDF, pdf); return path.basename(process.env.NADO_SMOKE_PDF); }
    const r = await dialog.showSaveDialog(parent, { defaultPath: path.join(defaultDir || '', safeName(req.name) + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, pdf);
    return path.basename(r.filePath);
  } finally {
    try { w.destroy(); } catch { }
    try { fs.unlinkSync(tmp); } catch { }
  }
}

module.exports = { printPdf, pdfOptions, safeName, allowUrl };
