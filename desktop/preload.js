// 화면(편집기)과 메인 프로세스 사이의 좁은 창구. Node·Electron 기능은 화면에 직접 주지 않는다.
// 화면은 작품 폴더를 "번호(id) + 폴더 안 상대 경로"로만 가리킬 수 있다. 실제 경로는 메인 프로세스만 안다.
// 결과는 { value } 또는 { error: { code, message } } (shim.js가 브라우저와 같은 오류 모양으로 바꾼다).
// 편집기가 쓰는 이음새(nadoboard.html의 "데스크톱판" 부분): version·platform, setSaver, openDropped, showFolder.
'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const inv = (ch, ...a) => ipcRenderer.invoke('nado:' + ch, ...a);
const arg = k => (process.argv.find(a => a.startsWith(`--nado-${k}=`)) || '').split('=').slice(1).join('=');
let saver = null;
// 메인이 "저장하고 닫기"를 고르면: 편집기 저장 함수를 불러 결과(저장돼서 dirty가 풀렸는지)를 돌려준다
ipcRenderer.on('nado:save-now', async (_e, reqId) => {
  let ok = false;
  try { ok = saver ? !!(await saver()) : false; } catch { ok = false; }
  ipcRenderer.send('nado:save-result', reqId, ok);
});

contextBridge.exposeInMainWorld('nadoDesktop', {
  version: arg('version'),
  platform: process.platform,
  pickFolder: () => inv('pick'),
  stat: (root, rel) => inv('stat', root, rel),
  list: (root, rel) => inv('list', root, rel),
  read: (root, rel) => inv('read', root, rel),
  write: (root, rel, data) => inv('write', root, rel, data),
  mkdir: (root, rel) => inv('mkdir', root, rel),
  setLang: lang => ipcRenderer.send('nado:lang', String(lang)),
  setTheme: theme => ipcRenderer.send('nado:theme', String(theme)),
  setSaver: fn => { saver = typeof fn === 'function' ? fn : null; },
  // 끌어다 놓은 .ndc: 실제 경로는 여기서만 알아내 메인에 넘긴다 (메인이 .ndc인지, 있는지 다시 확인)
  openDropped: file => { try { const p = webUtils.getPathForFile(file); if (p) ipcRenderer.send('nado:drop', p); } catch { /* 무시 */ } },
  showFolder: () => ipcRenderer.send('nado:show-folder'),
  // 메인이 "이 작품을 열어 줘"(최근 작품, 파일 두 번 누르기, 놓기) / "바깥에서 바뀌었어"라고 할 때
  onOpen: cb => { ipcRenderer.removeAllListeners('nado:open'); ipcRenderer.on('nado:open', (_e, v) => cb(v)); },
  onExternal: cb => { ipcRenderer.removeAllListeners('nado:external'); ipcRenderer.on('nado:external', (_e, v) => cb(v)); },
});
