// 시험판(정식판 옆에 따로 까는 비교용 판): 앱 ID·이름·설치 폴더·바로 가기·기록 폴더가 정식판과 다르고, 자동 업데이트·.ndc 연결이 없다.
'use strict';
const fs = require('fs'), path = require('path');
const DESK = path.join(__dirname, '..', 'desktop');
const ch = require(path.join(DESK, 'lib', 'channel'));
const { setupUpdater } = require(path.join(DESK, 'lib', 'updater'));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

const pkg = JSON.parse(fs.readFileSync(path.join(DESK, 'package.json'), 'utf8'));
const before = JSON.stringify(pkg.build);
const c = ch.testBuildConfig(pkg.build);
ok(JSON.stringify(pkg.build) === before, '정식판 build 설정은 그대로 (복사본만 바꿈)');
ok(pkg.build.appId === ch.RELEASE_ID && pkg.productName === '나도보드' && !pkg.nadoChannel, '정식판 package.json 기본값은 정식판');
ok(c.appId === 'com.atrnova.nadoboard.test' && c.appId !== pkg.build.appId, '시험판 앱 ID가 다름');
ok(c.productName === '나도보드 시험판' && c.nsis.shortcutName === '나도보드 시험판', '시험판 이름·바탕 화면 바로 가기 이름');
ok(c.executableName !== pkg.build.executableName && c.artifactName !== pkg.build.artifactName, '실행 파일·설치 파일 이름이 다름');
ok(c.directories.output !== pkg.build.directories.output, '만든 파일 폴더가 다름 (정식판 dist/를 덮지 않음)');
ok(c.publish === null, '시험판은 업데이트 정보를 만들지 않음');
ok(!c.fileAssociations, '시험판은 .ndc 파일 연결을 가져가지 않음');
ok(c.extraMetadata.nadoChannel === 'test' && c.extraMetadata.productName === '나도보드 시험판', '시험판 표시는 만들 때만 넣음');
ok(c.nsis.include === pkg.build.nsis.include && c.nsis.oneClick === false, '나머지 설치 설정은 정식판과 같음');
ok(ch.channelOf(pkg) === 'release' && ch.channelOf({ ...pkg, ...c.extraMetadata }) === 'test', '판 구분');
ok(ch.appIdOf({ nadoChannel: 'test' }) === c.appId && ch.appIdOf(pkg) === pkg.build.appId, '창의 앱 ID = 설치기 앱 ID (정식판·시험판 각각)');

// 자동 업데이트: 시험판은 포장판이어도 확인하지 않는다
let asked = 0;
const fake = { on() { }, checkForUpdates() { asked++; return Promise.resolve(); } };
const u = setupUpdater({ app: { isPackaged: true, getVersion: () => '0.1.7' }, updater: fake, disabled: true });
ok(!u.enabled && u.state().state === 'test' && u.restart() === false, '시험판: 자동 업데이트 꺼짐');
u.check(true).then(() => ok(asked === 0, '시험판: 업데이트 확인을 부르지 않음'));

// main.js 이음새: 시험판은 기록 폴더를 나누고, 업데이트를 끄고, 창 제목에 [시험판]
const main = fs.readFileSync(path.join(DESK, 'main.js'), 'utf8');
ok(/TEST_BUILD\) app\.setPath\('userData'/.test(main), '시험판 기록 폴더 따로');
ok(/disabled: TEST_BUILD/.test(main), '시험판 업데이트 끔');
ok(/\[시험판\]/.test(main), '창 제목에 [시험판]');
ok(/appIdOf\(PKG\)/.test(main), '창 앱 ID를 판에 맞춤');
