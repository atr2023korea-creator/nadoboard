// 태블릿판 (tablet/): 앱 파일 준비, 연결 코드(폴더 저장·Claude API), 설정 파일. 안드로이드 도구 없이 돈다.
// 다른 브랜치 편집기로 시험: NADO_EDITOR=<html> node tests/tablet.test.js
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const T = path.join(ROOT, 'tablet');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const read = p => fs.readFileSync(path.join(T, p), 'utf8');
const editorPath = process.env.NADO_EDITOR || path.join(ROOT, 'nadoboard.html');
const editor = fs.readFileSync(editorPath, 'utf8');
const { transform, viewerSrc, HEAD, JSZIP_CDN, EXTRA } = require(path.join(T, 'tools', 'prepare.js'));
const shimSrc = read('web/tablet-shim.js').split('\r\n').join('\n'); // 윈도우 체크아웃(CRLF)에서도 같게

// 1. 앱용 index.html: 편집기 그대로 + 머리에 연결 코드, zip 라이브러리는 같이 넣은 파일로
const out = transform(editor);
ok(out.includes('<head>\n' + HEAD) || /<head[^>]*>\n<link rel="manifest"/.test(out), '<head> 바로 뒤에 설치형 웹앱 정보와 tablet-shim.js');
ok(out.indexOf('tablet-shim.js') < out.indexOf('<script>') || out.indexOf('tablet-shim.js') < out.search(/<script(?! src="tablet)/), '연결 코드가 편집기 스크립트보다 먼저');
{ const v = viewerSrc(process.env.NADO_EDITOR || path.join(T, '..', 'nadoboard.html')); ok(!!v && /viewer.html$/.test(v) && fs.existsSync(v), '웹툰뷰어(viewer.html)를 편집기 옆에 함께 넣음 ([보기 → 웹툰뷰어로 보기])'); }
ok(!out.includes(JSZIP_CDN) && out.includes('vendor/jszip/jszip.min.js') && fs.existsSync(path.join(ROOT, 'vendor/jszip/jszip.min.js')), '인터넷 없이도 저장·열기: jszip은 vendor/ 파일로');
ok(out.replace('\n' + HEAD, '').split('vendor/jszip/jszip.min.js').join(JSZIP_CDN) === editor, '그 밖에는 편집기를 한 글자도 바꾸지 않음');
ok(EXTRA.every(f => fs.existsSync(path.join(ROOT, f))) && /DRAW_URL = \{ draw: 'draw.html', pen: 'pen.html', balloon: 'balloon.html' \}/.test(editor), '그리기·펜·말풍선 화면과 부품을 같이 넣음 (편집기가 부르는 이름과 같음)');

{ // 편집기가 창 안에 여는 화면(iframe)은 모두 앱에 넣는다 — video/editor.html 이 빠져 [영상 편집]이 하얀 빈칸이던 것 (2026-12-04 실기기)
  const frames = [...new Set([...editor.matchAll(/iframe'?,\s*\{\s*src:\s*[`'"]([\w./-]+\.html)/g)].map(m => m[1]))];
  const missing = frames.filter(f => f !== 'viewer.html' && !EXTRA.includes(f));
  ok(frames.includes('video/editor.html') && !missing.length, '편집기가 여는 화면 모두 앱에 넣음 (영상편집기 video/editor.html 포함)' + (missing.length ? ' — 빠짐: ' + missing : ''));
  ok(['video/editor-core.js', 'video/animatic-core.js'].every(f => EXTRA.includes(f)), '영상편집기 부품(editor-core.js·animatic-core.js)도 함께'); }

// 2. 설정 파일: 앱 이름 나도보드, 회사 Atrnova, 데스크톱판과 같은 앱 id (철칙 5: 개인 이름 없음)
const cap = JSON.parse(read('capacitor.config.json')), pkg = JSON.parse(read('package.json')), man = JSON.parse(read('web/manifest.webmanifest'));
ok(cap.appId === 'com.atrnova.nadoboard' && cap.appName === '나도보드' && cap.webDir === 'www', 'Capacitor: com.atrnova.nadoboard · 나도보드 · www');
// android.captureInput 은 켜지 않는다: 켜면 웹뷰의 진짜 키보드 연결 대신 빈 BaseInputConnection 을 써서 삼성 키보드 한글 조합이 깨지고('놓ㄱ 는ㄱ')
// 느려지고 지우기를 누르고 있으면 커서가 사라졌다 (2026-12-03 소설 화면)
ok(!(cap.android && cap.android.captureInput), 'Capacitor android.captureInput 꺼짐 (한글 조합·커서는 웹뷰 기본 키보드 연결로)');
// 출시판 (2026-12-07): 판 1.0.10 (1010), 서명 키·비밀번호는 저장소 밖 파일에서만 읽음
{ const g = read('android/app/build.gradle');
  ok(/versionName "1\.0\.10"/.test(g) && +(/versionCode (\d+)/.exec(g) || [])[1] === 1010 && pkg.version === '1.0.10', '판 번호 1.0.10 (1010): 1.0.9(109) 위에 업데이트, versionName·package.json 같음');
  ok(/user\.home"\) \+ "\/\.nado\/tablet-release\.properties"/.test(g) && !/storePassword\s+["']/.test(g) && /signingConfig signingConfigs\.release/.test(g), '출시 서명: 키 설정은 저장소 밖(~/.nado), gradle에 비밀번호를 적지 않음');
  const rk = read('tools/release-key.js'), rel = read('tools/release.js');
  ok(/-storepass:env/.test(rk) && !/-storepass', pw/.test(rk) && /이미 있어요/.test(rk), '출시 키 만들기: 비밀번호는 직접 입력·명령줄에 안 보임, 이미 있으면 덮어쓰지 않음');
  ok(/assembleRelease/.test(rel) && /NadoBoard-Tablet-\$\{ver\}\.apk/.test(rel) && /sha1\.js', '--apk'/.test(rel) && pkg.scripts['apk-release'] === 'node tools/release.js', '출시 apk 만들기: npm run apk-release → dist/tablet/NadoBoard-Tablet-<판>.apk + SHA-1');
  ok(!fs.readdirSync(T).some(f => /\.(jks|keystore|properties)$/.test(f)) && !fs.existsSync(path.join(T, 'android', 'app', 'release.jks')), '저장소에 서명 키 없음'); }
ok(man.name === '나도보드' && man.lang === 'ko' && man.display === 'standalone' && man.orientation === 'any' && man.icons.some(i => i.purpose === 'maskable'), '설치형 웹앱 정보: 한국어 이름, 가로·세로 모두, 아이콘');
ok(['icon-192.png', 'icon-512.png', 'icon-maskable.png'].every(f => fs.existsSync(path.join(T, 'web/icons', f))), '아이콘 파일 있음');
const holder = (/Copyright \(c\) \d{4} (.+)/.exec(fs.readFileSync(path.join(ROOT, 'LICENSE'), 'utf8')) || [])[1] || '';
const own = ['package.json', 'capacitor.config.json', 'web/tablet-shim.js', 'web/manifest.webmanifest', 'web/sw.js', 'tools/prepare.js', 'tools/gradle.js', 'tools/install.js', 'tools/icon.js', 'README.md',
  'android/app/build.gradle', 'android/app/src/main/AndroidManifest.xml', 'android/app/src/main/res/values/strings.xml'].map(read).join('\n');
ok(holder && !own.includes(holder) && !own.includes(holder.split(' ')[0]) && pkg.author === 'Atrnova', '개인 이름 없음, 만든 곳 Atrnova (철칙 5)');
const am = read('android/app/src/main/AndroidManifest.xml');
ok(/adjustResize/.test(am) && /WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29"/.test(am) && !/MANAGE_EXTERNAL_STORAGE/.test(am), '안드로이드: 키보드가 화면을 가리지 않게, 저장 권한은 옛 안드로이드에만');
{ // 보안 점검 2026-12-04: 웹뷰 localStorage(나도 AI 로그인·API 키)가 구글 백업·adb 백업·기기 옮기기에 들어가지 않게
  const rules = read('android/app/src/main/res/xml/data_extraction_rules.xml');
  const exAll = sec => ['root', 'file', 'database', 'sharedpref', 'external'].every(d => new RegExp(`<exclude domain="${d}" path="\\." />`).test(sec));
  const part = tag => (new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(rules) || [])[1] || '';
  ok(/android:allowBackup="false"/.test(am) && !/allowBackup="true"/.test(am) && /android:fullBackupContent="false"/.test(am) && /android:dataExtractionRules="@xml\/data_extraction_rules"/.test(am), '안드로이드: 앱 자료 백업 끔 (allowBackup·fullBackupContent false, 12 이상은 규칙 파일)');
  ok(exAll(part('cloud-backup')) && exAll(part('device-transfer')) && !/<include/.test(rules), '규칙 파일: 구글 백업·기기 옮기기 모두 앱 자료 전부 빼기');
  const J = 'android/app/src/main/java/com/atrnova/nadoboard/', sp = read(J + 'NadoSecretPlugin.java');
  ok(/registerPlugin\(NadoSecretPlugin\.class\)/.test(read(J + 'MainActivity.java')) && /AndroidKeyStore/.test(sp) && /AES\/GCM\/NoPadding/.test(sp) && !/Log\./.test(sp), '보안 저장소 플러그인: Keystore AES-GCM, 값은 기록(Log)에 안 남김');
}
ok(/foojay-resolver/.test(read('android/settings.gradle')),'빌드: JDK 21 자동 받기 (Capacitor 8 플러그인)');
const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
ok(/tablet/.test(rootPkg.scripts['tablet'] || '') && /tablet/.test(rootPkg.scripts['tablet-apk'] || ''), '맨 위 npm run tablet / tablet-apk');

// 3. 연결 코드를 가짜 Capacitor(메모리 파일)와 함께 편집기 앞에 넣고 돌린다
const files = new Map(); // 'Documents 아래 경로' → Uint8Array, 폴더는 null
const fetches = [];
let fetchReply = () => ({ status: 200, body: { content: [{ type: 'text', text: '답' }], stop_reason: 'end_turn' } });
function fakeCap(w) {
  const norm = p => p.replace(/\/+$/, '');
  const kids = p => [...files.keys()].filter(k => k.startsWith(norm(p) + '/') && !k.slice(norm(p).length + 1).includes('/'));
  const Filesystem = {
    async stat({ path: p }) { p = norm(p); if (!files.has(p)) throw new Error('File does not exist'); return { type: files.get(p) === null ? 'directory' : 'file', mtime: 1 }; },
    async readdir({ path: p }) { if (files.get(norm(p)) !== null) throw new Error('Folder does not exist'); return { files: kids(p).map(k => ({ name: k.split('/').pop(), type: files.get(k) === null ? 'directory' : 'file' })) }; },
    async readFile({ path: p }) { const v = files.get(norm(p)); if (!v) throw new Error('File does not exist'); return { data: Buffer.from(v).toString('base64') }; },
    async writeFile({ path: p, data }) { p = norm(p); const parts = p.split('/'); for (let i = 1; i < parts.length; i++) if (!files.has(parts.slice(0, i).join('/'))) files.set(parts.slice(0, i).join('/'), null); files.set(p, new Uint8Array(Buffer.from(data, 'base64'))); return { uri: 'file:///x/' + p }; },
    async deleteFile({ path: p }) { p = norm(p); if (!files.has(p)) throw new Error('File does not exist'); files.delete(p); },
    async mkdir({ path: p }) { const parts = norm(p).split('/'); for (let i = 1; i <= parts.length; i++) if (!files.has(parts.slice(0, i).join('/'))) files.set(parts.slice(0, i).join('/'), null); },
    async checkPermissions() { return { publicStorage: 'granted' }; },
    async requestPermissions() { return { publicStorage: 'granted' }; },
  };
  const listeners = {};
  const App = { addListener: (n, f) => { listeners[n] = f; }, minimizeApp: () => { w.__minimized = true; }, getInfo: async () => ({ version: '0.1.0', build: '1' }) };
  const shared = [];
  const Share = { share: async o => { shared.push(o); } };
  // 가짜 구글 로그인 플러그인 (@capgo/capacitor-social-login 모양: result.idToken)
  const SocialLogin = { inits: [], logins: 0, outs: 0, async initialize(o) { this.inits.push(o); }, async login(o) { this.logins++; if (this.cancel) throw new Error('User cancelled'); return { provider: o.provider, result: { idToken: 'gid-' + this.logins } }; }, async logout() { this.outs++; } };
  w.__social = SocialLogin;
  const printed = []; const NadoPrint = { print: async o => { printed.push(o); } }; w.__printed = printed; const opened = []; const NadoBrowser = { openChrome: async o => { opened.push(o.url); return { app: w.__browserApp || 'chrome' }; } }; w.__opened = opened;
  // 가짜 앱 안 업데이트 플러그인 (NadoUpdatePlugin.java 모양): w.__upd 로 결과를 바꾼다
  const updLis = [];
  const NadoUpdate = { calls: [], async addListener(n, f) { updLis.push(f); return { remove: () => updLis.splice(updLis.indexOf(f), 1) }; },
    async download(o) { this.calls.push(['download', o.url]); const U = w.__upd || {}; for (const l of [...updLis]) { l({ loaded: 5, total: 10 }); l({ loaded: 10, total: 10 }); } if (U.fail) { const e = new Error(U.fail); e.code = 'net'; throw e; } return { size: 10, version: '1.0.1', code: 101, newer: U.newer !== false }; },
    async cancel() { this.calls.push(['cancel']); }, async canInstall() { this.calls.push(['canInstall']); return { allowed: !!(w.__upd || {}).allowed }; },
    async openInstallSettings() { this.calls.push(['settings']); if (w.__upd) w.__upd.allowed = w.__upd.allowAfter !== false; return { allowed: !!(w.__upd || {}).allowed }; },
    async install() { this.calls.push(['install']); } };
  w.__nadoUpd = NadoUpdate;
  w.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { Filesystem, App, Share, SocialLogin, NadoPrint, NadoBrowser, NadoUpdate }, registerPlugin: n => ({ Filesystem, App, Share, SocialLogin, NadoPrint, NadoBrowser, NadoUpdate })[n] };
  w.__listeners = listeners; w.__shared = shared;
  w.fetch = async (url, opt = {}) => { if (/\/v1\/app\/latest/.test(url)) { (w.__latestCalls = w.__latestCalls || []).push(url); const L = w.__latest; return { ok: !!L, status: L ? 200 : 404, json: async () => L || { error: "not_found" } }; } fetches.push({ url, opt }); if (/\/v1\/(cloud|auth)/.test(url)) return cloudServer(url, opt); const r = fetchReply(url, opt); return { ok: r.status < 300, status: r.status, json: async () => r.body }; };
}
// 마스터 콘티 엔진(ndc-master.js)이 저장소에 있으면 앱처럼 연결 코드 앞에 넣는다 (prepare.js 와 같음)
const MASTER_JS = path.join(ROOT, 'ndc-master.js'), hasMaster = fs.existsSync(MASTER_JS);
const CLOUD_JS = path.join(ROOT, 'cloud', 'client.js'), hasCloud = fs.existsSync(CLOUD_JS);
// 가짜 나도 클라우드 서버 (cloud/server.js 와 같은 길, 메모리): 작품·파일(해시)·판 번호·충돌 시 둘 다 남기기
const crypto = require('crypto');
const H = b => crypto.createHash('sha256').update(Buffer.from(b)).digest('hex');
const cs = { works: {}, blobs: {}, token: '', verify: null, google: null, googleFail: '', offline: false };
function csAdd(id, name, rating, fl) { const wk = cs.works[id] = { name, rating, rev: 1, files: {}, log: { 1: Object.keys(fl) } }; for (const [p, t] of Object.entries(fl)) { const b = Buffer.from(t); cs.blobs[H(b)] = b; wk.files[p] = { h: H(b), n: b.length }; } }
async function cloudServer(url, opt) {
  if (cs.real) return cs.real(url, opt); // 진짜 서버 코드로 시험할 때
  if (cs.offline) throw new TypeError('Failed to fetch');
  const u = new URL(url), m = opt.method || 'GET', body = typeof opt.body === 'string' ? JSON.parse(opt.body) : opt.body;
  const res = (st, j, bytes) => ({ ok: st < 300, status: st, headers: { get: () => bytes ? 'application/octet-stream' : 'application/json' }, json: async () => j, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) });
  let r;
  if (u.pathname === '/v1/auth/start') return res(200, { ok: true });
  if (u.pathname === '/v1/auth/verify') { cs.verify = body; cs.token = 'tok1'; return res(200, { token: 'tok1', deviceId: 'd1' }); }
  if (u.pathname === '/v1/auth/google') { if (cs.googleFail) return res(cs.googleFail === 'not_ready' ? 501 : 401, { error: cs.googleFail, message: 'x' }); cs.google = body; cs.token = 'tok1'; return res(200, { token: 'tok1', user: { email: 'writer@gmail.com' }, deviceId: 'd1' }); }
  if ((opt.headers || {}).authorization !== 'Bearer ' + cs.token) return res(401, { error: 'no_auth' });
  if (u.pathname === '/v1/cloud') return res(200, { works: Object.entries(cs.works).map(([id, wk]) => ({ id, name: wk.name, rev: wk.rev, rating: wk.rating, size: 10 })) });
  if (u.pathname === '/v1/cloud/works' && m === 'POST') { const id = 'w' + (Object.keys(cs.works).length + 1); csAdd(id, body.name, body.rating, {}); cs.works[id].rev = 0; return res(200, { id }); }
  if (u.pathname === '/v1/cloud/blobs/missing') return res(200, { missing: body.hashes.filter(h => !cs.blobs[h]) });
  if ((r = /^\/v1\/cloud\/blobs\/(\w+)$/.exec(u.pathname))) { cs.blobs[r[1]] = Buffer.from(body); return res(200, {}); }
  if ((r = /^\/v1\/cloud\/works\/(\w+)\/files\/(\w+)$/.exec(u.pathname))) return res(200, null, new Uint8Array(cs.blobs[r[2]]));
  if ((r = /^\/v1\/cloud\/works\/(\w+)\/commit$/.exec(u.pathname))) {
    const wk = cs.works[r[1]], conflicts = [], since = new Set();
    for (let v = body.base + 1; v <= wk.rev; v++) for (const q of wk.log[v] || []) since.add(q);
    wk.rev++; wk.log[wk.rev] = [];
    for (const c of body.changes) {
      let p = c.path;
      if (since.has(p)) { const savedAs = p.replace(/(\.\w+)$/, ' (태블릿)$1'); conflicts.push({ path: p, savedAs }); p = savedAs; }
      if (c.h) wk.files[p] = { h: c.h, n: 1 }; else delete wk.files[p];
      wk.log[wk.rev].push(p);
    }
    return res(200, { rev: wk.rev, files: wk.files, conflicts });
  }
  if ((r = /^\/v1\/cloud\/works\/(\w+)$/.exec(u.pathname))) { const wk = cs.works[r[1]]; return res(200, u.searchParams.get('since') == wk.rev ? { same: true, rev: wk.rev } : { rev: wk.rev, files: wk.files }); }
  return res(404, { error: 'not_found' });
}

const page = editor.replace(/<head[^>]*>/i, m => m + (hasMaster ? '\n<script>' + fs.readFileSync(MASTER_JS, 'utf8') + '</script>' : '') + (hasCloud ? '\n<script>' + fs.readFileSync(CLOUD_JS, 'utf8') + '</script>' : '') + '\n<script>' + shimSrc + '</script>');
const errors = [];
const dom = new JSDOM(page, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://localhost/',
  beforeParse(w) {
    fakeCap(w);
    w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
    if (!(w.crypto && w.crypto.subtle)) Object.defineProperty(w, 'crypto', { value: require('crypto').webcrypto, configurable: true }); // 클라우드 해시(SHA-256)
    if (!w.Blob.prototype.arrayBuffer) w.Blob.prototype.arrayBuffer = function () { return new Promise(r => { const fr = new w.FileReader(); fr.onload = () => r(fr.result); fr.readAsArrayBuffer(this); }); };
    w.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
  },
});
const w = dom.window;
w.Element.prototype.scrollIntoView = () => {};
w.URL.createObjectURL = () => 'blob:x';
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { if (!this.open) return; this.open = false; this.dispatchEvent(new w.Event('close')); };
w.addEventListener('error', e => errors.push(e.message));
const run = s => w.eval(s);
const wait = (ms = 30) => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 2000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = f(); if (v) return v; await wait(20); } return null; };
const doc = w.document;
const put = (p, s) => { files.set(p, typeof s === 'string' ? new Uint8Array(Buffer.from(s)) : s); };
const txt = p => Buffer.from(files.get(p) || []).toString('utf8');

setTimeout(async () => {
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));
  ok(typeof w.showDirectoryPicker === 'function' && run('canFolder()'), '앱에서는 "폴더에 직접 저장"이 켜짐 (zip 대신)');

  // 3-1. 편집기가 부르는 앱 창구는 모두 있음 (?. 로 부르는 선택 기능 openDropped·refs 말고)
  const called = [...new Set([...editor.matchAll(/nadoDesktop\.([a-zA-Z]+)/g)].map(m => m[1]))];
  const optional = ['openDropped', 'refs', 'printPdf', 'secretGet', 'secretSet', 'updateState', 'updateCheck', 'updateRestart', 'onUpdate', 'draftPut', 'draftDel', 'draftAll', 'runMenu']; // runMenu: 초안 되살릴 때 PC 최근 작품 폴더 열기 // draft*: PC판 자동 복구 초안 파일(태블릿은 localStorage 초안) // update*: PC판 자동 업데이트(태블릿은 스토어·APK) // secretGet·secretSet: PC판 운영체제 암호화(나도 AI 토큰), 없으면 편집기가 localStorage 로 // printPdf: 데스크톱 PDF 저장 (태블릿은 nadoTablet.print → 안드로이드 인쇄 창)
  const missing = called.filter(n => !optional.includes(n) && !(n in w.nadoDesktop));
  ok(missing.length === 0, '편집기가 부르는 nadoDesktop 창구가 태블릿에도 있음 ' + missing.join(','));
  ok(w.nadoDesktop.tablet === true && w.nadoDesktop.platform === 'android' && typeof w.nadoTablet.share === 'function', '태블릿 표시(tablet·platform)와 보내기 창구');
  await wait(); ok(w.nadoDesktop.version === '0.1.0 (1)', '설정에 보일 앱 버전');

  // 3-2. 작품 폴더 고르기 창: 새 작품 만들기 → 저장 → 파일이 Documents/NadoBoard/<작품>/ 에
  const pick = w.showDirectoryPicker();
  const dlg = await until(() => doc.querySelector('#nt-pick'));
  ok(!!dlg && dlg.open && /아직 작품이 없어요/.test(dlg.textContent), '작품 폴더 고르기 창 (처음엔 빈 목록 안내)');
  ok([...dlg.querySelectorAll('button')].every(b => (b.dataset.tip || '').includes('\n')), '창의 모든 버튼에 말풍선 (이름\\n사용법, 철칙 1)');
  dlg.querySelector('.nt-new').value = '하루의/길:';
  dlg.querySelector('button.primary').click();
  const dh = await pick;
  ok(dh.kind === 'directory' && dh.name === '하루의길' && files.get('NadoBoard/하루의길') === null, '새 작품 이름에서 / : 같은 글자를 빼고 폴더를 만듦');
  const write = async (d, name, data) => { const h = await d.getFileHandle(name, { create: true }); const x = await h.createWritable(); await x.write(data); await x.close(); };
  await write(dh, '1화.ndc', '# 하나');
  ok(txt('NadoBoard/하루의길/1화.ndc') === '# 하나', '쓰기: 문서/NadoBoard/<작품>/1화.ndc');
  await write(dh, '1화.ndc', '# 하나');
  ok(![...files.keys()].some(k => k.includes('.nado-backup')), '같은 내용이면 백업을 만들지 않음');
  await write(dh, '1화.ndc', '# 둘');
  const bk = [...files.keys()].filter(k => k.startsWith('NadoBoard/하루의길/.nado-backup/'));
  ok(bk.length === 1 && txt(bk[0]) === '# 하나' && /_1화\.ndc$/.test(bk[0]) && txt('NadoBoard/하루의길/1화.ndc') === '# 둘', '덮어쓰기 전에 .nado-backup/ 에 이전 내용');
  const names = []; for await (const [n] of dh.entries()) names.push(n);
  ok(names.join() === '1화.ndc', '목록에 .nado-backup 은 안 보임');
  const assets = await dh.getDirectoryHandle('assets', { create: true });
  await write(assets, 'c1.png', new Uint8Array([137, 80, 78, 71]));
  const f = await (await assets.getFileHandle('c1.png')).getFile();
  ok(f.type === 'image/png' && (await f.arrayBuffer()).byteLength === 4, '그림은 assets/ 에 그대로 (바이트 보존)');
  // 웹툰뷰어(같은 출처 iframe)는 자기 창의 Blob·ArrayBuffer로 쓴다 → 다른 창의 것도 받아야 함 (여기서는 node의 Blob = 다른 창)
  await write(assets, 'c2.png', new Blob([new Uint8Array([1, 2, 3])]));
  await write(assets, 'c3.png', new Uint8Array([4, 5]).buffer);
  ok((await (await (await assets.getFileHandle('c2.png')).getFile()).arrayBuffer()).byteLength === 3 && (await (await (await assets.getFileHandle('c3.png')).getFile()).arrayBuffer()).byteLength === 2, '다른 창(웹툰뷰어)의 Blob·ArrayBuffer도 쓰기');
  let e1 = ''; try { await write(dh, 'x.exe', 'a'); } catch (e) { e1 = e.name; }
  let e2 = ''; try { await dh.getFileHandle('../밖.ndc', { create: true }); } catch (e) { e2 = e.name; }
  let e3 = ''; try { await dh.getFileHandle('.nado-backup', { create: true }); } catch (e) { e3 = e.name; }
  let e4 = ''; try { await dh.getFileHandle('없음.ndc'); } catch (e) { e4 = e.name; }
  ok(e1 === 'NotAllowedError' && e2 === 'TypeError' && e3 === 'TypeError' && e4 === 'NotFoundError', '막기: .ndc·.md·그림·영상 말고 쓰기, 작품 폴더 밖, 백업 폴더, 없는 파일 열기');
  // 지우기 (결과 그림 ⓧ로 폴더에서도 지우기, 2026-12-04): 데스크톱 fsguard.remove처럼 먼저 .nado-backup/ 에 남긴다
  ok(typeof dh.removeEntry === 'function', '폴더 핸들에 removeEntry (없으면 편집기가 "남겨 뒀어요"로 안내)');
  await assets.removeEntry('c2.png');
  const bk2 = [...files.keys()].filter(k => /^NadoBoard\/하루의길\/\.nado-backup\/.*assets_c2\.png$/.test(k));
  ok(!files.has('NadoBoard/하루의길/assets/c2.png') && bk2.length === 1 && files.get(bk2[0]).length > 0, '지우기: 파일은 없어지고 .nado-backup/ 에 시각_assets_c2.png');
  await assets.removeEntry('c2.png');
  ok(true, '이미 없는 파일 지우기는 조용히 넘어감 (데스크톱과 같음)');
  let r1 = '', r2 = '', r3 = '';
  try { await dh.removeEntry('assets'); } catch (e) { r1 = e.name; }
  try { await dh.removeEntry('../밖.ndc'); } catch (e) { r2 = e.name; }
  try { await dh.removeEntry('.nado-backup'); } catch (e) { r3 = e.name; }
  ok(r1 === 'NotAllowedError' && files.has('NadoBoard/하루의길/assets/c1.png') && r2 === 'TypeError' && r3 === 'TypeError', '지우기 막기: 폴더, 작품 폴더 밖, 백업 폴더');

  // 3-3. 다시 고를 때는 목록에 작품이 보이고, 취소하면 AbortError
  const pick2 = w.showDirectoryPicker();
  const dlg2 = await until(() => doc.querySelector('#nt-pick'));
  ok([...dlg2.querySelectorAll('.nt-work')].map(b => b.textContent).join() === '하루의길' && !!dlg2.querySelector('.nt-work svg'), '작품 목록 (이모지 대신 선 아이콘)');
  dlg2.querySelector('.nt-new').value = '하루의길'; dlg2.querySelector('button.primary').click(); await wait();
  ok(/같은 이름/.test(dlg2.querySelector('.nt-msg').textContent), '같은 이름 작품은 새로 만들지 않고 안내');
  [...dlg2.querySelectorAll('button')].find(b => b.textContent === '취소').click();
  let ab = ''; try { await pick2; } catch (e) { ab = e.name; }
  ok(ab === 'AbortError' && !doc.querySelector('#nt-pick'), '취소하면 AbortError (편집기가 조용히 넘어감)');

  // 3-4. 안드로이드 뒤로 가기: 열린 창 닫기 → 없으면 앱 내리기
  const d0 = doc.createElement('dialog'); doc.body.append(d0); d0.showModal();
  w.__listeners.backButton(); ok(!d0.open && !w.__minimized, '뒤로 가기: 열린 창을 닫음');
  { // 모달 창(웹툰뷰어)이 문서 순서상 앞이어도 그 창부터 닫음 (뒤의 열린 칸 창은 그대로). jsdom엔 :modal 이 없어 matches로 흉내
    const m = doc.createElement('dialog'), p = doc.createElement('dialog'); doc.body.prepend(m); doc.body.append(p);
    m.setAttribute('open', ''); p.setAttribute('open', ''); const mt = m.matches.bind(m); m.matches = s => s === ':modal' || mt(s);
    w.__listeners.backButton(); ok(!m.open && p.open && !w.__minimized, '뒤로 가기: 맨 위 모달 창(웹툰뷰어)부터 닫음');
    p.remove(); m.remove();
  }
  w.__listeners.backButton(); ok(w.__minimized === true, '뒤로 가기: 열린 창이 없으면 앱을 내림 (끄지 않아 작업이 남음)');

  // 3-5. Claude: 키가 없으면 login, 키 넣기 창 → 확인(401이면 거절) → 저장 → 요청
  let c0 = null; try { await w.nadoDesktop.sample({ input: '안녕' }); } catch (e) { c0 = e; }
  ok(c0 && c0.code === 'login' && !(await w.nadoDesktop.claudeStatus()).connected, '키가 없으면 연결 안 됨 (login)');
  const kp = w.nadoDesktop.connectClaude();
  const kd = await until(() => doc.querySelector('#nt-key'));
  ok(!!kd && kd.querySelector('input').type === 'password' && [...kd.querySelectorAll('button')].every(b => (b.dataset.tip || '').includes('\n')), 'Claude 연결 창: 키는 가려서 입력, 버튼마다 말풍선');
  fetchReply = () => ({ status: 401, body: { error: { message: 'invalid x-api-key' } } });
  kd.querySelector('input').value = 'sk-ant-bad'; kd.querySelector('button.primary').click(); await wait(60);
  ok(/맞지 않아요/.test(kd.querySelector('.nt-msg').textContent) && !w.localStorage.getItem('nadoboard-tablet-claude'), '틀린 키는 저장하지 않고 안내');
  fetchReply = () => ({ status: 200, body: { data: [] } });
  kd.querySelector('input').value = ' sk-ant-good '; kd.querySelector('button.primary').click(); await kp;
  ok(/\/v1\/models/.test(fetches.at(-1).url) && fetches.at(-1).opt.headers['x-api-key'] === 'sk-ant-good', '키 확인은 Anthropic /v1/models 로');
  ok((await w.nadoDesktop.claudeStatus()).connected && !doc.querySelector('#nt-key'), '맞는 키는 이 기기에 저장하고 연결됨');
  fetchReply = () => ({ status: 200, body: { content: [{ type: 'text', text: '컷 ' }, { type: 'text', text: '프롬프트' }], stop_reason: 'max_tokens' } });
  const r = await w.nadoDesktop.sample({ input: '컷 1', task: 'cut-prompt', images: [{ type: 'image/png', data: 'iVBORw0KGgo=' }, { type: 'text/html', data: 'x' }] });
  const req = fetches.at(-1), body = JSON.parse(req.opt.body);
  ok(req.url === 'https://api.anthropic.com/v1/messages' && req.opt.headers['anthropic-dangerous-direct-browser-access'] === 'true' && req.opt.headers['anthropic-version'], 'Anthropic API를 앱에서 바로 부름 (키는 이 기기 → api.anthropic.com 만)');
  ok(body.model === 'claude-sonnet-5-5' && body.max_tokens === 4000, '모델·길이는 나도 AI 서버 기본값과 같음 (Sonnet 5.5, 4000)');
  const srv = fs.readFileSync(path.join(ROOT, 'server/core.js'), 'utf8');
  ok(body.system[0].cache_control && srv.includes(body.system[0].text) && /그림 AI 프롬프트/.test(body.system[0].text), '작업별 고정 안내문은 서버와 같은 문장, 캐시 (철칙 3)');
  ok(body.messages[0].content.length === 2 && body.messages[0].content[0].type === 'image' && body.messages[0].content[1].text === '컷 1', '그림은 image 블록으로 (그림이 아닌 것은 뺌)');
  ok(r.text === '컷 프롬프트' && r.truncated === true, '답 글을 이어 붙이고, 길이 끊김 표시');
  const maxOf = async m => { await w.nadoDesktop.sample({ input: '소설 한 화', task: 'free', maxTokens: m }); return JSON.parse(fetches.at(-1).opt.body).max_tokens; };
  ok(await maxOf(9800) === 9800, '편집기가 보낸 길이 한도(소설 한 화 9800)를 그대로 씀 (4000에 묶이면 소설이 문장 중간에서 잘림)');
  ok(await maxOf(99999) === 16000 && await maxOf('x') === 4000 && await maxOf(0) === 4000, '길이 한도는 서버와 같게 최대 16000, 이상한 값은 기본 4000');
  fetchReply = () => ({ status: 429, body: { error: { message: 'rate' } } });
  let c1 = null; try { await w.nadoDesktop.sample({ input: 'a' }); } catch (e) { c1 = e; }
  ok(c1 && c1.code === 'rate_limited', '사용량 한도는 rate_limited (편집기가 아는 오류 이름)');
  ok(run('typeof initDeskClaude') === 'function', '편집기의 앱 Claude 연결(initDeskClaude)을 그대로 씀');
  await run('initDeskClaude()');
  ok(run('sampleFn === deskSample') && doc.body.classList.contains('has-claude'), '연결되면 편집기의 Claude 버튼이 켜짐');
  // 끊기
  const kp2 = w.nadoDesktop.connectClaude(); const kd2 = await until(() => doc.querySelector('#nt-key'));
  const del = [...kd2.querySelectorAll('button')].find(b => b.textContent === '연결 끊기');
  ok(!!del && !del.hidden, '연결된 뒤에는 [연결 끊기]'); del.click(); await kp2;
  ok(!w.localStorage.getItem('nadoboard-tablet-claude'), '연결 끊기: 저장한 키를 지움');

  // 3-6. 보내기 (다른 앱으로)
  await w.nadoTablet.share({ name: '1화.ndc', data: '# 하나' });
  ok(w.__shared.length === 1 && /share\/1화\.ndc$/.test(w.__shared[0].files[0]), '보내기: 임시 폴더에 쓰고 안드로이드 공유 창');
  // [파일 → 인쇄·PDF로 저장]: 나도보드가 nadoTablet.print(html, 이름)을 부르면 안드로이드 인쇄 창(앱 안 플러그인 NadoPrint)으로
  await w.nadoTablet.print('<style>@page { size: A4 landscape; }</style><p>콘티</p>', '하루의길_1화.ndc');
  await w.nadoTablet.print('<p>대본</p>', 'a/b:c');
  ok(w.__printed.length === 2 && w.__printed[0].landscape === true && w.__printed[0].name === '하루의길_1화' && w.__printed[0].html.includes('콘티') && w.__printed[1].landscape === false && w.__printed[1].name === 'abc', '인쇄·PDF로 저장: 인쇄 창으로 (콘티 표는 가로, 이름에서 확장자·못 쓰는 글자 뺌)');
  // 나도보드 클라우드 창용 창구: 작품 목록·작품 폴더 핸들 (없으면 만들기, 이름 다듬기)
  // 결제 등 바깥 주소: nadoTablet.openChrome(url) → 앱 안 플러그인 NadoBrowser (크롬, 없으면 기본 브라우저). http·https만
  { const r = await w.nadoTablet.openChrome(' https://nadotool.com/pay.html ');
    const bad = []; for (const u of ['javascript:alert(1)', 'file:///sdcard/a', '', 'nadotool.com/pay.html']) { try { await w.nadoTablet.openChrome(u); } catch (e) { bad.push(e.name); } }
    ok(r.app === 'chrome' && r.chrome === true && w.__opened.length === 1 && w.__opened[0] === 'https://nadotool.com/pay.html' && bad.length === 4 && bad.every(n => n === 'TypeError'), '결제는 크롬으로: nadoTablet.openChrome (http·https 주소만, 다른 것은 막음)');
    w.__browserApp = 'browser'; const r2 = await w.nadoTablet.openChrome('https://nadotool.com/pay.html'); w.__browserApp = 'chrome';
    ok(r2.app === 'browser' && r2.chrome === false, '크롬이 없어 기본 브라우저로 열었으면 chrome: false (나도보드가 크롬 없음 안내)'); }
  { let miss = null; try { await w.nadoTablet.workDir('없는작품'); } catch (e) { miss = e; }
    const dh = await w.nadoTablet.workDir('구름/받기:', { create: true });
    ok(miss && miss.name === 'NotFoundError' && dh.kind === 'directory' && dh.name === '구름받기' && dh._root === '구름받기' && (await w.nadoTablet.works()).includes('구름받기'), 'nadoTablet.workDir: 없으면 NotFound, create면 문서/NadoBoard/에 만들고 핸들(폴더 키 d:이름)');
    await write(dh, '1화.ndc', '# 받음'); ok(txt('NadoBoard/구름받기/1화.ndc') === '# 받음', 'workDir 핸들로 쓰기'); }
  if (hasCloud) { // 나도보드에 클라우드 창이 있으면 고르기 창의 [☁ 클라우드]는 그 창을 연다 (창 하나로)
    let opened = 0; const keepOpen = w.openCloudWindow; w.openCloudWindow = () => { opened++; };
    const pk = w.showDirectoryPicker().catch(e => e); const pd = await until(() => doc.querySelector('#nt-pick'));
    [...pd.querySelectorAll('button')].find(b => /클라우드/.test(b.textContent)).click();
    const r = await pk; w.openCloudWindow = keepOpen;
    ok(opened === 1 && r && r.name === 'AbortError' && !doc.querySelector('#nt-pick') && !doc.querySelector('#nt-cloud'), '나도보드 클라우드 창(openCloudWindow)이 있으면 그 창으로 (태블릿 창은 안 띄움)');
    const td = await w.nadoCloudTarget('비/오는:날', { id: 'w77', rating: '19' });
    ok(td.name === '비오는날' && td._root === '비오는날' && (await w.nadoTablet.works()).includes('비오는날') && w.nadoCloudSyncOpts().lazy === true, '나도보드 [이 기기로 받기]용 nadoCloudTarget: 문서/NadoBoard/<이름> 핸들, 받기 설정은 그림 나중에(lazy)');
  }

  // 3-6b. 마스터 콘티(_마스터.ndc) 백업 규칙 (NDC-SPEC 4절, ndc-master.js — 데스크톱 fsguard 와 같음)
  ok(HEAD.includes('ndc-master.js') === hasMaster && EXTRA.includes('ndc-master.js') === hasMaster, 'ndc-master.js 가 있으면 앱에 함께 넣고 연결 코드보다 먼저 읽음');
  if (hasMaster) {
    const M = w.NadoMaster, bdir = 'NadoBoard/하루의길/.nado-backup/';
    const bnames = () => [...files.keys()].filter(k => k.startsWith(bdir)).map(k => k.slice(bdir.length));
    ok(bnames().some(n => M.parseBackupName(n) && M.parseBackupName(n).target === '1화.ndc'), '화 파일 백업 이름: 시각_파일이름 (ndc-master.js 규칙)');
    put('NadoBoard/하루의길/구성.md', ['---', 'format: ndc-outline', 'title: 하루의길', '---', ''].join('\n'));
    const m1 = ['---', 'format: ndc-master', 'version: 0.3', 'title: 하루의길', '---', '', '### 1화. 시작', ''].join('\n'), m2 = m1.replace('시작', '출발');
    let r1 = await w.nadoDesktop.write('하루의길', '_마스터.ndc', m1);
    ok(!files.has('NadoBoard/하루의길/구성.md') && r1.moved.length === 1 && bnames().some(n => /구성.md$/.test(n)), '마스터를 쓰면 예전 구성.md 는 백업하고 치움');
    const r2 = await w.nadoDesktop.write('하루의길', '_마스터.ndc', m2);
    const bl = await w.nadoDesktop.backups('하루의길', '_마스터.ndc');
    ok(/_마스터\.ndc$/.test(r2.backup) && bl.length === 1 && bl[0].note, '마스터 백업: 시각_바꾼내용_마스터.ndc (바꾼 내용 저절로) ' + (bl[0] && bl[0].name));
    const rb = await w.nadoDesktop.readBackup('하루의길', bl[0].name);
    ok(new TextDecoder().decode(rb.data) === m1, '되돌리기용 백업 읽기 (readBackup)');
    let eb = ''; try { await w.nadoDesktop.readBackup('하루의길', '../1화.ndc'); } catch (e) { eb = e.name; }
    ok(eb === 'NotAllowedError', '백업 이름이 아니면 읽지 않음');
    for (let i = 0; i < 55; i++) { const n = M.backupName('1화.ndc', '', new Date(2026, 9, 1 + (i % 28), 10, i), x => files.has(bdir + x)); put(bdir + n, 'x'); }
    await write(dh, '1화.ndc', '# 셋');
    ok(bnames().filter(n => (M.parseBackupName(n) || {}).target === '1화.ndc').length < 57, '백업이 쌓이면 솎아 냄 (최근 50개 + 하루 1개 + 한 달 1개)');
  }

  // 3-7. 레퍼런스 보관함 (데스크톱판 lib/refs.js 와 같은 모양): 문서/NadoBoard/.refs/
  ok((await w.nadoDesktop.refs()).items.length === 0, '보관함이 없으면 빈 목록');
  files.set('NadoBoard/.refs', null); files.set('NadoBoard/.refs/thumbs', null); files.set('NadoBoard/.refs/lines', null);
  put('NadoBoard/.refs/library.json', '﻿' + JSON.stringify({ items: [{ id: 'a1', title: '수채', style: { 채색: '수채' }, thumb: 'x', lineImage: 'lines/a1.jpg' }, { id: '../bad', title: '나쁜 id' }, 7] }));
  put('NadoBoard/.refs/thumbs/a1.jpg', new Uint8Array([255, 216, 255]));
  put('NadoBoard/.refs/lines/a1.jpg', new Uint8Array([255, 216, 1]));
  const refs = (await w.nadoDesktop.refs()).items;
  ok(refs.length === 2 && refs[0].thumb === 'data:image/jpeg;base64,/9j/' && refs[0].lineThumb === 'data:image/jpeg;base64,/9gB' && !refs[1].thumb, '보관함: 작은 그림·선 확대는 data: 주소, 이상한 id는 그림 없이, 잘못된 항목은 뺌');
  const pick3 = w.showDirectoryPicker(); const d4 = await until(() => doc.querySelector('#nt-pick'));
  ok(![...d4.querySelectorAll('.nt-work')].some(b => /\.refs/.test(b.textContent)), '보관함(.refs)은 작품 목록에 안 보임');
  [...d4.querySelectorAll('button')].find(b => b.textContent === '취소').click(); await pick3.catch(() => {});
  ok(/push-refs/.test(read('package.json')) && /push-works/.test(read('package.json')), 'PC에서 작품·레퍼런스를 옮기는 명령 (npm run push-works / push-refs)');

  // 3-8. 나도 클라우드 (cloud/client.js 가 저장소에 있을 때): 로그인 → 받기(그림은 나중에) → 열 때 받기 → 올리기 → 충돌 → 19세 가림
  ok(HEAD.includes('cloud/client.js') === hasCloud && EXTRA.includes('cloud/client.js') === hasCloud, '클라우드 모듈이 있으면 앱에 함께 넣음');
  if (!hasCloud) ok(!w.nadoTablet.cloudDialog && !doc.querySelector('#nt-cloud-st'), '클라우드 모듈이 없으면 클라우드 기능 없음');
  else {
    const S = w.__nadoTabletShim;
    // 나도보드에 클라우드 화면이 있으면(edMode) 맞춘 모습은 나도보드 기록(localStorage 'nadoboard-cloud')에, 상태 표시도 나도보드 것
    const edMode = run("typeof cloudSync === 'function' && typeof folderAdapter === 'function'");
    const ls = k => JSON.parse(w.localStorage.getItem(k) || '{}');
    const edSc = () => { const o = ls('nadoboard-cloud'); return run("typeof cloudScope === 'function'") ? w.cloudScope(o) : o; };
    const stateOf = n => edMode ? (edSc().state || {})[(edSc().works || {})['d:' + n]] : JSON.parse(txt('NadoBoard/' + n + '/.nado-cloud.json'));
    const badge = k => { const b = doc.querySelector('#nt-cloud-st'); return edMode ? (!b || b.hidden) : !!b && b.textContent.includes(k); };
    w.localStorage.setItem('nadoboard-nado-ai', JSON.stringify({ token: 'x' }));
    ok(S.apiOf() === 'https://nado-api.atr2023korea.workers.dev', '서버 주소가 빈칸이면 실제 서버로 (localhost 시험 서버로 가서 클라우드 그림 받기가 실패하던 문제)');
    w.localStorage.setItem('nadoboard-nado-ai', JSON.stringify({ api: 'http://localhost:8787' }));
    csAdd('w9', '구름길', '19', { '작품설정.md': '# 구름길', '구름길_1화.ndc': '# 1화', 'assets/c1.png': 'PNG!' });
    // 작품 고르기 창에 [☁ 클라우드] (말풍선)
    const edWin = w.openCloudWindow, edWin2 = w.nadoCloudWindow; w.openCloudWindow = w.nadoCloudWindow = undefined; // 태블릿 자체 창 시험(나도보드 클라우드 창이 없는 판처럼). 아래 3-9 앞에서 되돌림
    const pk = w.showDirectoryPicker(); const pd = await until(() => doc.querySelector('#nt-pick'));
    const cb = [...pd.querySelectorAll('button')].find(b => /클라우드/.test(b.textContent));
    ok(!!cb && cb.dataset.tip.includes('\n'), '작품 고르기 창에 [☁ 클라우드] 버튼 (말풍선)');
    cb.click();
    const gBtn = () => [...doc.querySelectorAll('#nt-cloud button')].find(b => /구글로 로그인/.test(b.textContent));
    await until(gBtn);
    const cd = doc.querySelector('#nt-cloud');
    ok(!!cd && !cd.querySelector('input[type=email]') && [...cd.querySelectorAll('button')].every(b => (b.dataset.tip || '').includes('\n')), '클라우드 창: 처음엔 구글 로그인 버튼 하나(이메일 코드 없음), 모든 버튼 말풍선');
    w.NADO_GOOGLE_CLIENT_ID = ''; // 클라이언트 ID가 없는 판처럼
    gBtn().click(); await wait(40);
    ok(/준비 중/.test(cd.textContent) && w.__social.logins === 0 && !w.nadoTablet.googleReady(), '구글 클라이언트 ID가 아직 없으면 "준비 중" (플러그인을 부르지 않음)');
    { const eb = doc.querySelector('#nt-err'), okb = eb && eb.querySelector('button');
      ok(!!eb && eb.hasAttribute('open') && /준비 중/.test(eb.textContent) && okb && okb.dataset.tip.includes('\n'), '안 되는 일은 화면 가운데 창으로 크게 알림 (확인 버튼 말풍선)');
      okb && okb.click(); ok(!doc.querySelector('#nt-err'), '확인을 누르면 알림 창이 닫힘'); }
    w.NADO_GOOGLE_CLIENT_ID = 'web-test.apps.googleusercontent.com';
    w.__social.cancel = true; gBtn().click(); await wait(40);
    ok(/취소/.test(cd.textContent) && !cs.google, '구글 로그인을 취소하면 알리고 서버에 보내지 않음');
    w.__social.cancel = false;
    cs.googleFail = 'bad_google'; gBtn().click(); await wait(40);
    ok(/확인하지 못했/.test(cd.textContent) && !JSON.parse(w.localStorage.getItem('nadoboard-nado-ai')).token, '서버가 bad_google(401)이면 다시 로그인하라고 알림');
    cs.googleFail = 'not_ready'; gBtn().click(); await wait(40);
    ok(/준비 중/.test(cd.textContent), '서버가 not_ready(501)이면 "준비 중"');
    cs.googleFail = '';
    gBtn().click();
    const getBtn = await until(() => [...cd.querySelectorAll('button')].find(b => b.textContent === '받기'));
    ok(w.__social.inits.at(-1).google.webClientId === 'web-test.apps.googleusercontent.com' && cs.google && cs.google.idToken && /^태블릿/.test(cs.google.device) && cs.google.scopes.includes('cloud') && cs.google.scopes.includes('ai'),
      '구글 로그인: 플러그인(Credential Manager)에 웹 클라이언트 ID, 받은 ID 토큰·기기 이름·범위를 /v1/auth/google 로');
    const au = JSON.parse(w.localStorage.getItem('nadoboard-nado-ai'));
    ok(au.token === 'tok1' && au.email === 'writer@gmail.com' && /^https:\/\/nado-api\./.test(au.api) && w.nadoTablet.googleReady() && typeof w.nadoTablet.googleLogin === 'function', '토큰은 나도 AI와 함께 씀(시험 서버 주소였으면 진짜 서버 주소로), 편집기 구글 버튼용 nadoTablet.googleLogin');
    ok(/구름길 · 19/.test(cd.textContent), '클라우드 작품 목록 (19세 표시)');
    getBtn.click();
    const openBtn = await until(() => [...cd.querySelectorAll('button')].find(b => b.textContent === '열기'));
    ok(!!openBtn && txt('NadoBoard/구름길/구름길_1화.ndc') === '# 1화' && !files.has('NadoBoard/구름길/assets/c1.png'), '받기: 글은 받고 그림 원본은 나중에 (데이터 아끼기)');
    const st0 = stateOf('구름길');
    ok(st0 && st0.work === 'w9' && st0.remote['assets/c1.png'], '맞춘 모습을 기억 (나중에 받을 그림 포함) — ' + (edMode ? '나도보드 클라우드 기록' : '.nado-cloud.json'));
    if (edMode) ok(ls('nadoboard-cloud').on === true && !files.has('NadoBoard/구름길/.nado-cloud.json') && ![...cd.querySelectorAll('button')].some(b => b.textContent === '지금 작품 올리기'), '나도보드에 클라우드가 있으면: 받은 작품을 나도보드 클라우드에 이어 줌 (맞추기·올리기는 나도보드가)');
    openBtn.click(); let fin = ''; try { fin = (await pk).name; } catch { }
    ok(fin === '구름길', '[열기]: 받은 작품을 바로 고름');
    const gd = new S.DirHandle('구름길', '', '구름길');
    const nm = []; for await (const [n] of gd.entries()) nm.push(n);
    ok(!nm.includes('.nado-cloud.json') && nm.includes('구름길_1화.ndc'), '목록에 .nado-cloud.json 은 안 보임');
    const cimg = await (await (await gd.getDirectoryHandle('assets')).getFileHandle('c1.png')).getFile();
    ok((await cimg.arrayBuffer()).byteLength === 4 && !stateOf('구름길').remote['assets/c1.png'], '컷을 열 때(그림 읽을 때) 그 그림만 받음');
    await wait(80);
    ok(doc.body.classList.contains('nt-hide19') && /blur/.test([...doc.querySelectorAll('style')].map(x => x.textContent).join('')), '19세 작품은 그림을 흐리게 (기본)');
    w.localStorage.setItem('nadoboard-tablet-cloud', JSON.stringify({ show19: true })); S.hooks.opened('구름길'); await wait(80);
    ok(!doc.body.classList.contains('nt-hide19'), '설정에서 켜면 보임');
    await until(() => !S.busy, 500);
    // 고치고 올리기
    await write(gd, '구름길_1화.ndc', '# 1화 고침');
    const r1 = await S.syncNow('구름길');
    ok(r1 && r1.pushed >= 1 && cs.blobs[H(Buffer.from('# 1화 고침'))] && badge('☁✓'), '저장한 것을 올림, 상태 ☁✓ (나도보드 클라우드가 있으면 그쪽 표시)');
    // 다른 기기에서도 같은 파일을 고침 → 충돌: 둘 다 남김
    const wk = cs.works.w9; const ob = Buffer.from('# PC에서 고침'); cs.blobs[H(ob)] = ob; wk.rev++; wk.files['구름길_1화.ndc'] = { h: H(ob), n: 1 }; wk.log[wk.rev] = ['구름길_1화.ndc'];
    await write(gd, '구름길_1화.ndc', '# 태블릿에서 고침');
    const r2 = await S.syncNow('구름길');
    ok(r2 && r2.conflicts.length === 1 && badge('⚠'), '충돌: 상태 ⚠');
    ok(txt('NadoBoard/구름길/구름길_1화.ndc') === '# PC에서 고침' && txt('NadoBoard/구름길/구름길_1화 (태블릿).ndc') === '# 태블릿에서 고침', '둘 다 남김: 지금 판 + 따로 남긴 판');
    ok([...files.keys()].some(k => /^NadoBoard\/구름길\/\.nado-backup\/.*클라우드받기/.test(k)), '받은 내용으로 바꾸기 전 백업 (시각_클라우드받기_파일이름)');
    [...doc.querySelectorAll('#nt-cloud')].forEach(d => d.remove());
    if (edMode) w.nadoTablet.cloudDialog(); else doc.querySelector('#nt-cloud-st').click();
    const cmp = await until(() => [...doc.querySelectorAll('#nt-cloud button')].find(b => b.textContent === '두 판 비교'));
    ok(!!cmp, '상태를 누르면 클라우드 창, 충돌은 [두 판 비교]');
    cmp.click();
    const pane = await until(() => doc.querySelector('#nt-cloud .nt-compare'));
    ok(pane && /PC에서 고침/.test(pane.textContent) && /태블릿에서 고침/.test(pane.textContent), '두 판을 나란히 보여 줌');
    [...doc.querySelectorAll('#nt-cloud button')].find(b => b.textContent === '닫기').click();
    // 인터넷이 없으면 기기에 저장하고 ✕
    cs.offline = true;
    let off = ''; try { await S.syncNow('구름길'); } catch (e) { off = e.message || 'x'; }
    ok(off && badge('✕') && txt('NadoBoard/구름길/구름길_1화.ndc') === '# PC에서 고침', '인터넷이 없으면 ✕, 작품은 기기에 그대로');
    cs.offline = false;
    // 폴더 어댑터: 마스터 백업은 목록에 들어감, 화 백업은 안 들어감
    put('NadoBoard/구름길/.nado-backup/2026-12-01_1000_마스터.ndc', 'm'); put('NadoBoard/구름길/.nado-backup/2026-12-01_1000_1화.ndc', 'x');
    const lst = await S.cloudFolder('구름길').list();
    ok(lst.includes('.nado-backup/2026-12-01_1000_마스터.ndc') && !lst.includes('.nado-backup/2026-12-01_1000_1화.ndc') && !lst.includes('.nado-cloud.json'), '폴더 어댑터 목록: 마스터 백업만 함께');
    w.openCloudWindow = edWin; w.nadoCloudWindow = edWin2;
  }

  // 3-9. 진짜 클라우드 서버 코드(server/core + cloud/server, 메모리 저장)로: PC(folder-node)에서 올린 작품을 태블릿에서 받고, 태블릿에서 고친 것을 PC가 받음
  if (hasCloud && fs.existsSync(path.join(ROOT, 'cloud', 'server.js'))) {
    const S = w.__nadoTabletShim;
    const { createApp } = require(path.join(ROOT, 'server/core'));
    const { createStore } = require(path.join(ROOT, 'server/store'));
    const mock = require(path.join(ROOT, 'server/providers/mock'));
    const { createCloud } = require(path.join(ROOT, 'cloud/server'));
    const { createCloudStore } = require(path.join(ROOT, 'cloud/store'));
    const { createVault } = require(path.join(ROOT, 'cloud/crypto'));
    const { createNodeFolder } = require(path.join(ROOT, 'cloud/folder-node'));
    const C = require(CLOUD_JS);
    let clock = 1_800_000_000_000;
    const cloudSrv = createCloud({ store: createCloudStore(), vault: createVault(crypto.randomBytes(32)), now: () => clock });
    const handle = createApp({ store: createStore(), providers: { text: mock, image: { mock } }, now: () => clock, dev: true, cloud: cloudSrv });
    cs.real = (url, init = {}) => handle(new Request(url, init));
    const login = async device => { const c = C.createClient({ api: 'http://localhost', fetch: cs.real }); const { devCode } = await c.start('writer@example.com'); const j = await c.verify('writer@example.com', devCode, device, ['ai', 'cloud']); clock += 61000; return { c, j }; };
    // PC: 작품 폴더를 올림
    const os = require('os');
    const pcDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nado-tab-'));
    fs.writeFileSync(path.join(pcDir, '작품설정.md'), '# 바다'); fs.writeFileSync(path.join(pcDir, '바다_1화.ndc'), '# 1화 PC');
    fs.mkdirSync(path.join(pcDir, 'assets')); fs.writeFileSync(path.join(pcDir, 'assets', 'c1.png'), Buffer.from([137, 80, 78, 71]));
    const pc = await login('작업실 PC');
    const wk = await pc.c.createWork('바다', 'all');
    await C.syncWork(pc.c, wk.id, createNodeFolder(pcDir));
    // 태블릿: 로그인(토큰은 나도 AI와 함께) → 받기 (그림은 나중에)
    const tab = await login('갤럭시 탭');
    w.localStorage.setItem('nadoboard-nado-ai', JSON.stringify({ api: 'http://localhost', token: tab.j.token }));
    w.localStorage.setItem('nadoboard-tablet-cloud', '{}');
    await S.cloudFolder('바다').saveState({ work: wk.id, rev: 0, files: {}, remote: {} });
    const g = await S.syncNow('바다');
    ok(g && txt('NadoBoard/바다/바다_1화.ndc') === '# 1화 PC' && !files.has('NadoBoard/바다/assets/c1.png'), '진짜 서버: PC에서 올린 작품을 태블릿이 받음 (그림은 나중에)');
    const bd = new S.DirHandle('바다', '', '바다');
    const img = await (await (await bd.getDirectoryHandle('assets')).getFileHandle('c1.png')).getFile();
    ok((await img.arrayBuffer()).byteLength === 4, '진짜 서버: 컷을 열 때 그림을 받음 (해시 확인)');
    // 태블릿에서 고침 → PC가 받음
    await write(bd, '바다_1화.ndc', '# 1화 태블릿');
    const up = await S.syncNow('바다');
    await C.syncWork(pc.c, wk.id, createNodeFolder(pcDir));
    ok(up && up.pushed >= 1 && fs.readFileSync(path.join(pcDir, '바다_1화.ndc'), 'utf8') === '# 1화 태블릿', '진짜 서버: 태블릿에서 고친 것을 PC가 받음 (이어 쓰기)');
    const dv = await tab.c.devices();
    ok(dv.items.some(x => x.name === '갤럭시 탭') && dv.items.some(x => x.name === '작업실 PC'), '진짜 서버: 기기 목록에 태블릿 이름이 남음');
    // 진짜 서버의 구글 로그인 길(서버가 구글 로그인을 지원하는 판일 때): 이메일 코드가 닫힌 실제 서버처럼 dev 아님
    if (fs.readFileSync(path.join(ROOT, 'server/core.js'), 'utf8').includes('/v1/auth/google')) {
      const google = { verifyIdToken: async t => { if (!/^gid-/.test(t)) { const e = new Error('bad'); e.code = 'bad_google'; throw e; } return { sub: '1098765', email: 'writer@gmail.com' }; } };
      const gApp = createApp({ store: createStore(), providers: { text: mock, image: { mock } }, now: () => clock, google, cloud: cloudSrv });
      cs.real = (url, init = {}) => gApp(new Request(url, init));
      w.NADO_GOOGLE_CLIENT_ID = 'web-test.apps.googleusercontent.com';
      w.localStorage.setItem('nadoboard-nado-ai', JSON.stringify({ api: 'http://localhost' }));
      const gj = await S.googleLogin();
      const me = await C.createClient({ api: 'http://localhost', fetch: cs.real, token: gj.token }).devices();
      ok(gj.token && gj.user.email === 'writer@gmail.com' && me.items.some(x => /^태블릿/.test(x.name)), '진짜 서버: 구글 ID 토큰으로 로그인(/v1/auth/google), 기기 이름 남음');
      let bad = null; w.__social.login = async () => ({ result: { idToken: 'forged' } });
      try { await S.googleLogin(); } catch (e) { bad = e; }
      ok(bad && bad.code === 'bad_google', '진짜 서버: 확인 안 되는 토큰은 bad_google');
      const r = await gApp(new Request('http://localhost/v1/auth/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"email":"a@b.co"}' }));
      ok(r.status === 404, '진짜 서버(실제 설정): 이메일 코드 로그인은 닫힘');
    }
    fs.rmSync(pcDir, { recursive: true, force: true });
    cs.real = null;
  }

  // 4. 문구: 한국어 먼저, 영어 짝 (철칙 2)
  const tk = /const T = \{\s*ko: \{([\s\S]*?)\n    \},\n    en: \{([\s\S]*?)\n    \},/.exec(shimSrc);
  const keyList = s => [...s.matchAll(/(?:^\s*|, )([A-Za-z_]\w*): ['`]/gm)].map(m => m[1]);
  const keys = s => keyList(s).sort().join();
  const ex = [...shimSrc.matchAll(/Object\.assign\(T\.(ko|en), \{([\s\S]*?)\n  \}\);/g)];
  const exKeys = l => keyList(ex.filter(m => m[1] === l).map(m => m[2]).join('\n')).sort().join();
  ok(tk && keys(tk[1]) === keys(tk[2]) && ex.length >= 2 && exKeys('ko') === exKeys('en') && exKeys('ko').length > 50, '연결 코드 문구: 한국어·영어 짝이 같음');
  w.localStorage.setItem('nadoboard-prefs', JSON.stringify({ lang: 'en' }));
  const p3 = w.showDirectoryPicker(); const d3 = await until(() => doc.querySelector('#nt-pick'));
  ok(/Choose a work folder/.test(d3.textContent), '화면 언어를 영어로 하면 창도 영어');
  [...d3.querySelectorAll('button')].find(b => b.textContent === 'Cancel').click(); await p3.catch(() => {});

  // 4-9. API 키 보안 저장소 (2026-12-04 보안 점검): 앱에 NadoSecret(안드로이드 Keystore 암호화)이 있으면 키는 거기에만
  {
    const sec = new JSDOM('<!doctype html><html><head></head><body></body></html>', { runScripts: 'outside-only', url: 'https://localhost/' });
    const sw = sec.window, store = new Map();
    fakeCap(sw);
    sw.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    sw.HTMLDialogElement.prototype.close = function () { if (!this.open) return; this.open = false; this.dispatchEvent(new sw.Event('close')); };
    const NadoSecret = { async get({ name }) { return { value: store.get(name) || '' }; }, async set({ name, value }) { if (value) store.set(name, value); else store.delete(name); } };
    sw.Capacitor.Plugins.NadoSecret = NadoSecret; sw.Capacitor.isPluginAvailable = n => n === 'NadoSecret';
    sw.localStorage.setItem('nadoboard-tablet-claude', JSON.stringify({ key: 'sk-ant-old' })); // 예전 판이 평문으로 넣어 둔 키
    sw.eval(shimSrc);
    const st = await sw.nadoDesktop.claudeStatus();
    ok(st.connected && store.get('claude') === 'sk-ant-old' && !sw.localStorage.getItem('nadoboard-tablet-claude'), '예전 localStorage 키는 처음 켤 때 보안 저장소로 옮기고 평문은 지움');
    fetchReply = () => ({ status: 200, body: { content: [{ type: 'text', text: '답' }], stop_reason: 'end_turn' } });
    await sw.nadoDesktop.sample({ input: '안녕' });
    ok(fetches.at(-1).opt.headers['x-api-key'] === 'sk-ant-old', '요청은 보안 저장소의 키로');
    const kp3 = sw.nadoDesktop.connectClaude(); const kd3 = await until(() => sw.document.querySelector('#nt-key'));
    fetchReply = () => ({ status: 200, body: { data: [] } });
    kd3.querySelector('input').value = 'sk-ant-new'; kd3.querySelector('button.primary').click(); await kp3;
    ok(store.get('claude') === 'sk-ant-new' && !sw.localStorage.getItem('nadoboard-tablet-claude'), '새 키도 보안 저장소에만 (localStorage에 평문 없음)');
    const kp4 = sw.nadoDesktop.connectClaude(); const kd4 = await until(() => sw.document.querySelector('#nt-key'));
    [...kd4.querySelectorAll('button')].find(b => b.textContent === '연결 끊기').click(); await kp4;
    ok(!store.has('claude') && !(await sw.nadoDesktop.claudeStatus()).connected, '연결 끊기: 보안 저장소의 키도 지움');
    sec.window.close();
  }

  // 4-10. 새 버전 알림 (2026-12-04 대표님 지시): 켤 때 서버에 최신 태블릿판을 묻고, 새 판이면 [받기]로 크롬에서 내려받기
  {
    const S = w.__nadoTabletShim, card = () => doc.querySelector('#nt-update');
    const prefs0 = w.localStorage.getItem('nadoboard-prefs'); w.localStorage.setItem('nadoboard-prefs', JSON.stringify({ ...JSON.parse(prefs0 || '{}'), lang: 'ko' })); // 앞 시험이 영어로 바꿔 둠
    w.__latest = null; doc.querySelector('#nt-update')?.remove();
    ok(await S.updateOnStart() === null && !card() && /\/v1\/app\/latest\?app=tablet&v=0\.1\.0$/.test(w.__latestCalls.at(-1)), '서버가 모르면(404) 조용히 넘어감, 묻는 주소는 /v1/app/latest?app=tablet&v=<지금 판>');
    w.__latest = { version: '0.1.0', code: 1, url: 'https://nadotool.com/download/nadoboard.apk' };
    ok(await S.updateOnStart() === null && !card(), '같은 판(code가 같음)이면 알림 없음');
    w.__latest = { version: '9.9.9', code: 999, url: 'https://evil.example.com/x.apk' };
    ok(await S.updateOnStart() === null && !card(), '내려받기 주소가 나도·GitHub https가 아니면 알림 없음');
    w.__latest = { tablet: { version: '1.0.1', code: 101, url: 'https://nadotool.com/download/NadoBoard-Tablet-1.0.1.apk', notes: '버그를 고쳤어요', notesEn: 'Bug fixes' } };
    const u = await S.updateOnStart();
    const c = card(), bs = c ? [...c.querySelectorAll('button')] : [];
    ok(u && u.code === 101 && c && /새 버전이 있어요 \(0\.1\.0 → 1\.0\.1\)/.test(c.textContent) && /버그를 고쳤어요/.test(c.textContent), '새 판이면 알림 카드: 지금 판 → 새 판, 바뀐 점 ({tablet:{…}} 모양도 읽음)');
    ok(bs.filter(b => !b.hidden).length === 2 && bs.every(b => (b.dataset.tip || '').includes('\n')) && !bs.some(b => b.title), '[나중에]·[받기] 모두 말풍선 (철칙 1)');
    // [받기] (2026-12-05 대표님 "홈페이지 안 들어가고 바로 업데이트"): 앱 안에서 받기 → 저장 → 설치 허용 → 설치 창
    const U = w.__nadoUpd, opened0 = w.__opened.length, dlg = () => doc.querySelector('dialog.nt-center[open]');
    const press = async label => { const b = [...(dlg()?.querySelectorAll('button') || [])].find(x => x.textContent === label); if (b) b.click(); await wait(20); return !!b; };
    w.__upd = { allowed: false };
    run('dirty = true');
    let saved = 0; const save0 = w.nadoSaveNow; w.nadoSaveNow = async () => { saved++; run('dirty = false'); return true; };
    const pr = S.installUpdate(u, c);
    await until(() => dlg());
    ok(U.calls[0][0] === 'download' && U.calls[0][1] === 'https://nadotool.com/download/NadoBoard-Tablet-1.0.1.apk' && w.__opened.length === opened0, '[받기]: 크롬으로 가지 않고 앱 안에서 받음');
    ok(c.querySelector('.nt-upd-bar').value === 100, '받는 동안 진행 막대·% 표시 (다 받으면 100)');
    ok(saved === 1 && !run('dirty'), '설치 전에 저장 안 한 고침을 먼저 저장');
    const d1 = dlg();
    ok(d1 && /앱 설치 허용을 켜 주세요/.test(d1.textContent) && /나도보드 아래의 스위치/.test(d1.textContent) && [...d1.querySelectorAll('button')].every(b => (b.dataset.tip || '').includes('\n')), '설치 허용이 꺼져 있으면 가운데 창으로 무엇을 켤지 알림 (버튼 말풍선)');
    await press('설정 열기');
    ok(await pr === 'installer' && U.calls.map(x => x[0]).join(',') === 'download,canInstall,settings,install', '[설정 열기] → 돌아와 켜져 있으면 설치 창까지 이어 감');
    // 받기 실패 → 가운데 창, 그때만 크롬으로 받기
    U.calls.length = 0; w.__upd = { fail: '받는 중에 끊겼어요.' };
    const pr2 = S.installUpdate(u, c);
    await until(() => dlg());
    ok(/새 버전을 받지 못했어요/.test(dlg().textContent) && /받는 중에 끊겼어요/.test(dlg().textContent) && w.__opened.length === opened0, '받기 실패 → 가운데 창으로 알림');
    await press('크롬으로 받기');
    ok(await pr2 === 'chrome' && w.__opened.at(-1) === 'https://nadotool.com/download/NadoBoard-Tablet-1.0.1.apk', '실패했을 때만 [크롬으로 받기]로 예전 길');
    // 새 판이 아닌 파일·저장 실패·AI 작업 중
    U.calls.length = 0; w.__upd = { newer: false, allowed: true };
    const pr3 = S.installUpdate(u, c); await until(() => dlg());
    ok(/새 버전이 아니에요/.test(dlg().textContent), '받은 파일이 더 새 판이 아니면 설치하지 않음'); await press('닫기'); ok(await pr3 === 'failed' && !U.calls.some(x => x[0] === 'install'), '그때는 설치 창을 띄우지 않음');
    U.calls.length = 0; w.__upd = { allowed: true }; run('dirty = true'); w.nadoSaveNow = async () => false;
    const pr4 = S.installUpdate(u, c); await until(() => dlg());
    ok(/저장하지 못했어요/.test(dlg().textContent), '저장하지 못하면 가운데 창으로 알리고'); await press('닫기'); ok(await pr4 === 'saveFailed' && !U.calls.some(x => x[0] === 'install'), '설치하지 않음 (저장 안 한 글을 지킴)');
    run('dirty = false'); w.nadoSaveNow = save0;
    const busy0 = w.nadoAiBusy; w.nadoAiBusy = () => true; U.calls.length = 0;
    const pr5 = S.installUpdate(u, c); await until(() => dlg());
    ok(/AI가 일하는 중이에요/.test(dlg().textContent), 'AI 작업 중이면 끝난 뒤 하라고 알림'); await press('닫기'); ok(await pr5 === 'aiBusy' && !U.calls.some(x => x[0] === 'install'), 'AI 작업 중에는 설치하지 않음');
    w.nadoAiBusy = busy0; w.__upd = null;
    ok(card().querySelector('.nt-upd-stop').dataset.tip.startsWith('멈추기\n'), '[멈추기]도 말풍선');
    bs.find(b => b.textContent === '나중에').click();
    ok(!card(), '[나중에]: 카드 닫힘');
    w.__latest = { version: '1.0.2', code: 102, url: 'https://github.com/atr2023korea-creator/nado/releases/download/t/NadoBoard-Tablet.apk', force: true };
    await S.updateOnStart();
    ok(card() && ![...card().querySelectorAll('button')].some(b => b.textContent === '나중에') && /꼭 받아야/.test(card().textContent), '꼭 받아야 하는 판(force)은 [나중에] 없이 안내');
    card().remove(); w.__latest = null;
    if (prefs0 === null) w.localStorage.removeItem('nadoboard-prefs'); else w.localStorage.setItem('nadoboard-prefs', prefs0);
  }

  { // 앱 안 업데이트 네이티브 쪽 (NadoUpdatePlugin.java)
    const J = 'android/app/src/main/java/com/atrnova/nadoboard/', up = read(J + 'NadoUpdatePlugin.java'), amf = read('android/app/src/main/AndroidManifest.xml');
    ok(/registerPlugin\(NadoUpdatePlugin\.class\)/.test(read(J + 'MainActivity.java')) && /REQUEST_INSTALL_PACKAGES/.test(amf) && /FileProvider/.test(amf) && /<cache-path/.test(read('android/app/src/main/res/xml/file_paths.xml')), '앱 안 업데이트: 플러그인 등록, 설치 창 권한, FileProvider(캐시 폴더)');
    ok(/getPackageArchiveInfo/.test(up) && /getPackageName\(\)\.equals\(info\.packageName\)/.test(up) && /code > myCode\(\)/.test(up) && /ACTION_MANAGE_UNKNOWN_APP_SOURCES/.test(up) && /canRequestPackageInstalls/.test(up) && /application\/vnd\.android\.package-archive/.test(up) && /new Intent\(Intent\.ACTION_INSTALL_PACKAGE\)/.test(up), '받은 파일이 나도보드이고 더 새 판인지 확인, 설치 허용 설정 화면, 설치 창 (설치 프로그램으로 바로: 연결 앱 고르기 창 없이)');
    ok(/FLAG_DEBUGGABLE/.test(up) && !/networkSecurityConfig|cleartext/i.test(amf) && /127\.0\.0\.1/.test(read('android/app/src/debug/res/xml/network_security_config.xml')), 'http(127.0.0.1)는 디버그 앱에서만 (출시판은 https만)');
  }

  // 5. 앱이 아닐 때(설치형 웹앱·브라우저)는 아무것도 바꾸지 않음
  const web = new JSDOM('<!doctype html><html><head></head><body></body></html>', { runScripts: 'outside-only', url: 'http://localhost/' });
  web.window.eval(shimSrc);
  ok(!web.window.showDirectoryPicker && !web.window.nadoDesktop, '브라우저에서는 편집기 기능 그대로 (폴더 창구·앱 창구 없음)');
  ok(/__VERSION__/.test(read('web/sw.js')) && /__FILES__/.test(read('web/sw.js')) && /u\.origin !== location\.origin\) return/.test(read('web/sw.js')), '서비스 워커: 판마다 새 보관함, 바깥 주소(나도 AI 서버)는 건드리지 않음');
  process.exit();
}, 300);
