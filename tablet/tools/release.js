// 출시용 apk 만들기: 편집기 모으기 → cap sync → assembleRelease(출시 키로 서명) → dist/tablet/NadoBoard-Tablet-<판>.apk
//   npm run apk-release
// 출시 키가 없으면 멈춘다 → 먼저 node tools/release-key.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const T = path.join(__dirname, '..');
const win = process.platform === 'win32';
const PROPS = process.env.NADO_TABLET_SIGNING || path.join(os.homedir(), '.nado', 'tablet-release.properties');
const { unprotect, PASS_FILE } = require('./dpapi');
const run = (cmd, args, env) => { const r = spawnSync(cmd, args, { cwd: T, stdio: 'inherit', shell: win, env: env || process.env }); if (r.status !== 0) { console.error('실패: ' + cmd + ' ' + args.join(' ')); process.exit(1); } };

if (!fs.existsSync(PROPS)) { console.error(`출시 키 설정이 없어요: ${PROPS}\n먼저 node tools/release-key.js 로 키를 만들어 주세요.`); process.exit(1); }
const ver = (/versionName\s+"([^"]+)"/.exec(fs.readFileSync(path.join(T, 'android', 'app', 'build.gradle'), 'utf8')) || [])[1] || '0';
run('node', ['tools/prepare.js']);
run('npx', ['cap', 'sync', 'android']);
// 비밀번호: 환경 변수 NADO_KS_PASS → 잠근 예비본. gradle에는 환경 변수로만 넘긴다(명령줄·파일에 안 남김)
const pass = process.env.NADO_KS_PASS || (fs.existsSync(PASS_FILE) ? unprotect(PASS_FILE) : '');
if (!pass) { console.error(`출시 키 비밀번호를 못 찾았어요: ${PASS_FILE}`); process.exit(1); }
run('node', ['tools/gradle.js', 'assembleRelease'], { ...process.env, NADO_KS_PASS: pass });
const apk = path.join(T, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
if (!fs.existsSync(apk)) { console.error('서명된 출시 apk가 안 나왔어요(app-release-unsigned.apk만 있으면 키 설정을 확인).'); process.exit(1); }
const out = path.join(T, '..', 'dist', 'tablet', `NadoBoard-Tablet-${ver}.apk`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.copyFileSync(apk, out);
const buf = fs.readFileSync(out);
console.log(`\n출시 apk: ${out}\n크기: ${(buf.length / 1048576).toFixed(1)}MB\nSHA-256: ${crypto.createHash('sha256').update(buf).digest('hex')}`);
run('node', ['tools/sha1.js', '--apk', out]); // 구글 콘솔 Android 클라이언트에 등록할 SHA-1
