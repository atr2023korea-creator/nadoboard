// 2026-12-04 대표님: "나도보드 프로그램 앱아이콘 만들어야되" — 원본 하나(design/app-icon)에서 PC판·태블릿·편집기 아이콘
const fs = require('fs'), path = require('path');
const R = (...p) => path.join(__dirname, '..', ...p);
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const S = require('../design/app-icon/icon-shapes.js');
const { favicon } = require('../tools/build-icons.js');
const pngSize = f => { const b = fs.readFileSync(f); return b.slice(1, 4).toString() === 'PNG' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null; };

ok(fs.readFileSync(R('design/app-icon/nadoboard.svg'), 'utf8').trim() === S.svg(), '원본 SVG가 모양 파일과 같음 (node tools/build-icons.js로 다시 만듦)');
ok(!/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(S.svg()) && !/<text/.test(S.svg()), '이모지·글꼴 없이 직선 획만 (작은 크기에서도 같게)');
// PC판
const ico = fs.readFileSync(R('desktop/build/icon.ico'));
const n = ico.readUInt16LE(4), sizes = [...Array(n)].map((_, i) => ico[6 + 16 * i] || 256);
ok(ico.readUInt16LE(2) === 1 && sizes.join() === '16,24,32,48,64,128,256', 'PC판 ICO: 16~256 일곱 크기');
const pkg = JSON.parse(fs.readFileSync(R('desktop/package.json'), 'utf8'));
ok(pkg.build.win.icon === 'build/icon.ico' && pkg.build.nsis.installerIcon === 'build/icon.ico' && pkg.build.mac.icon === 'build/icon.png', 'PC판 설치 파일·실행 파일에 아이콘');
ok(/icon: path\.join\(__dirname, 'lib', 'app-icon\.png'\)/.test(fs.readFileSync(R('desktop/main.js'), 'utf8')) && pngSize(R('desktop/lib/app-icon.png'))?.[0] === 256 && pkg.build.files.includes('lib/**'), 'PC판 창 아이콘 (lib에 있어 설치판에도 들어감)');
// 태블릿
ok(pngSize(R('tablet/web/icons/icon-192.png'))?.[0] === 192 && pngSize(R('tablet/web/icons/icon-512.png'))?.[0] === 512 && pngSize(R('tablet/web/icons/icon-maskable.png'))?.[0] === 512, '설치형 웹앱 아이콘 192·512·maskable');
const res = R('tablet/android/app/src/main/res');
ok(['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'].every((d, i) => pngSize(path.join(res, `mipmap-${d}/ic_launcher.png`))?.[0] === [48, 72, 96, 144, 192][i] && fs.existsSync(path.join(res, `mipmap-${d}/ic_launcher_round.png`)) && pngSize(path.join(res, `mipmap-${d}/ic_launcher_foreground.png`))?.[0] === Math.round([48, 72, 96, 144, 192][i] * 108 / 48)), '안드로이드 mipmap 다섯 크기 (보통·원·적응형 앞면)');
ok(fs.readFileSync(path.join(res, 'values/ic_launcher_background.xml'), 'utf8').includes(S.DRAFTS[S.CHOSEN].bg.toUpperCase()), '안드로이드 적응형 아이콘 바탕색 = 아이콘 바탕색');
// 편집기
const html = fs.readFileSync(R('nadoboard.html'), 'utf8');
ok(html.includes(favicon()) && html.match(/<link rel="icon"/g).length === 1, '편집기 탭 아이콘(favicon)이 같은 그림 (파일 하나로 다님)');
ok(!fs.existsSync(R('site/favicon.svg')) || !fs.readFileSync(R('site/favicon.svg'), 'utf8').includes(S.svg()), '홈페이지·나도컷 아이콘은 건드리지 않음');
