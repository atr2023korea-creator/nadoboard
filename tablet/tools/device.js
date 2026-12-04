// 연결된 태블릿(USB 디버깅)의 나도보드 앱 화면에 명령을 보내는 도우미. 디버그 apk에서만 된다(웹뷰 원격 디버깅).
// 앱이 직접 파일을 쓰게 해서(안드로이드 11+ 에서 앱 파일이 되도록) 작품·레퍼런스를 옮길 때 쓴다.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const win = process.platform === 'win32';
const APP = 'com.atrnova.nadoboard', PORT = +process.env.NADO_CDP_PORT || 9334; // 휴대폰 시험이 9334를 쓰고 있으면 다른 번호로
function adbPath() {
  const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, win && process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'), !win && path.join(process.env.HOME || '', 'Library/Android/sdk')].filter(Boolean).find(p => fs.existsSync(p));
  return sdk ? path.join(sdk, 'platform-tools', win ? 'adb.exe' : 'adb') : 'adb';
}
const adb = (...a) => execFileSync(adbPath(), a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));

// 앱을 켜고 화면 연결을 연다 → evaluate(식) 함수를 돌려준다
async function connect() {
  let pid = '';
  try { pid = adb('shell', 'pidof', APP); } catch { /* 꺼져 있음 */ }
  if (!pid) { adb('shell', 'monkey', '-p', APP, '-c', 'android.intent.category.LAUNCHER', '1'); for (let i = 0; i < 20 && !pid; i++) { await sleep(500); try { pid = adb('shell', 'pidof', APP); } catch { /* 아직 */ } } await sleep(2500); }
  if (!pid) throw new Error('나도보드 앱을 켜지 못했어요. 태블릿 연결(USB 디버깅)과 앱 설치를 확인해 주세요.');
  try { adb('forward', '--remove', 'tcp:' + PORT); } catch { /* 없음 */ }
  adb('forward', 'tcp:' + PORT, 'localabstract:webview_devtools_remote_' + pid.split(/\s+/)[0]);
  let page = null; // 앱이 막 켜졌으면 화면이 준비될 때까지 잠깐 기다린다. 인쇄용 숨은 웹뷰(about:blank)보다 앱 화면을 먼저
  for (let i = 0; i < 20 && !page; i++) {
    try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).filter(p => p.type === 'page').sort((a, b) => (a.url === 'about:blank') - (b.url === 'about:blank'))[0]; } catch { /* 아직 */ }
    if (!page) await sleep(500);
  }
  if (!page) throw new Error('앱 화면을 찾지 못했어요.');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let n = 0; const wait = new Map();
  ws.onmessage = m => { const d = JSON.parse(m.data); const w = wait.get(d.id); if (w) { wait.delete(d.id); w(d); } };
  const evaluate = expression => new Promise((res, rej) => {
    const id = ++n;
    wait.set(id, d => d.result && d.result.exceptionDetails ? rej(new Error(d.result.exceptionDetails.exception?.description || 'error')) : res(d.result?.result?.value));
    ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
  });
  const close = () => { ws.close(); try { adb('forward', '--remove', 'tcp:' + PORT); } catch { /* 무시 */ } };
  return { evaluate, close };
}

// 파일 여러 개를 앱의 문서 폴더에 쓴다: items = [{ p: 'NadoBoard/...', d: base64 }], overwrite=false 면 있는 파일은 건너뜀
async function writeFiles(evaluate, items, { overwrite = false } = {}) {
  const out = [];
  for (let i = 0; i < items.length; i += 20) { // 한 번에 너무 크지 않게 나눠 보낸다
    const part = items.slice(i, i + 20);
    out.push(...await evaluate(`(async()=>{const FS=Capacitor.Plugins.Filesystem;const r=[];for(const it of ${JSON.stringify(part)}){let ex=false;try{await FS.stat({path:it.p,directory:'DOCUMENTS'});ex=true}catch{}if(ex&&!${overwrite}){r.push('있음(건너뜀) '+it.p);continue}await FS.writeFile({path:it.p,data:it.d,directory:'DOCUMENTS',recursive:true});r.push((ex?'바꿈 ':'넣음 ')+it.p)}return r})()`));
  }
  return out;
}

module.exports = { connect, writeFiles, adb };
