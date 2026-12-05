// 자동 업데이트 (2026-12-04 대표님 "자동 업데이트 기능 넣자").
// GitHub 릴리스(atr2023korea-creator/nadoboard, latest)의 latest.yml 을 본다 → package.json build.publish.
// 켤 때(15초 뒤)와 4시간마다 확인 → 새 버전이 있으면 뒤에서 받는다 → 다 받으면 편집기에 알린다([지금 다시 시작]/[나중에]).
// [나중에]면 나도보드를 끌 때 설치된다(autoInstallOnAppQuit). [지금 다시 시작]은 편집기가 먼저 저장하고,
// AI 일이 도는 중이거나 저장하지 못하면 부르지 않는다 — 강제 종료하지 않는다.
// 서명: 설치 파일에 코드 서명이 없다. build.win.publisherName 을 두지 않으면 electron-updater 는 서명 검사를 하지 않고
// latest.yml 의 sha512 로 받은 파일을 확인한다(https). 그래서 서명 때문에 막히지 않는다.
'use strict';
const FIRST_CHECK = 15000, CHECK_EVERY = 4 * 3600 * 1000;

// send(state): 편집기에 상태를 알린다. state = { state: 'idle'|'checking'|'downloading'|'ready'|'latest'|'error'|'dev', version?, pct?, message?, manual? }
// disabled: 시험판(lib/channel.js) — 정식판 새 버전으로 바뀌지 않게 아예 확인하지 않는다
function setupUpdater({ app, send = () => { }, updater, disabled = false } = {}) {
  let st = { state: 'idle' };
  if (disabled || (!updater && !app.isPackaged && !process.env.NADO_UPDATE_DEV)) {
    st = { state: disabled ? 'test' : 'dev' };
    return { enabled: false, check: async () => ({ ...st, manual: true }), restart: () => false, state: () => st };
  }
  const au = updater || require('electron-updater').autoUpdater;
  au.autoDownload = true;
  au.autoInstallOnAppQuit = true;
  au.allowPrerelease = false;
  au.allowDowngrade = false;
  au.logger = null;
  if (process.env.NADO_UPDATE_DEV && au.forceDevUpdateConfig !== undefined) au.forceDevUpdateConfig = true;
  let manual = false;
  const set = v => { st = v; send({ ...st, manual }); };
  au.on('checking-for-update', () => { if (st.state !== 'ready' && st.state !== 'downloading') set({ state: 'checking' }); });
  au.on('update-available', i => set({ state: 'downloading', version: i?.version || '', pct: 0 }));
  au.on('update-not-available', i => set({ state: 'latest', version: i?.version || app.getVersion() }));
  let lastPct = -1;
  au.on('download-progress', p => { const pct = Math.floor(p?.percent || 0); if (pct === lastPct) return; lastPct = pct; st = { ...st, state: 'downloading', pct }; send({ ...st, manual: false }); });
  au.on('update-downloaded', i => { manual = false; set({ state: 'ready', version: i?.version || st.version || '' }); });
  au.on('error', e => set({ state: st.state === 'ready' ? 'ready' : 'error', version: st.version, message: String(e?.message || e || '').split('\n')[0].slice(0, 200) }));
  async function check(isManual = false) {
    if (st.state === 'ready' || st.state === 'downloading') { if (isManual) send({ ...st, manual: true }); return st; } // 이미 받는 중·받음
    manual = !!isManual;
    try { await au.checkForUpdates(); } catch (e) { set({ state: 'error', message: String(e?.message || e || '').split('\n')[0].slice(0, 200) }); }
    const r = st; manual = false; return r;
  }
  const t1 = setTimeout(() => check(false), FIRST_CHECK), t2 = setInterval(() => check(false), CHECK_EVERY);
  t1.unref?.(); t2.unref?.();
  // 받은 새 버전으로 다시 시작 (조용히 설치하고 다시 켬). 편집기가 저장을 끝낸 뒤에만 부른다
  function restart() {
    if (st.state !== 'ready') return false;
    setImmediate(() => au.quitAndInstall(true, true));
    return true;
  }
  return { enabled: true, check, restart, state: () => st };
}
module.exports = { setupUpdater, FIRST_CHECK, CHECK_EVERY };
