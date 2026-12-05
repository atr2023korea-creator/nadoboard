// 시험판 설치 파일 만들기: npm run dist:test → dist-test/NadoBoard-Test-Setup.exe
// 정식판과 따로 깔린다(앱 ID·이름·설치 폴더·바로 가기·사용자 데이터 다름, 자동 업데이트 없음). 설정은 lib/channel.js.
'use strict';
const path = require('path');
const { execFileSync } = require('child_process');
const { testBuildConfig } = require('../lib/channel');
const DESK = path.join(__dirname, '..');
execFileSync(process.execPath, [path.join(__dirname, 'prepare.js')], { stdio: 'inherit', cwd: DESK });
const pkg = require(path.join(DESK, 'package.json'));
const builder = require('electron-builder');
builder.build({ projectDir: DESK, targets: builder.Platform.WINDOWS.createTarget('nsis', builder.Arch.x64), publish: 'never', config: testBuildConfig(pkg.build) })
  .then(files => console.log('시험판 설치 파일:\n' + files.map(f => '  ' + path.relative(DESK, f)).join('\n')))
  .catch(e => { console.error(e); process.exit(1); });
