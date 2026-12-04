// 2026-12-04 대표님: 씬마다 그림 크기·특별히 긴 그림, 작품 설정 기본에서 고르기, 결과 그림 ⓧ 지우기(폴더에서도, 다음부터 묻지 않기), 탭 줄
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', virtualConsole: new VirtualConsole(),
  beforeParse(w) { w.TextDecoder = TextDecoder; w.TextEncoder = TextEncoder; w.Element.prototype.scrollIntoView = () => { }; w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; }; },
});
const w = dom.window, run = s => w.eval(s), $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
const tick = (ms = 40) => new Promise(r => setTimeout(r, ms));
process.on('unhandledRejection', e => { ok(false, '실행 오류 ' + e); process.exit(); });
(async () => {
  await tick(100);
  // 1) 긴 그림 크기
  ok(run(`CUT_SIZES.filter(x => x.h > CUT_MAX_H).map(x => x.h).join()`) === '4266,5688,7110' && run(`I18N.en['cut.size.l3']`) && run(`t('cut.size.l5')`).includes('5배'), '특별히 긴 그림: 휴대폰 3·4·5배 (영어판 짝)');
  ok([...$('#m-cutsize').options].some(o => o.value === 'l4') && [...$('#s-cutsize').options].some(o => o.value === 'l4'), '콘티 표 위·작품 설정 기본 모두에서 긴 그림을 고를 수 있음');
  ok($('#setting [data-sec="info"] #s-cutsize')?.dataset.tip.startsWith('컷 그림 크기 (작품 기본)\n'), '작품 설정 기본 묶음에 컷 그림 크기 (말풍선)');
  $('#s-cutsize').value = 'l3'; $('#s-cutsize').dispatchEvent(new w.Event('change')); await tick();
  ok(run('setting.cutSize') === '800x4266' && $('#m-cutsize').value === 'l3', '작품 설정 기본에서 고르면 작품 컷 그림 크기가 바뀜 (콘티 표 위도 같이)');
  ok(run(`cutImageSize(doc.scenes[0].cuts[0])`) === '800x3400', 'AI 그림 요청은 한 장 한계(세로 3400)로 줄임');
  run(`ask = async () => '6400'`); await run(`setCutSize('custom')`);
  ok(run('setting.cutSize') === '800x6400', '직접: 긴 그림 세로 6400도 됨 (그리기용, 8000까지)');
  await run(`setCutSize('p1')`);
  // 2) 씬마다 그림 크기
  run(`doc.scenes = [newScene('옥상'), newScene('추락')]; render();`);
  const sels = $$('#rows tr.scene-row select.scene-size');
  ok(sels.length === 2 && sels[0].value === '' && sels[0].options[0].textContent.startsWith('작품 기본 (휴대폰 1화면') && sels[0].dataset.tip.startsWith('이 씬의 그림 크기\n'), '씬 줄마다 그림 크기 고르기 (기본은 작품 기본, 말풍선)');
  sels[1].value = 'l5'; sels[1].dispatchEvent(new w.Event('change')); await tick();
  ok(run('doc.scenes[1].size') === '800x7110' && run('doc.scenes[0].size || ""') === '', '2번 씬만 긴 그림(5배)');
  ok(run('cutSizeFor(doc.scenes[1].cuts[0]).h') === 7110 && run('cutSizeFor(doc.scenes[0].cuts[0]).h') === 1422 && run(`cutImageSize(doc.scenes[1].cuts[0])`) === '800x3400' && run(`cutImageSize(doc.scenes[0].cuts[0])`) === '800x1422', '그리기는 씬 크기, AI 그림은 씬 크기(한계까지)');
  const txt = run('serialize()');
  ok(/## 씬 2 · 추락\n<!-- 그림 크기: 800x7110 -->\n/.test(txt) && !/## 씬 1 · 옥상\n<!--/.test(txt), '저장: 다른 씬만 씬 제목 바로 아래 주석 한 줄 (토큰 최소, 예전 편집기는 무시)');
  run(`doc.scenes[0].size = '800x4266'`);
  ok(run('looksNovel(frontMatter(serialize()).body)') === false && run('parseNdc(serialize()).scenes[0].size') === '800x4266', '첫 씬에 크기가 있어도 소설로 잘못 읽지 않음');
  run(`doc.scenes[0].size = ''`);
  const back = run(`parseNdc(serialize())`);
  ok(back.scenes[1].size === '800x7110' && !back.scenes[0].size && back.scenes[1].cuts.length === 1, '다시 읽어도 씬 크기 그대로');
  w.__en = '---\nformat: ndc\n---\n\n## Scene 1 · Fall\n<!-- Image size: 800x5688 -->\n\n### #1-1\n#### Dialogue\nMina: hi\n';
  ok(run(`parseNdc(__en).scenes[0].size`) === '800x5688', '영어판 "Image size"도 읽음');
  // 3) 결과 그림 ⓧ 지우기 (폴더에서도)
  run(`window.__rm = []; dir = { name: 'w', removeEntry: async n => __rm.push(n), getDirectoryHandle: async n => ({ name: n, removeEntry: async x => __rm.push(n + '/' + x) }) };
    const c = doc.scenes[0].cuts[0]; c.results = [{ img: { src: 'data:image/png;base64,iVBORw0KGgo=', path: 'assets/1화_1-1_결과.webp' }, role: '채택', note: '' }]; render();`);
  const x = $('#rows .res-wrap .res-del');
  ok(!!x && x.dataset.tip.startsWith('이 그림 지우기\n') && run(`I18N.en['tip.res.del']`), '장면 칸의 작은 그림에 ⓧ 지우기 버튼 (말풍선, 영어판)');
  run(`window.__msg = ''; ask = async (m, o) => { __msg = m; window.__q = o && o.quiet; return true; }`);
  x.click(); await tick(80);
  ok(w.__msg.includes('작품 폴더에서도') && w.__q === 'del', '지우기 전에 폴더에서도 지워진다고 안내 (다음부터 묻지 않기 칸)');
  ok(run('doc.scenes[0].cuts[0].results.length') === 0 && w.__rm.join() === 'assets/1화_1-1_결과.webp', '컷에서 빼고 폴더의 그림 파일도 지움');
  // 다음부터 묻지 않기
  ok($('#ask-quiet') && html.includes("if (quiet === 'del' && $('#ask-quiet-cb').checked) { prefs.delAsk = false;"), '확인 창의 [다음부터 묻지 않기]가 그림 지우기에도');
  run(`prefs.delAsk = false; window.__asked = 0; ask = async () => { __asked++; return true; }; doc.scenes[0].cuts[0].results = [{ img: { src: 'data:image/png;base64,iVBORw0KGgo=' }, role: '', note: '' }]; render();`);
  $('#rows .res-del').click(); await tick(60);
  ok(w.__asked === 0 && run('doc.scenes[0].cuts[0].results.length') === 0, '묻지 않기로 했으면 바로 지움');
  ok($('#p-delask') && run(`I18N.en['prefs.delAsk']`), '설정에 "그림 지울 때 묻기" (다시 켤 수 있음)');
  // 5) [AI 그림]을 한 번 더 누르면 멈춤, 일시정지 표시
  run(`nado.token = 't'; creditAsk = async () => true; freshCutPrompt = async () => 'p'; window.__sent = 0;
    drawCut = (p, c, sig) => { __sent++; return new Promise((res, rej) => sig.addEventListener('abort', () => rej({ code: 'cancelled' }))); };
    doc.scenes[0].cuts[0].results = []; render();`);
  const g = () => $('#rows tr[data-cut="0,0"] .cut-gen');
  g().click(); await tick(60);
  ok(w.__sent === 1 && g().classList.contains('img-run') && g().dataset.tip.startsWith('AI 그림 멈추기\n'),'만드는 동안 [AI 그림]에 멈춤 표시 (한 번 더 누르면 멈춘다는 말풍선)');
  g().click(); await tick(60);
  ok(g().classList.contains('img-paused') && !g().classList.contains('img-run') && g().dataset.tip.startsWith('AI 그림 (멈춤)\n') &&run('doc.scenes[0].cuts[0].results.length') === 0 && !$('#prob-dlg').open, '한 번 더 누르면 멈추고 일시정지 표시 (그림 안 넣음, 오류 창 없음)');
  ok(/button\.img-run::before,button\.img-paused::before\{content:'';[^}]*border-left:3px solid currentColor;border-right:3px solid currentColor/.test(html) && run(`I18N.en['tip.cutImg.paused'] && I18N.en['ai.img.pausedLate']`), '일시정지 그림은 선 두 개(이모지 아님), 영어판 짝');
  run(`render()`); await tick();
  ok(g().classList.contains('img-paused'), '표를 다시 그려도 멈춤 표시 유지');
  // 4) 탭 줄: 스크롤바 없음, 연 탭이 페이지와 붙음
  ok(/\.doc-tabs\{[^}]*overflow-y:hidden;scrollbar-width:none;box-shadow:inset 0 -1px var\(--soft\)\}/.test(html) && /\.doc-tab\.on\{[^}]*\}/.test(html) && !/\.doc-tabs\{[^}]*margin:-20px 0 14px/.test(html), '탭 줄: 스크롤바 없음, 아래 띄우지 않음, 연 탭이 줄을 덮어 페이지와 붙음');
  process.exit();
})();
