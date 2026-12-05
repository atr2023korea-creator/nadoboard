// 2026-12-04 대표님 "자동 업데이트 기능 넣고 알림 기능 넣어서": PC판 자동 업데이트(lib/updater.js)·편집기 업데이트 창·공지·버그 신고
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path'), { EventEmitter } = require('events');
const ROOT = path.join(__dirname, '..');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const { setupUpdater } = require('../desktop/lib/updater.js');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop/package.json'), 'utf8'));

(async () => {
  // 1) 설정: GitHub 릴리스 latest, 고정 이름 설치 파일, 서명 검사로 막히지 않게(publisherName 없음), 올리기는 손으로
  const pub = pkg.build.publish?.[0] || {};
  ok(pub.provider === 'github' && pub.owner === 'atr2023korea-creator' && pub.repo === 'nadoboard' && pub.releaseType === 'release', 'publish: GitHub 릴리스 atr2023korea-creator/nadoboard');
  ok(pkg.build.artifactName === 'NadoBoard-Setup.${ext}', '설치 파일 이름 고정 NadoBoard-Setup.exe (홈페이지 latest 주소와 같게)');
  ok(!pkg.build.win.publisherName && !pkg.build.win.verifyUpdateCodeSignature, '서명 없는 설치 파일: publisherName 을 두지 않아 서명 검사로 막히지 않음 (sha512 로 확인)');
  ok(/--publish never/.test(pkg.scripts['dist:win']) && pkg.dependencies['electron-updater'] === '6.3.9', '만들 때 올리지 않음(릴리스는 총괄이), electron-updater 버전 고정');
  ok(/^\d+\.\d+\.\d+$/.test(pkg.version) && pkg.version !== '0.1.0', '버전 올림 ' + pkg.version);
  // 2026-12-05 대표님 "새로 깔 때마다 작업표시줄에 고정해놓은 앱아이콘이 사라지는데": 덮어 깔아도 바로 가기·고정을 남김
  const nsh = fs.readFileSync(path.join(ROOT, 'desktop/build/installer.nsh'), 'utf8'), mainJs = fs.readFileSync(path.join(ROOT, 'desktop/main.js'), 'utf8');
  ok(pkg.build.nsis.include === 'build/installer.nsh' && /!macro customPageAfterChangeDir[\s\S]*!undef allowToChangeInstallationDirectory[\s\S]*!macroend/.test(nsh), '덮어 깔기(/S·설치 파일 다시 받기)에도 이전 판 제거기에 --keep-shortcuts: 폴더 고르기 화면 뒤에서 표시를 지움');
  ok(mainJs.includes('app.setAppUserModelId(process.env.NADO_APP_ID || channelLib.appIdOf(PKG))') && require(path.join(__dirname, '..', 'desktop', 'lib', 'channel')).appIdOf(pkg) === pkg.build.appId, '창의 앱 ID = 바로 가기의 앱 ID (' + pkg.build.appId + ', 시험판은 따로: desktop-channel.test.js)');

  // 2) 개발판은 꺼짐
  const dev = setupUpdater({ app: { isPackaged: false, getVersion: () => '0.1.1' } });
  ok(!dev.enabled && (await dev.check(true)).state === 'dev', '개발판은 업데이트하지 않음');

  // 3) 가짜 updater 로 흐름
  const au = new EventEmitter(); au.checks = 0; au.installs = [];
  au.checkForUpdates = async () => { au.checks++; au.emit('checking-for-update'); if (au.next) au.emit(...au.next); };
  au.quitAndInstall = (silent, run) => au.installs.push([silent, run]);
  const sent = [];
  const up = setupUpdater({ app: { isPackaged: true, getVersion: () => '0.1.1' }, send: s => sent.push(s), updater: au });
  ok(up.enabled && au.autoDownload === true && au.autoInstallOnAppQuit === true && au.allowDowngrade === false, '뒤에서 받고, [나중에]면 끌 때 설치');
  au.next = ['update-not-available', { version: '0.1.1' }];
  ok((await up.check(true)).state === 'latest' && sent.at(-1).manual === true, '직접 확인: 최신이면 latest (편집기가 알림)');
  au.next = ['update-available', { version: '0.1.2' }];
  await up.check(false);
  ok(up.state().state === 'downloading' && sent.at(-1).manual === false, '새 버전 있으면 받는 중');
  au.emit('download-progress', { percent: 42.7 });
  ok(up.state().pct === 42, '받는 정도 %');
  ok(up.restart() === false && !au.installs.length, '다 받기 전에는 다시 시작 안 함');
  au.emit('update-downloaded', { version: '0.1.2' });
  ok(up.state().state === 'ready' && sent.at(-1).version === '0.1.2', '다 받으면 ready → 편집기 창');
  const n0 = au.checks; await up.check(false);
  ok(au.checks === n0, '받아 둔 뒤에는 다시 확인하지 않음');
  ok(up.restart() === true, '다시 시작');
  await new Promise(r => setImmediate(r));
  ok(JSON.stringify(au.installs) === '[[true,true]]', '조용히 설치하고 다시 켬 (quitAndInstall(true, true))');
  au.emit('error', new Error('net::ERR_INTERNET_DISCONNECTED\nstack'));
  ok(up.state().state === 'ready', '받아 둔 뒤 오류가 나도 ready 그대로');

  // 4) main.js: 다시 시작 전에 저장 안 한 글·AI 일을 한 번 더 본다
  const main = fs.readFileSync(path.join(ROOT, 'desktop/main.js'), 'utf8');
  ok(/nado:update-restart/.test(main) && /window\.nadoIsDirty\?\.\(\) \|\| window\.nadoAiBusy\?\.\(\)/.test(main) && /setupUpdater\(\{ app, send: sendUpdate, disabled: TEST_BUILD \}\)/.test(main), 'main: 다시 시작 전 확인, 상태를 편집기에 보냄');

  // 5) 편집기
  const html = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8');
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', virtualConsole: new VirtualConsole(),
    beforeParse(w) {
      w.TextDecoder = TextDecoder; w.TextEncoder = TextEncoder; w.Element.prototype.scrollIntoView = () => { };
      w.__restart = 0; w.__saved = 0;
      w.fetch = async url => ({ ok: true, json: async () => ({ items: w.__notices || [] }), url });
      w.nadoDesktop = { version: '0.1.1', platform: 'win32', updateState: async () => ({ state: 'idle' }), onUpdate: cb => { w.__upd = cb; }, updateRestart: async () => { w.__restart++; return { restarted: true }; } };
    },
  });
  const w = dom.window, run = s => w.eval(s), $ = s => w.document.querySelector(s);
  await new Promise(r => setTimeout(r, 150));
  run(`window.__probs = []; showProblem = (what, o = {}) => { __probs.push({ what, why: o.why }); return Promise.resolve('close'); }; window.__toasts = []; toast = m => __toasts.push(m);`);
  ok(typeof w.__upd === 'function', '편집기가 업데이트 소식을 받음');
  w.__upd({ state: 'ready', version: '0.1.2' });
  ok($('#upd-dlg').open && $('#upd-why').textContent.includes('0.1.2') && $('#upd-now').dataset.tip && $('#upd-later').dataset.tip, '다 받으면 "새 버전이 준비됐어요" 창 [지금 다시 시작]·[나중에] (말풍선 있음)');
  run(`dirty = true; nadoSaveNow = async () => { window.__saved++; return false; };`);
  $('#upd-now').click(); await new Promise(r => setTimeout(r, 20));
  ok(w.__restart === 0 && w.__saved === 1 && run('__probs.at(-1).why') === run(`t('upd.unsaved')`), '저장 못 하면 다시 시작하지 않고 가운데 창');
  run(`dirty = false; nadoSaveNow = async () => { window.__saved++; return true; }; nadoAiBusy = () => true;`);
  w.__upd({ state: 'ready', version: '0.1.2', manual: true }); $('#upd-now').click(); await new Promise(r => setTimeout(r, 20));
  ok(w.__restart === 0 && run('__probs.at(-1).why') === run(`t('upd.busy')`), 'AI 일이 돌면 다시 시작하지 않음');
  run(`nadoAiBusy = () => false;`);
  w.__upd({ state: 'ready', version: '0.1.2', manual: true }); $('#upd-now').click(); await new Promise(r => setTimeout(r, 20));
  ok(w.__restart === 1, '저장된 뒤에만 다시 시작');
  w.__upd({ state: 'ready', version: '0.1.2' });
  ok(!$('#upd-dlg').open, '같은 버전 창은 저절로 한 번만');
  w.__upd({ state: 'latest', version: '0.1.1', manual: true });
  ok(run('__toasts.at(-1)').includes('가장 새 버전'), '[업데이트 확인]: 최신이면 알림');
  w.__upd({ state: 'error', message: 'x', manual: true });
  ok(run('__probs.at(-1).what') === run(`t('upd.failH')`), '확인 실패는 가운데 창');
  w.__upd({ state: 'error', message: 'x' });
  ok(run('__probs.length') === 3, '저절로 확인한 실패는 조용히');
  // 공지
  w.__notices = [{ id: 'a1', title: '0.1.2 업데이트', body: '붙여넣기 고침', at: Date.now() - 86400000, pinned: false }, { id: 'old', title: '옛 공지', body: '', at: Date.now() - 60 * 86400000 }];
  w.localStorage.removeItem('nadoboard-notice-seen');
  await run('noticeCheck()');
  ok($('#notice-dlg').open && $('#notice-list').textContent.includes('0.1.2 업데이트') && !$('#notice-list').textContent.includes('옛 공지'), '켤 때: 처음 쓰는 사람에게는 최근 공지만');
  run(`closeDlg($('#notice-dlg'))`);
  await run('noticeCheck()');
  ok(!$('#notice-dlg').open, '본 공지는 다시 뜨지 않음');
  w.__notices.unshift({ id: 'b2', title: '새 공지', body: '내용', at: Date.now() });
  await run('noticeCheck()');
  ok($('#notice-dlg').open && $('#notice-list').textContent.includes('새 공지') && !$('#notice-list').textContent.includes('0.1.2 업데이트'), '새 공지만 띄움');
  run(`closeDlg($('#notice-dlg'))`);
  $('#b-notice').click(); await new Promise(r => setTimeout(r, 20));
  ok($('#notice-list').querySelectorAll('.notice-it').length === 3, '[알림·업데이트 소식]: 모든 공지');
  // 버그 신고
  $('#notice-bug').click();
  ok($('#bug-dlg').open && !$('#notice-dlg').open && /NadoBoard 0\.1\.1 \(pc\)/.test($('#bug-info').value) && /help@nadotool\.com/.test($('#bug-dlg').textContent), '버그 신고: 버전 정보와 고객센터 메일');
  run(`window.__opened = []; window.open = (u) => __opened.push(u);`);
  $('#bug-open').click();
  ok(run('__opened[0]') === 'https://nadotool.com/support.html', '[고객센터 열기]: 나도툴 고객센터');
  ok(!!$('#p-bug').dataset.tip && !!$('#b-bug').dataset.tip && !!$('#b-notice').dataset.tip, '설정·파일 메뉴의 버튼 말풍선');
  process.exit();
})();
