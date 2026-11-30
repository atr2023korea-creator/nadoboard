// 안드로이드 빌드 도우미: JDK·Android SDK 위치를 찾아 gradlew를 돌린다. 예) node tools/gradle.js assembleDebug
// JDK: JAVA_HOME → 안드로이드 스튜디오에 들어 있는 JBR 순서. SDK: ANDROID_HOME → %LOCALAPPDATA%/Android/Sdk.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const AND = path.join(__dirname, '..', 'android');
const win = process.platform === 'win32';
function findJava() {
  const c = [process.env.JAVA_HOME, win && 'C:/Program Files/Android/Android Studio/jbr', !win && '/Applications/Android Studio.app/Contents/jbr/Contents/Home'].filter(Boolean);
  return c.find(p => fs.existsSync(path.join(p, 'bin', win ? 'java.exe' : 'java')));
}
function findSdk() {
  const c = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, win && process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'), !win && path.join(process.env.HOME || '', 'Library/Android/sdk')].filter(Boolean);
  return c.find(p => fs.existsSync(path.join(p, 'platforms')));
}
const java = findJava(), sdk = findSdk();
if (!java) { console.error('JDK를 못 찾았어요. 안드로이드 스튜디오를 설치하거나 JAVA_HOME을 정해 주세요.'); process.exit(1); }
if (!sdk) { console.error('Android SDK를 못 찾았어요. 안드로이드 스튜디오에서 SDK를 설치하거나 ANDROID_HOME을 정해 주세요.'); process.exit(1); }
fs.writeFileSync(path.join(AND, 'local.properties'), 'sdk.dir=' + sdk.split(path.sep).join('/') + '\n');
const args = process.argv.slice(2).length ? process.argv.slice(2) : ['assembleDebug'];
const r = spawnSync(win ? `"${path.join(AND, 'gradlew.bat')}"` : './gradlew',[...args, '--console=plain'], { cwd: AND, stdio: 'inherit', shell: win, env: { ...process.env, JAVA_HOME: java } });
if (r.status === 0 && args.includes('assembleDebug')) console.log('디버그 apk: android/app/build/outputs/apk/debug/app-debug.apk');
process.exit(r.status == null ? 1 : r.status);
