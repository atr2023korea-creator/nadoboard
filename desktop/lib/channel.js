// 판 구분: 정식판(release) / 시험판(test).
// 시험판 = 대표님이 정식판 옆에 따로 깔아 새 고침을 비교해 보는 판 (2026-12-05). npm run dist:test 로 만든다(tools/dist-test.js).
// 시험판은 앱 ID·이름·설치 폴더·바탕 화면 바로 가기·사용자 데이터 폴더가 모두 정식판과 다르고, 자동 업데이트를 하지 않는다
// (정식판 새 버전으로 바뀌면 비교할 수 없으니까). .ndc 파일 연결도 하지 않는다(두 번 누르면 정식판이 연다).
// 정식판 package.json 의 기본값은 바꾸지 않는다: 시험판 표시는 만들 때 extraMetadata 로만 넣는다.
'use strict';
const RELEASE_ID = 'com.atrnova.nadoboard';
const TEST = { appId: 'com.atrnova.nadoboard.test', productName: '나도보드 시험판', executableName: 'NadoBoardTest', artifactName: 'NadoBoard-Test-Setup.${ext}', output: 'dist-test', suffix: '-test' };

function channelOf(pkg) { return pkg && pkg.nadoChannel === 'test' ? 'test' : 'release'; }
function appIdOf(pkg) { return channelOf(pkg) === 'test' ? TEST.appId : RELEASE_ID; }

// 정식판 build 설정(package.json build)에서 시험판 설정을 만든다. 원본은 고치지 않는다.
function testBuildConfig(build) {
  const c = JSON.parse(JSON.stringify(build || {}));
  c.appId = TEST.appId;
  c.productName = TEST.productName;
  c.executableName = TEST.executableName;
  c.artifactName = TEST.artifactName;
  c.directories = { ...(c.directories || {}), output: TEST.output };
  c.nsis = { ...(c.nsis || {}), shortcutName: TEST.productName };
  delete c.fileAssociations; // .ndc 두 번 누르기는 정식판 몫
  c.publish = null; // 업데이트 정보(app-update.yml·latest.yml)를 만들지 않는다
  c.extraMetadata = { ...(c.extraMetadata || {}), nadoChannel: 'test', productName: TEST.productName, name: 'nadoboard-desktop-test' };
  return c;
}
module.exports = { channelOf, appIdOf, testBuildConfig, TEST, RELEASE_ID };
