// 연결된 안드로이드 기기(USB 디버깅)에 디버그 apk를 깔고 켠다. 예) node tools/install.js
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const win = process.platform === 'win32';
const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, win && process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'), !win && path.join(process.env.HOME || '', 'Library/Android/sdk')].filter(Boolean).find(p => fs.existsSync(p));
const adb = sdk ? path.join(sdk, 'platform-tools', win ? 'adb.exe' : 'adb') : 'adb';
const apk = path.join(__dirname, '..', 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
if (!fs.existsSync(apk)) { console.error('apk가 없어요. 먼저 npm run apk 를 돌려 주세요.'); process.exit(1); }
const devices = execFileSync(adb, ['devices'], { encoding: 'utf8' }).split('\n').slice(1).filter(l => /\sdevice\s*$/.test(l)).map(l => l.split('\t')[0]);
if (!devices.length) { console.error('연결된 기기가 없어요. USB 디버깅을 켜고 연결해 주세요.'); process.exit(1); }
const serial = process.env.ANDROID_SERIAL || devices[0];
console.log(`기기 ${serial}에 설치…`);
execFileSync(adb, ['-s', serial, 'install', '-r', apk], { stdio: 'inherit' });
execFileSync(adb, ['-s', serial, 'shell', 'monkey', '-p', 'com.atrnova.nadoboard', '-c', 'android.intent.category.LAUNCHER', '1'], { stdio: 'ignore' });
console.log('설치하고 켰어요.');
