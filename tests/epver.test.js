// 이 화의 지난 글 탐색기 (2026-12-04 대표님 4번: "1화만 예전 글에서 찾아 바꿀 수 있어야 한다. 저장된 이전 글을 볼 수 있는 탐색기")
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome',
  beforeParse(w) { w.TextDecoder = TextDecoder; w.TextEncoder = TextEncoder; w.Element.prototype.scrollIntoView = () => { }; w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; }; },
});
const w = dom.window, run = s => w.eval(s), $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
const tick = (ms = 40) => new Promise(r => setTimeout(r, ms));
const NOVEL = t => `---\nformat: ndc\nversion: 0.4\ntitle: 거북이날다\nepisode: 1\n---\n\n<!-- 나도콘티 소설 -->\n\n${t}\n`;
process.on('unhandledRejection', e => { ok(false, '실행 오류 ' + e); process.exit(); });
(async () => {
  await tick(100);
  ok($('#m-file #b-epver')?.dataset.tip.startsWith('이 화의 지난 글 보기\n') && run(`I18N.en['ver.menu']`) && $('#b-epver').disabled, '파일 메뉴 [이 화의 지난 글 보기] (말풍선·영어판), 화 파일을 열기 전에는 꺼짐');
  // 데스크톱판처럼: .nado-backup 목록·읽기
  run(`window.__backs = {
    '2026-12-02_1500_거북이날다_1화.ndc': ${JSON.stringify(NOVEL('하루는 골목을 달렸다.\n숨이 찼다.'))},
    '2026-12-03_2109_거북이날다_1화.ndc': ${JSON.stringify(NOVEL('세로로 아주 긴 칸. 위에서 내려다보는 부감.'))} };
    window.nadoDesktop = { backups: async (root, f) => Object.keys(__backs).filter(n => n.endsWith('_' + f)).map(n => ({ name: n, time: n.startsWith('2026-12-02') ? Date.UTC(2026, 11, 2, 6) : Date.UTC(2026, 11, 3, 12), note: '' })),
      readBackup: async (root, n) => ({ data: __backs[n] }) };
    dir = { _root: 'r1', name: '거북이날다 (소설)' }; fileName = '거북이날다_1화.ndc'; setting.medium = 'novel';
    doc = parseNdc(${JSON.stringify(NOVEL('세로로 아주 긴 칸. 위에서 내려다보는 부감.'))}); render();
    window.__saved = 0; save = async () => { __saved++; dirty = false; };`);
  ok(!$('#b-epver').disabled, '화 파일을 열면 켜짐');
  const vers = await run('epVersions()');
  ok(vers.length === 2 && vers[0].at > vers[1].at && vers.every(v => v.src === 'local'), '이 컴퓨터 백업에서 이 화 파일의 지난 글만, 새것부터');
  $('#b-epver').click(); await tick(80);
  ok($('#ver-dlg').open && $('#ver-h').textContent.includes('1화') && $$('#ver-list button').length === 2 && $$('#ver-list button').every(b => b.dataset.tip.includes('\n')), '지난 글 창: 왼쪽 목록 (말풍선)');
  ok($('#ver-text').textContent.startsWith('세로로') && !$('#ver-text').textContent.includes('format:'), '맨 위(가장 최근)를 고르면 오른쪽에 그때의 글 (머리말 없이)');
  $$('#ver-list button')[1].click(); await tick();
  ok($('#ver-text').textContent === '하루는 골목을 달렸다.\n숨이 찼다.' && !$('#ver-restore').disabled && $$('#ver-list button')[1].classList.contains('on'), '예전 글을 고르면 그 글이 보이고 [이 글로 되돌리기] 켜짐');
  run(`ask = async () => true;`);
  $('#ver-restore').click(); await tick(80);
  ok(!$('#ver-dlg').open && run('novelBody()') === '하루는 골목을 달렸다.\n숨이 찼다.' && run('__saved') === 1 && run('fileName') === '거북이날다_1화.ndc', '되돌리면 이 화만 그 글로 바꾸고 저장 (같은 파일, 지금 글은 저장 때 백업)');
  // 클라우드 지난 판도 (동기화한 작품)
  run(`nado.token = 'x'; localStorage.setItem('nadoboard-cloud', JSON.stringify({ works: { [folderKey()]: 'w1' } }));
    NadoCloud.createClient = () => ({ history: async () => ({ items: [{ rev: 5, at: Date.UTC(2026, 11, 4, 1), device: '태블릿', changed: ['거북이날다_1화.ndc'] }, { rev: 4, at: Date.UTC(2026, 11, 1), device: 'PC', changed: ['작품설정.md'] }] }),
      revFiles: async (id, rev) => ({ rev, files: { '거북이날다_1화.ndc': { h: 'aa', n: 3 } } }), file: async () => new TextEncoder().encode(${JSON.stringify(NOVEL('클라우드에 있던 1화 글.'))}) });`);
  const v2 = await run('epVersions()');
  ok(v2[0].src === 'cloud' && v2[0].rev === 5 && v2.filter(v => v.src === 'cloud').length === 1, '클라우드 지난 판 가운데 이 화 파일이 바뀐 판만');
  ok((await run('epVersions().then(v => v[0].read())')).includes('클라우드에 있던 1화 글.'), '클라우드 지난 판의 이 화 글 받기');
  process.exit();
})();
