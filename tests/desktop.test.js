// 데스크톱판(desktop/)에서 Electron 없이 돌 수 있는 부분을 시험한다: 작품 폴더 지킴이, 연결 코드(shim), 최근 작품, 실행 인자, 메뉴 문구, 설정.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), vm = require('vm');
const ROOT = path.join(__dirname, '..'), DESK = path.join(ROOT, 'desktop');
const { createGuard, BACKUP } = require(path.join(DESK, 'lib', 'fsguard'));
const recentLib = require(path.join(DESK, 'lib', 'recent'));
const { findOpenTarget } = require(path.join(DESK, 'lib', 'args'));
const { I18N, menuTemplate, tr } = require(path.join(DESK, 'lib', 'menu'));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const throwsCode = (fn, code) => { try { fn(); return false; } catch (e) { return e.code === code; } };

const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'nado-desk-'));
const work = path.join(tmp, '작품'), outside = path.join(tmp, 'secret.md');
fs.mkdirSync(work); fs.writeFileSync(outside, '비밀');
fs.cpSync(path.join(ROOT, 'samples', '나도웹툰'), work, { recursive: true });

(async () => {
  /* ---------- 작품 폴더 지킴이 ---------- */
  const g = createGuard();
  const r = g.addRoot(work);
  ok(r.id && r.name === '작품' && g.addRoot(work + path.sep).id === r.id, '작품 폴더 등록 (같은 폴더는 같은 번호)');
  ok(throwsCode(() => g.read('r999', '나도웹툰_1화.ndc'), 'NotAllowed'), '등록 안 된 폴더 번호는 거절');
  for (const bad of ['../secret.md', '..\\secret.md', 'assets/../../secret.md', outside, 'C:/Windows/win.ini', '/etc/passwd', BACKUP + '/x.md'])
    ok(throwsCode(() => g.write(r.id, bad, 'x'), 'NotAllowed'), `밖·백업 폴더 쓰기 거절: ${bad}`);
  ok(fs.readFileSync(outside, 'utf8') === '비밀', '작품 폴더 밖 파일은 그대로');
  ok(throwsCode(() => g.write(r.id, 'run.exe', 'x'), 'NotAllowed') && throwsCode(() => g.write(r.id, 'a.js', 'x'), 'NotAllowed'), '나도콘티 파일·그림 말고는 쓰기 거절');
  { // 편집기가 assets/에 쓰는 모든 종류(extOf: 그림판 .ndx, 말풍선 .svg 등)를 쓸 수 있어야 함 — 하나라도 막히면 저장 전체가 실패
    const ed = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8'), m = /function extOf.*/.exec(ed);
    const exts = [...new Set([...m[0].matchAll(/'([a-z0-9]+)'(?=[,}\s])/g)].map(x => x[1]).filter(x => !x.includes('/')))];
    const bad = exts.filter(x => { try { g.write(r.id, 'assets/시험.' + x, 'x'); return false; } catch { return true; } });
    ok(exts.includes('ndx') && exts.includes('svg') && !bad.length, '편집기가 저장하는 그림·영상 종류는 모두 쓸 수 있음 (막힌 것: ' + (bad.join(', ') || '없음') + ')');
    ok(g.read(r.id, 'assets/시험.ndx').type === 'application/x-ndx' && g.read(r.id, 'assets/시험.svg').type === 'image/svg+xml', '나도그림·말풍선을 읽을 때 종류를 알려 줌');
  }
  // 바로가기(정션)로 밖에 나가기
  let linked = false;
  try { fs.symlinkSync(tmp, path.join(work, 'link'), 'junction'); linked = true; } catch { }
  if (linked) ok(throwsCode(() => g.write(r.id, 'link/secret.md', 'x'), 'NotAllowed') && throwsCode(() => g.read(r.id, 'link/secret.md'), 'NotAllowed'), '바로가기로 작품 폴더 밖 나가기 거절');
  else console.log('OK   (바로가기를 만들 수 없는 환경이라 건너뜀)');
  if (linked) fs.rmSync(path.join(work, 'link'), { recursive: true, force: true });

  const ep = '나도웹툰_1화.ndc', before = fs.readFileSync(path.join(work, ep), 'utf8');
  ok(g.write(r.id, ep, before).backup === '', '내용이 같으면 백업 없이 그대로');
  const w1 = g.write(r.id, ep, before + '\n고침\n', new Date(2026, 10, 30, 1, 2, 3));
  ok(w1.backup === `${BACKUP}/2026-11-30_0102_${ep}` && fs.readFileSync(path.join(work, w1.backup), 'utf8') === before, '덮어쓰기 전 .nado-backup/ 에 이전 내용');
  const w2 = g.write(r.id, ep, before + '\n또 고침\n', new Date(2026, 10, 30, 1, 2, 3));
  ok(w2.backup !== w1.backup && fs.existsSync(path.join(work, w2.backup)), '같은 시각에 또 저장해도 백업이 덮이지 않음');
  g.write(r.id, 'assets/새그림.png', Buffer.from([1, 2, 3]));
  ok(fs.readFileSync(path.join(work, 'assets', '새그림.png')).length === 3 && !fs.existsSync(path.join(work, 'assets', '새그림.png.nado-tmp')), '그림 쓰기 (임시 파일 안 남음)');
  const big = Buffer.alloc(80 * 1024 * 1024, 7); // 컷 영상 만들기: 큰 .mp4 (그림 한도 64MB보다 큼)
  g.write(r.id, 'assets/컷1.mp4', big);
  ok(fs.statSync(path.join(work, 'assets', '컷1.mp4')).size === big.length && g.read(r.id, 'assets/컷1.mp4').type === 'video/mp4', '영상(.mp4 80MB) 쓰기·읽기');
  ok(throwsCode(() => g.write(r.id, 'assets/큰그림.png', big), 'NotAllowed'), '그림은 64MB까지');
  ok(!g.list(r.id, '').some(e => e.name === BACKUP) && g.list(r.id, '').some(e => e.name === 'assets' && e.kind === 'directory'), '목록에 백업 폴더는 안 보임');
  ok(g.stat(r.id, '없는파일.ndc') === null && g.stat(r.id, ep).kind === 'file', '있는지 보기');
  ok(g.read(r.id, ep).type === 'text/markdown' && g.read(r.id, 'assets/새그림.png').type === 'image/png', '읽기와 종류');

  /* ---------- 연결 코드(shim): 편집기가 쓰는 폴더 핸들 모양 그대로 ---------- */
  const g2 = createGuard();
  const wrap = fn => async (...a) => { try { return { value: await fn(...a) }; } catch (e) { return { error: { code: e.code === 'ENOENT' ? 'NotFound' : e.code, message: e.message } }; } };
  let onOpen = null, picks = 0, langSent = '';
  const bridge = {
    platform: 'test',
    pickFolder: wrap(() => { picks++; const x = g2.addRoot(work); return { id: x.id, name: x.name }; }),
    stat: wrap((i, p) => g2.stat(i, p)), list: wrap((i, p) => g2.list(i, p)),
    read: wrap((i, p) => { const v = g2.read(i, p); return { data: new Uint8Array(v.data), mtime: v.mtime, type: v.type }; }),
    write: wrap((i, p, d) => g2.write(i, p, d)), mkdir: wrap((i, p) => g2.mkdir(i, p)),
    setLang: l => { langSent = l; }, onOpen: cb => { onOpen = cb; },
  };
  let clicked = 0;
  class MemStorage { constructor() { this.m = {}; } getItem(k) { return this.m[k] ?? null; } setItem(k, v) { this.m[k] = String(v); } }
  const ctx = { nadoDesktop: bridge, DOMException, File, Blob, TextEncoder, ArrayBuffer, Uint8Array, Date, JSON, Storage: MemStorage, Symbol, document: { getElementById: id => id === 'b-open' ? { click: () => clicked++ } : null } };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(DESK, 'shim.js'), 'utf8'), ctx);
  ok(typeof ctx.showDirectoryPicker === 'function', 'showDirectoryPicker를 데스크톱 창구로 바꿔 끼움 (편집기 canFolder() 참)');
  const dir = await ctx.showDirectoryPicker({ id: 'nadoboard', mode: 'readwrite' });
  ok(picks === 1 && dir.kind === 'directory' && dir.name === '작품', '폴더 고르기 → 폴더 핸들');
  const names = []; for await (const [n, h] of dir.entries()) if (h.kind === 'file' && /\.ndc$/.test(n) && n !== '_마스터.ndc') names.push(n);
  ok(names.length === 2, '폴더 안 화 목록 (for await entries, 마스터 빼고)');
  const txt = await (await (await dir.getFileHandle(ep)).getFile()).text();
  ok(txt.includes('또 고침'), '파일 읽기 (getFile().text())');
  // 편집기 save()와 같은 순서: 그림 폴더 → 그림 → 대본
  const assets = await dir.getDirectoryHandle('assets', { create: true });
  const wr = await (await assets.getFileHandle('컷1.png', { create: true })).createWritable();
  await wr.write(new Blob([new Uint8Array([9, 9])])); await wr.close();
  const wr2 = await (await dir.getFileHandle('새화.ndc', { create: true })).createWritable();
  await wr2.write('---\nformat: ndc\n---\n'); await wr2.close();
  ok(fs.readFileSync(path.join(work, 'assets', '컷1.png')).length === 2 && fs.readFileSync(path.join(work, '새화.ndc'), 'utf8').startsWith('---'), '그림·대본 쓰기 (createWritable)');
  const wr3 = await (await dir.getFileHandle('새화.ndc')).createWritable(); await wr3.write('---\nformat: ndc\n---\n바뀜\n'); await wr3.close();
  ok(fs.readdirSync(path.join(work, BACKUP)).some(f => f.endsWith('_새화.ndc')), '편집기에서 덮어써도 .nado-backup/ 백업');
  let e1 = null; try { await dir.getFileHandle('없음.ndc'); } catch (e) { e1 = e; }
  ok(e1 && e1.name === 'NotFoundError', '없는 파일은 NotFoundError (편집기 exists()가 기대하는 모양)');
  let e2 = null; try { await dir.getFileHandle('../secret.md', { create: true }); } catch (e) { e2 = e; }
  let e3 = null; try { const x = await (await dir.getFileHandle('x.exe', { create: true })).createWritable(); await x.write('a'); await x.close(); } catch (e) { e3 = e; }
  ok(e2 && e3 && e3.name === 'NotAllowedError', '이름에 경로 금지, 허용 안 된 종류는 NotAllowedError');
  // 최근 작품·파일 두 번 누르기: 대화상자 없이 그 폴더, 그 화만 보이게
  onOpen({ id: dir._root, name: '작품', file: ep });
  const d2 = await ctx.showDirectoryPicker();
  const n2 = []; for await (const [n] of d2.entries()) if (/\.ndc$/.test(n)) n2.push(n);
  const n3 = []; for await (const [n] of d2.entries()) if (/\.ndc$/.test(n)) n3.push(n);
  ok(clicked === 1 && picks === 1 && n2.length === 1 && n2[0] === ep && n3.length > 1, '메인이 연 작품: 열기 버튼을 눌러 그 화를 바로 연다 (처음 한 번만 걸러 보임)');
  await ctx.showDirectoryPicker();
  ok(picks === 2, '그다음 열기는 다시 대화상자');
  new MemStorage().setItem('nadoboard-prefs', JSON.stringify({ lang: 'en' }));
  ok(langSent === 'en', '화면 언어를 바꾸면 메뉴 언어도 바뀜');

  /* ---------- 최근 작품 ---------- */
  let list = [];
  for (let i = 0; i < 15; i++) list = recentLib.add(list, { path: path.join(tmp, 'w' + i) });
  list = recentLib.add(list, { path: path.join(tmp, 'w3'), file: '3화.ndc' });
  ok(list.length === recentLib.MAX && list[0].file === '3화.ndc' && list.filter(x => x.name === 'w3').length === 1, '최근 작품: 맨 앞, 중복 없음, 최대 10개');
  const rf = path.join(tmp, 'ud', 'recent.json');
  recentLib.save(rf, [{ path: work, name: '작품' }, { path: path.join(tmp, '없는폴더'), name: 'x' }]);
  ok(recentLib.existing(recentLib.load(rf)).length === 1 && recentLib.load(path.join(tmp, 'none.json')).length === 0, '최근 작품 저장·읽기, 없어진 폴더는 뺌');

  /* ---------- 실행 인자 (.ndc 두 번 누르기) ---------- */
  ok(JSON.stringify(findOpenTarget(['app.exe', path.join(work, ep)])) === JSON.stringify({ dir: work, file: ep }), '.ndc 파일 → 그 폴더와 화');
  ok(findOpenTarget(['app.exe', '--flag', work]).dir === work && findOpenTarget(['app.exe', outside]) === null && findOpenTarget(['app.exe', tmp]) === null, '작품 폴더는 열고, 다른 파일·빈 폴더는 무시');

  /* ---------- 메뉴 문구: 한국어 먼저, 영어 짝, 말풍선 ---------- */
  const ko = Object.keys(I18N.ko), en = Object.keys(I18N.en);
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `메뉴 번역 짝 (ko ${ko.length} / en ${en.length})`);
  const flat = t => t.flatMap(m => [m, ...(m.submenu ? flat(m.submenu) : [])]);
  for (const lang of ['ko', 'en']) {
    const items = flat(menuTemplate(lang, { recent: [{ path: work, name: '작품', file: ep }] }));
    const acts = items.filter(m => m.action);
    ok(acts.length >= 12 && acts.every(m => m.label && m.tip), `[${lang}] 동작 메뉴마다 말풍선 (${acts.length}개)`);
  }
  ok(/[가-힣]/.test(menuTemplate('ko')[0].label) && menuTemplate('en')[0].label === 'File' && tr('xx', 'save') === '저장', '기본은 한국어');

  /* ---------- 설정: 보안·버전 고정·파일 연결 ---------- */
  const pkg = JSON.parse(fs.readFileSync(path.join(DESK, 'package.json'), 'utf8'));
  ok(Object.values(pkg.devDependencies).every(v => /^\d+\.\d+\.\d+$/.test(v)) && Object.keys(pkg.dependencies || {}).join() === 'electron-updater' && Object.values(pkg.dependencies).every(v => /^\d+\.\d+\.\d+$/.test(v)), '의존성은 버전 고정 (실행 때 쓰는 것은 자동 업데이트 electron-updater 하나뿐)');
  ok(pkg.build.fileAssociations.some(f => f.ext === 'ndc') && pkg.build.files.includes('editor/nadoboard.html'), '.ndc 파일 연결, 설치 파일에 편집기 포함');
  const main = fs.readFileSync(path.join(DESK, 'main.js'), 'utf8');
  ok(/contextIsolation: true/.test(main) && /nodeIntegration: false/.test(main) && /sandbox: true/.test(main) && !/nodeIntegration: true/.test(main), '창 보안: contextIsolation, sandbox, nodeIntegration 끔');
  ok(/setWindowOpenHandler/.test(main) && /will-navigate/.test(main) && /setPermissionRequestHandler/.test(main), '새 창·다른 주소 이동·권한 요청 막음');
  ok(!/require\(['"](fs|child_process)['"]\)/.test(fs.readFileSync(path.join(DESK, 'preload.js'), 'utf8')), 'preload는 디스크를 직접 만지지 않음 (메인의 지킴이로만)');
  ok(!require(path.join(DESK, 'lib', 'updater')).ENABLED, '자동 업데이트는 아직 꺼 둠');
  // 철칙 5: 개인 이름은 데스크톱판 어디에도 쓰지 않는다(설치 파일 속성·정보 창 포함). 만든 곳은 Atrnova
  const own = ['package.json', 'main.js', 'preload.js', 'shim.js', 'README.md', 'CONNECTOR-DESIGN.md', 'build/installer.nsh', ...fs.readdirSync(path.join(DESK, 'lib')).map(f => 'lib/' + f)]
    .filter(f => fs.existsSync(path.join(DESK, f))).map(f => fs.readFileSync(path.join(DESK, f), 'utf8')).join('\n');
  ok(!/Jihyun|지현/i.test(own) && pkg.author === 'Atrnova' && /Atrnova/.test(pkg.build.copyright), '개인 이름 없음, 만든 곳 Atrnova (철칙 5)');

  /* ---------- 편집기 이음새 (nadoboard.html의 "데스크톱판" 부분) ---------- */
  // 새 편집기: nadoOpenDir가 있으면 버튼 대신 그 함수로, 바깥 변경은 nadoExternalChange로
  let opened = null, ext = null, onExt = null;
  const ctx2 = { ...ctx, nadoDesktop: { ...bridge, onOpen: cb => { onOpen = cb; }, onExternal: cb => { onExt = cb; } } };
  ctx2.window = ctx2; ctx2.nadoOpenDir = async (h, f) => { opened = [h, f]; return true; }; ctx2.nadoExternalChange = n => { ext = n; };
  vm.createContext(ctx2);
  vm.runInContext(fs.readFileSync(path.join(DESK, 'shim.js'), 'utf8'), ctx2);
  const clicks0 = clicked;
  onOpen({ id: dir._root, name: '작품', file: ep });
  ok(opened && opened[0].kind === 'directory' && opened[0].name === '작품' && opened[1] === ep && clicked === clicks0, '새 편집기: 특정 화 열기는 nadoOpenDir로 (버튼 대신 누르기 안 함)');
  const n4 = []; for await (const [n] of opened[0].entries()) if (/\.ndc$/.test(n)) n4.push(n);
  ok(n4.length > 1, 'nadoOpenDir에 주는 폴더는 걸러 보이지 않음');
  onExt([ep]);
  ok(ext && ext[0] === ep, '바깥 변경을 nadoExternalChange로 넘김');
  // 약속 지키기: 편집기가 부르는 nadoDesktop.X 는 모두 preload에 있다
  const preload = fs.readFileSync(path.join(DESK, 'preload.js'), 'utf8');
  const exposed = new Set([...preload.matchAll(/^\s{2}(\w+):/gm)].map(m => m[1]));
  const editorFile = process.env.NADO_EDITOR || path.join(ROOT, 'nadoboard.html');
  const used = [...new Set([...fs.readFileSync(editorFile, 'utf8').matchAll(/nadoDesktop\??\.(\w+)/g)].map(m => m[1]))];
  const missing = used.filter(k => !exposed.has(k));
  ok(!missing.length && ['setSaver', 'openDropped', 'showFolder', 'version', 'platform', 'onExternal'].every(k => exposed.has(k)), `편집기가 쓰는 창구가 모두 있음 (${path.basename(editorFile)}: ${used.join(', ') || '없음'})${missing.length ? ' 빠짐: ' + missing : ''}`);

  /* ---------- 테마: 창 바탕색·운영체제 밝기를 편집기 설정에 맞춤 ---------- */
  const th = require(path.join(DESK, 'lib', 'theme'));
  ok(th.bgFor('light', true) === '#edf0f3' && th.bgFor('dark', false) === '#1d222a' && th.bgFor('system', true) === '#1d222a' && th.bgFor('이상한값', false) === '#edf0f3' && th.bgFor('forest', false) === '#0f1512' && th.nativeOf('forest') === 'dark', '테마별 창 바탕색 (system은 운영체제 따름, 모르는 값은 system)');
  const pf = path.join(tmp, 'ud', 'desktop.json');
  ok(th.loadTheme(pf) === 'system', '테마 기록이 없으면 system');
  th.saveTheme(pf, 'dark');
  ok(th.loadTheme(pf) === 'dark' && exposed.has('setTheme'), '테마를 기억해 다음에 켤 때 흰 번쩍임 없이 (창구 setTheme)');
  // 편집기 쪽 색과 같은지 (편집기가 setTheme을 부르기 시작한 뒤부터 검사)
  const edHtml = fs.readFileSync(editorFile, 'utf8');
  if (edHtml.includes('nadoDesktop?.setTheme')) ok(edHtml.includes('--bg:' + th.BG.light) && edHtml.includes('--bg:' + th.BG.dark), '창 바탕색이 편집기 바탕색과 같음');

  /* ---------- 내 Claude 연결 (가짜 Claude Code로) ---------- */
  const { createClaude, cleanEnv } = require(path.join(DESK, 'lib', 'claude'));
  const { EventEmitter } = require('events');
  const calls = [];
  const fakeSpawn = (behave) => (exe, args) => {
    const p = new EventEmitter(); p.stdout = new EventEmitter(); p.stderr = new EventEmitter();
    let input = ''; p.stdin = { on() { }, end: s => { input = s; calls.push({ args, input }); setTimeout(() => behave(p, args, input), 5); } };
    p.kill = () => setTimeout(() => p.emit('close', null), 1); p.unref = () => { };
    return p;
  };
  const answer = (p, args) => {
    if (args[0] === 'auth') p.stdout.emit('data', JSON.stringify({ loggedIn: true, orgName: '팀' }));
    else p.stdout.emit('data', JSON.stringify({ type: 'assistant' }) + '\n' + JSON.stringify({ type: 'result', result: '답이에요', is_error: false }) + '\n');
    p.emit('close', 0);
  };
  const cl = createClaude({ spawnFn: fakeSpawn(answer), find: () => 'claude.exe' });
  const st = await cl.status();
  ok(st.connected && st.how === 'Claude Code · 팀', '내 Claude 연결 상태 (Claude Code 로그인, 조직 이름)');
  const png = Buffer.from([137, 80, 78, 71]).toString('base64');
  const ans = await cl.sample({ input: '컷 프롬프트 써 줘', images: [{ type: 'image/png', data: png }, { type: 'text/html', data: 'x' }], task: 'prompt' });
  const sent = calls[calls.length - 1], msg = JSON.parse(sent.input);
  ok(ans.text === '답이에요' && !ans.truncated, '요청 → 답 글');
  ok(sent.args.includes('--tools') && sent.args[sent.args.indexOf('--tools') + 1] === '' && sent.args.includes('--strict-mcp-config') && sent.args.includes('--no-session-persistence'), 'Claude에게 도구·MCP 없음, 기록 안 남김');
  ok(msg.message.content.length === 2 && msg.message.content[0].type === 'image' && msg.message.content[1].text === '컷 프롬프트 써 줘', '그림은 허용된 종류만 붙여 보냄');
  const needLogin = createClaude({ spawnFn: fakeSpawn((p, args) => { p.stdout.emit('data', JSON.stringify({ type: 'result', is_error: true, result: 'Not logged in · Please run /login' })); p.emit('close', 1); }), find: () => 'claude.exe' });
  let le = null; try { await needLogin.sample({ input: '안녕' }); } catch (e) { le = e; }
  ok(le && le.code === 'login', '로그인 안 됨 → code login');
  const limited = createClaude({ spawnFn: fakeSpawn(p => { p.stdout.emit('data', JSON.stringify({ type: 'result', is_error: true, result: 'Claude usage limit reached. Your limit will reset at 5pm' })); p.emit('close', 1); }), find: () => 'claude.exe' });
  let re = null; try { await limited.sample({ input: '안녕' }); } catch (e) { re = e; }
  ok(re && re.code === 'rate_limited', '구독 사용량 한도 → code rate_limited (편집기 안내 문구)');
  let ne = null; try { await createClaude({ find: () => null }).sample({ input: '안녕' }); } catch (e) { ne = e; }
  ok(ne && ne.code === 'noclaude' && !(await createClaude({ find: () => null }).status()).connected, 'Claude Code가 없으면 code noclaude');
  const slow = createClaude({ spawnFn: fakeSpawn(() => { }), find: () => 'claude.exe' });
  const pr = slow.sample({ input: '오래 걸리는 요청' });
  let be = null; try { await slow.sample({ input: '또' }); } catch (e) { be = e; }
  slow.cancel();
  let ce = null; try { await pr; } catch (e) { ce = e; }
  ok(be && be.code === 'busy' && ce && ce.code === 'cancelled', '한 번에 하나, 멈추기 → code cancelled');
  ok(!('ANTHROPIC_API_KEY' in cleanEnv({ ANTHROPIC_API_KEY: 'x', CLAUDECODE: '1', PATH: 'p' })) && cleanEnv({ PATH: 'p' }).PATH === 'p', '개발자 API 키·다른 세션 설정을 물려주지 않음');
  ok(['sample', 'claudeStatus', 'connectClaude', 'cancelSample'].every(k => exposed.has(k)), '창구: sample·claudeStatus·connectClaude·cancelSample');

  /* ---------- 레퍼런스 보관함 (그림체 고르기) ---------- */
  const refsLib = require(path.join(DESK, 'lib', 'refs'));
  const rd = path.join(tmp, 'refs'); fs.mkdirSync(path.join(rd, 'thumbs'), { recursive: true });
  fs.writeFileSync(path.join(rd, 'library.json'), JSON.stringify({ about: 'x', items: [
    { id: 'a1', title: '수채 소녀', genres: ['drama'], style: { summary: '수채' }, thumb: 'thumbs/a1.jpg' },
    { id: '../secret', title: '나쁜 id' }, { id: 'b2', title: '그림 없음' }] }));
  fs.writeFileSync(path.join(rd, 'thumbs', 'a1.jpg'), Buffer.from([0xff, 0xd8, 0xff]));
  fs.writeFileSync(path.join(tmp, 'secret.jpg'), 'x');
  const rr = refsLib.loadRefs(rd);
  ok(rr.items.length === 3 && rr.items[0].thumb === 'data:image/jpeg;base64,/9j/' && rr.items[0].style.summary === '수채', '보관함: items 그대로, 작은 그림은 data: 주소로');
  ok(!rr.items[1].thumb && !rr.items[2].thumb, '이상한 id·그림 없는 항목은 그림 없이 (보관함 밖 파일 안 읽음)');
  ok(refsLib.loadRefs(path.join(tmp, '없음')).items.length === 0 && refsLib.loadRefs('').items.length === 0, '보관함이 없으면 { items: [] }');
  const rp = path.join(tmp, 'ud', 'desktop.json');
  refsLib.setRefsDir(rp, rd);
  ok(refsLib.getRefsDir(rp, {}) === rd && th.loadTheme(rp) === 'dark' && refsLib.getRefsDir(rp, { NADO_REFS: 'x' }) === 'x', '보관함 폴더 기억 (테마 설정과 같은 파일, 환경 변수가 먼저)');
  ok(exposed.has('refs'), '창구: refs');

  /* ---------- 바깥 변경 감시 ---------- */
  const { createWatcher } = require(path.join(DESK, 'lib', 'watch'));
  let got = [], clock = 1000;
  const wt = createWatcher(n => got.push(n), { debounce: 30, now: () => clock });
  wt.markOwn('내가쓴.ndc');
  for (const n of ['내가쓴.ndc', '.nado-backup', 'x.ndc.nado-tmp', 'assets', '그림.png', '1화.ndc', '1화.ndc', '작품설정.md']) wt.note(n);
  await new Promise(r => setTimeout(r, 80));
  ok(got.length === 1 && got[0].join(',') === '1화.ndc,작품설정.md', '바깥 변경: 대본·설정만, 연달아 바뀐 건 한 번에, 내가 쓴 건 뺌');
  clock += 5000; got = []; wt.note('내가쓴.ndc'); await new Promise(r => setTimeout(r, 80));
  ok(got.length === 1, '조금 지나면 같은 파일도 바깥 변경으로 봄');
  got = []; wt.watch(work);
  await new Promise(r => setTimeout(r, 100));
  fs.appendFileSync(path.join(work, ep), '\n바깥에서 고침\n');
  for (let i = 0; i < 40 && !got.length; i++) await new Promise(r => setTimeout(r, 50));
  ok(got.length && got[0].includes(ep), '실제 폴더 감시: 바깥에서 고친 화를 알림');
  wt.close();

  fs.rmSync(tmp, { recursive: true, force: true });
})().catch(e => { console.log('FAIL 실행 오류: ' + e.stack); process.exitCode = 1; });
