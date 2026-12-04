// 설치판 실제 시험(2026-12-04)에서 찾은 확인 창·클라우드 창 버그가 다시 생기지 않게
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

// 1) '다음부터 묻지 않기'는 크레딧 확인 창에만 (CSS display:flex 가 hidden 을 이기지 않게)
const dom = new JSDOM(html.replace(/<script[\s\S]*?<\/script>/g, ''), { pretendToBeVisual: true });
const q = dom.window.document.querySelector('#ask-quiet');
ok(q && q.hidden && dom.window.getComputedStyle(q).display === 'none', 'hidden 인 묻지 않기 칸은 보이지 않음');
q.hidden = false;
ok(dom.window.getComputedStyle(q).display === 'flex', 'credit 확인 창에서는 보임');

// 2) 확인 창 글이 오른쪽 위 × 와 겹치지 않게 오른쪽 여백
ok(/#ask-msg\{[^}]*padding-right:\s*3\dpx/.test(html), '#ask-msg 오른쪽 여백');

// 3) 목록을 못 받았을 때 "작품이 없어요" 대신 "못 불러왔어요" (ko·en 짝)
ok((html.match(/'cloudw\.loadFail':/g) || []).length === 2, 'cloudw.loadFail 한국어·영어 둘 다');
ok(/!cloud\.usage \? \[el\('p', \{ class: 'issue-note' \}, t\('cloudw\.loadFail'\)\)/.test(html), '목록 실패면 loadFail + 다시 하기');

// 4) 같은 이름 작품을 휴지통으로 옮길 때 확인 글에 (2) 번호
ok(/t\('cloudw\.delAsk', \{ name: label \}\)/.test(html) && /label = nth > 1 \? `\$\{w\.name\} \(\$\{nth\}\)`/.test(html), '휴지통 확인 글에 같은 이름 번호');
