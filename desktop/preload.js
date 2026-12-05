// 화면(편집기)과 메인 프로세스 사이의 좁은 창구. Node·Electron 기능은 화면에 직접 주지 않는다.
// 화면은 작품 폴더를 "번호(id) + 폴더 안 상대 경로"로만 가리킬 수 있다. 실제 경로는 메인 프로세스만 안다.
// 결과는 { value } 또는 { error: { code, message } } (shim.js가 브라우저와 같은 오류 모양으로 바꾼다).
// 편집기가 쓰는 이음새(nadoboard.html의 "데스크톱판" 부분): version·platform, setSaver, openDropped, showFolder.
'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');

const inv = (ch, ...a) => ipcRenderer.invoke('nado:' + ch, ...a);
// 내 Claude 창구: 실패는 { code, message }로 거절 (편집기가 code를 보고 안내)
const unwrap = p => p.then(r => { if (r && r.error) throw { code: r.error.code, message: r.error.message }; return r ? r.value : undefined; });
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
  tablet: false, // 태블릿판(tablet/)은 true — 편집기가 설정 줄 이름·터치 동작을 바꾼다
  pickFolder: () => inv('pick'),
  stat: (root, rel) => inv('stat', root, rel),
  list: (root, rel) => inv('list', root, rel),
  read: (root, rel) => inv('read', root, rel),
  // note: 마스터를 쓸 때 바꾼 내용(백업 이름에 붙음, 비우면 저절로). 결과 { backup, moved }
  write: (root, rel, data, note) => inv('write', root, rel, data, note),
  // 되돌리기(이전 목차로 되돌리기): 한 파일의 백업 목록 [{ name, time, note }] 새것부터, 백업 하나 읽기 { data }
  backups: (root, file) => inv('backups', root, file),
  readBackup: (root, name) => inv('read-backup', root, name),
  mkdir: (root, rel) => inv('mkdir', root, rel),
  // 자동 복구 초안 (기록 폴더에 파일로, 정전·강제 종료에도 남게): 쓰기, 모두 읽기 [{ key, data }], 지우기(동기)
  draftPut: (key, data) => unwrap(inv('draft-put', String(key), String(data))),
  draftAll: () => unwrap(inv('draft-all')),
  draftDel: key => { try { return !!ipcRenderer.sendSync('nado:draft-del', String(key)); } catch { return false; } },
  remove: (root, rel) => inv('remove', root, rel), // 지우기 (먼저 .nado-backup/ 에 남김)
  setLang: lang => ipcRenderer.send('nado:lang', String(lang)),
  setTheme: theme => ipcRenderer.send('nado:theme', String(theme)),
  setSaver: fn => { saver = typeof fn === 'function' ? fn : null; },
  // 끌어다 놓은 .ndc: 실제 경로는 여기서만 알아내 메인에 넘긴다 (메인이 .ndc인지, 있는지 다시 확인)
  openDropped: file => { try { const p = webUtils.getPathForFile(file); if (p) ipcRenderer.send('nado:drop', p); } catch { /* 무시 */ } },
  showFolder: () => ipcRenderer.send('nado:show-folder'),
  // 내 Claude 연결 (이 컴퓨터의 Claude Code, 사용자 구독 로그인)
  sample: req => unwrap(inv('claude-sample', req)),
  claudeStatus: () => unwrap(inv('claude-status')),
  connectClaude: () => unwrap(inv('claude-connect')),
  cancelSample: () => ipcRenderer.send('nado:claude-cancel'),
  // 나도 AI Google 로그인: 기본 브라우저에서 고르고 { code, verifier, redirectUri } (편집기가 서버로 보냄)
  googleLogin: () => unwrap(inv('google-login')),
  openChrome: url => unwrap(inv('open-chrome', String(url))), // 결제 페이지를 크롬으로 → { chrome: true|false }
  // 레퍼런스 보관함 (그림체 고르기): { items } — 작은 그림은 data: 주소
  refs: () => unwrap(inv('refs')),
  // 앱 메뉴 항목 (최근 작품·폴더 열기·보관함 폴더·되돌리기·확대·전체 화면·도움말 등): 편집기 글자 메뉴에 넣는다
  appMenu: () => unwrap(inv('app-menu')),
  // 인쇄·PDF로 저장: { html, name, landscape, header } → 저장한 파일 이름 (취소면 null)
  printPdf: req => unwrap(inv('print-pdf', req)),
  runMenu: action => ipcRenderer.send('nado:menu-run', String(action)),
  // 비밀(나도 AI 토큰)은 운영체제 암호화로: secretGet 은 바로 값(못 쓰면 ''), secretSet 은 저장했으면 true
  secretGet: key => { try { return String(ipcRenderer.sendSync('nado:secret-get', String(key)) || ''); } catch { return ''; } },
  secretSet: (key, value) => unwrap(inv('secret-set', String(key), String(value ?? ''))),
  // 자동 업데이트: 상태 { state, version, pct, message, manual }. 다시 시작은 편집기가 저장을 끝낸 뒤에만
  updateState: () => unwrap(inv('update-state')),
  updateCheck: () => unwrap(inv('update-check')),
  updateRestart: () => unwrap(inv('update-restart')),
  onUpdate: cb => { ipcRenderer.removeAllListeners('nado:update'); ipcRenderer.on('nado:update', (_e, v) => cb(v)); },
  onMenu: cb => { ipcRenderer.removeAllListeners('nado:menu-changed'); ipcRenderer.on('nado:menu-changed', () => cb()); },
  // 메인이 "이 작품을 열어 줘"(최근 작품, 파일 두 번 누르기, 놓기) / "바깥에서 바뀌었어"라고 할 때
  onOpen: cb => { ipcRenderer.removeAllListeners('nado:open'); ipcRenderer.on('nado:open', (_e, v) => cb(v)); },
  onExternal: cb => { ipcRenderer.removeAllListeners('nado:external'); ipcRenderer.on('nado:external', (_e, v) => cb(v)); },
});
