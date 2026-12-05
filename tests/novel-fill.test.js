// 2026-12-05 점검(워드: 쓰는 칸이 창을 채움): 소설 글 칸이 360px 고정이라 큰 창에서 아래가 텅 비어 보였다 → 창 높이를 따라 채움(작은 창은 360px 그대로).
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const css = (html.match(/\.nv-text\{[^}]*\}/) || [''])[0];
ok(/min-height:max\(360px,calc\(100vh - \d+px\)\)/.test(css), '소설 글 칸은 창 높이를 채움 (최소 360px)');
ok(/resize:vertical/.test(css), '손으로 늘리기는 그대로');
ok(/function novelGrow\(ta\) \{[^}]*: ''; \}/.test(html), '글이 창보다 짧으면 높이를 비워 창 채움을 따름 (px로 굳히지 않음)');
ok(/\.char\.board \.cf \.box-ta\{field-sizing:content/.test(html), '캐릭터 시트 글 칸은 쓴 만큼 늘어남 (외모가 세 줄 칸에 잘리지 않게)');
ok(/#prefs\{width:min\(760px,94vw\)/.test(html) && /\.pref-row>select,\.pref-row>button\{[^}]*width:220px/.test(html) && /#prefs-close\{[^}]*margin-left:auto/.test(html), '설정 창: 탭을 바꿔도 같은 크기, 오른쪽 칸 너비 같음, 닫기는 오른쪽 아래');
ok(/@media \(max-width:1000px\)\{table\{min-width:700px\}\}/.test(html), '태블릿 폭(820px): 콘티 표가 옆으로 잘리지 않음 (최소 너비 700px)');
