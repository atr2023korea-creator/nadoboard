// 구글 콘솔 "Android" OAuth 클라이언트에 넣을 값: 패키지 이름 + 서명 인증서 SHA-1 (공개 값)
//   npm run sha1                                   → 디버그 키(이 PC의 ~/.android/debug.keystore, 개발용 apk)
//   npm run sha1 -- <출시키.jks> <별칭>             → 출시 키 (키 비밀번호는 keytool이 직접 물어봄, 채팅·파일에 남기지 않음)
//   npm run sha1 -- --apk <서명된.apk>             → 이미 서명한 apk에서
// 플레이 스토어 앱 서명을 쓰면 플레이 콘솔 → 앱 무결성 → 앱 서명 키 인증서의 SHA-1도 따로 등록해야 한다.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const win = process.platform === 'win32';
const PKG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'capacitor.config.json'), 'utf8')).appId;
const jdk = [process.env.JAVA_HOME, win && 'C:/Program Files/Android/Android Studio/jbr', !win && '/Applications/Android Studio.app/Contents/jbr/Contents/Home'].filter(Boolean)
  .find(p => fs.existsSync(path.join(p, 'bin', win ? 'keytool.exe' : 'keytool')));
if (!jdk) { console.error('keytool을 못 찾았어요. 안드로이드 스튜디오를 설치하거나 JAVA_HOME을 정해 주세요.'); process.exit(1); }
const keytool = path.join(jdk, 'bin', win ? 'keytool.exe' : 'keytool');
const a = process.argv.slice(2);
// apk: v2 서명만 있으면(minSdk 24 이상, v1 JAR 서명 없음) keytool -printcert -jarfile 은 "Not a signed jar file" → SDK의 apksigner로 읽는다
if (a[0] === '--apk') {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || path.join(win ? process.env.LOCALAPPDATA || '' : path.join(os.homedir(), 'Library'), 'Android', 'Sdk');
  const bt = path.join(sdk, 'build-tools'), ver = fs.existsSync(bt) ? fs.readdirSync(bt).filter(v => fs.existsSync(path.join(bt, v, 'lib', 'apksigner.jar'))).sort((x, y) => x.localeCompare(y, undefined, { numeric: true })).pop() : '';
  if (!ver) { console.error('apksigner를 못 찾았어요. 안드로이드 SDK build-tools를 설치해 주세요.'); process.exit(1); }
  const r = spawnSync(path.join(jdk, 'bin', win ? 'java.exe' : 'java'), ['-jar', path.join(bt, ver, 'lib', 'apksigner.jar'), 'verify', '--print-certs', a[1]], { encoding: 'utf8' });
  const m = /certificate SHA-1 digest:\s*([0-9a-f]{40})/i.exec(r.stdout || '');
  if (r.status !== 0 || !m) { console.error((r.stdout || '') + (r.stderr || '') || '서명을 읽지 못했어요.'); process.exit(1); }
  console.log(`서명된 apk: ${a[1]}\n패키지 이름: ${PKG}\nSHA-1: ${m[1].toUpperCase().match(/../g).join(':')}`);
  process.exit(0);
}
let args, what;
if (a[0] === '--apk') { args = ['-printcert', '-jarfile', a[1]]; what = '서명된 apk: ' + a[1]; }
else if (a[0]) { args = ['-list', '-v', '-keystore', a[0], '-alias', a[1] || 'nado']; what = '출시 키: ' + a[0]; }
else {
  const ks = path.join(os.homedir(), '.android', 'debug.keystore');
  if (!fs.existsSync(ks)) { console.error('디버그 키가 아직 없어요. 먼저 npm run apk 로 한 번 만들어 주세요.'); process.exit(1); }
  args = ['-list', '-v', '-keystore', ks, '-alias', 'androiddebugkey', '-storepass', 'android']; what = '디버그 키(개발용): ' + ks;
}
const r = spawnSync(keytool, ['-J-Duser.language=en', ...args], { encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'] });
const sha1 = /SHA1:\s*([0-9A-F:]{59})/i.exec(r.stdout || '');
if (!sha1) { console.error(r.stdout || '지문을 읽지 못했어요.'); process.exit(1); }
console.log(`${what}\n패키지 이름: ${PKG}\nSHA-1: ${sha1[1].toUpperCase()}`);
