// 화면(편집기)과 메인 프로세스 사이의 좁은 창구. Node·Electron 기능은 화면에 직접 주지 않는다.
// 화면은 작품 폴더를 "번호(id) + 폴더 안 상대 경로"로만 가리킬 수 있다. 실제 경로는 메인 프로세스만 안다.
// 결과는 { value } 또는 { error: { code, message } } (shim.js가 브라우저와 같은 오류 모양으로 바꾼다).
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const inv = (ch, ...a) => ipcRenderer.invoke('nado:' + ch, ...a);
contextBridge.exposeInMainWorld('nadoDesktop', {
  platform: process.platform,
  pickFolder: () => inv('pick'),
  stat: (root, rel) => inv('stat', root, rel),
  list: (root, rel) => inv('list', root, rel),
  read: (root, rel) => inv('read', root, rel),
  write: (root, rel, data) => inv('write', root, rel, data),
  mkdir: (root, rel) => inv('mkdir', root, rel),
  setLang: lang => ipcRenderer.send('nado:lang', String(lang)),
  // 메인이 "이 작품을 열어 줘"라고 할 때 (최근 작품, 파일 두 번 누르기)
  onOpen: cb => { ipcRenderer.removeAllListeners('nado:open'); ipcRenderer.on('nado:open', (_e, v) => cb(v)); },
});
