// 앱 아이콘: 원본은 design/app-icon/icon-shapes.js 하나. 설치형 웹앱(web/icons)과 안드로이드 mipmap은
// 저장소 맨 위의 tools/build-icons.js 가 PC판 아이콘과 함께 만든다 (2026-12-04 임시 아이콘을 바꿈).
'use strict';
require('child_process').execFileSync(process.execPath, [require('path').join(__dirname, '../../tools/build-icons.js')], { stdio: 'inherit' });
