// 가운데 [그림판] (2026-12-03 대표님): 펜(.ndx)을 가운데 창에, 목차에서 고른 씬·컷이 제목, [장면 그림으로 넣기]·[레퍼런스로 넣기]
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
const w = dom.window, errors = [];
w.Element.prototype.scrollIntoView = () => {};
w.URL.createObjectURL = () => 'blob:x';
w.__autoAsk = true;
w.addEventListener('error', e => errors.push(e.message));
const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
setTimeout(async () => {
  const run = s => w.eval(s);
  run(`doc = newDoc(); doc.scenes[0].cuts[0].scene = '골목'; addCut(); doc.scenes[0].cuts[1].scene = '하루'; addScene(); doc.scenes[1].cuts[0].scene = '방'; render(); closeHome();`);
  ok($('#tab-board') && $('#tab-board').textContent === '그림판' && $('#tab-board').dataset.tip.startsWith('그림판\n'), '가운데 탭 [그림판] (말풍선)');
  run(`showTab('board')`); await wait();
  ok(!$('#pane-board').hidden && $('#pane-conti').hidden && $('#board-box iframe')?.getAttribute('src').startsWith('pen.html'), '[그림판] → 가운데 창에 펜(나도그림 .ndx)');
  ok($('#home-board') && $('#home-board').dataset.tip.startsWith('그림판 바로 열기'), '홈 화면에 [그림판] 바로 열기');
  ok(['#board-sketch', '#board-ref', '#board-new', '#board-load', '#board-size'].every(s => $(s)?.dataset.tip) && $('#board-sketch').textContent === '장면 그림으로 넣기' && $('#board-ref').textContent === '레퍼런스로 넣기', '[장면 그림으로 넣기]·[레퍼런스로 넣기]·[새 그림]·크기 (말풍선)');
  run(`goCut(0, 1)`);
  ok($('#board-title').textContent === '#1-2' && run('curTab') === 'board', '목차에서 컷을 고르면 제목이 그 번호 (그림판 그대로)');
  const sc = $$('#rail-list .tr-scene')[1]; sc.click(); await wait();
  ok($('#board-title').textContent === '씬 2' && run('curTab') === 'board', '목차에서 씬을 고르면 제목이 "씬 2"');
  // 장면 그림으로 넣기 (씬이면 그 씬 첫 컷)
  run(`boardMode = 'sketch'`); await run(`boardDone({ ndx: new Blob(['n'], { type: 'application/x-ndx' }), png: new Blob(['p'], { type: 'image/png' }) })`);
  ok(run('isNdx(doc.scenes[1].cuts[0].sketch)') && $('#toast').textContent === '#2-1의 장면 그림으로 넣었어요' && run('dirty'), '[장면 그림으로 넣기] → 그 씬 첫 컷의 장면 그림(.ndx)');
  run(`goCut(0, 0); boardMode = 'ref'`); await run(`boardDone({ ndx: new Blob(['n'], { type: 'application/x-ndx' }), png: new Blob(['p'], { type: 'image/png' }) })`);
  ok(run('doc.scenes[0].cuts[0].refs.length') === 1 && run('doc.scenes[0].cuts[0].refs[0].role') === '그림판' && !run('doc.scenes[0].cuts[0].sketch'), '[레퍼런스로 넣기] → 그 컷 레퍼런스 (장면 그림은 그대로)');
  ok($('#board-size').options.length === 8 && $('#board-size').value === 'p1' && $('#board-size').options[7].textContent.includes('세로 최대 8000') && $('#board-size').options[3].textContent.includes('800×4266'), '컷 그림 크기 고르기 (폭 800 기준, 긴 그림 3·4·5배, 직접은 세로 최대 8000)');
  // 작품설정 '- 컷 그림 크기: 800x2844' (총괄3 확정)
  await run(`setCutSize('p2')`);
  ok(run('setting.cutSize') === '800x2844' && run('serializeSetting()').includes('- 컷 그림 크기: 800x2844') && run(`parseSetting(serializeSetting()).setting.cutSize`) === '800x2844' && run(`parseSetting('## Style\\n- Cut image size: 800x1422\\n').setting.cutSize`) === '800x1422', '작품설정에 "- 컷 그림 크기: 800x2844" (영어 Cut image size 도 읽음)');
  run(`ask = async () => '9000'`); await run(`setCutSize('custom')`);
  ok(run('setting.cutSize') === '800x2844' && $('#prob-dlg').open, '직접: 세로 8000 넘으면 안 됨 (가운데 창으로 안내)');
  run(`$('#prob-dlg').open = false; ask = async () => '3200'`); await run(`setCutSize('custom')`);
  ok(run('setting.cutSize') === '800x3200' && run('cutSize().h') === 3200 && $('#m-cutsize').value === 'custom', '직접: 800×3200 (1:4 정도까지)');
  // 데스크톱판에도 그림 도구가 들어감
  const prep = fs.readFileSync(path.join(ROOT, 'desktop', 'tools', 'prepare.js'), 'utf8'), main = fs.readFileSync(path.join(ROOT, 'desktop', 'main.js'), 'utf8'), pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop', 'package.json'), 'utf8'));
  ok(prep.includes("'pen.html', 'draw.html', 'balloon.html', 'ndx-core.js'") && main.includes('(pen\\.html|draw\\.html') && pkg.build.files.includes('editor/vendor/**'), '데스크톱판: 그림 도구 파일을 복사·내보냄');
  const pen = fs.readFileSync(path.join(ROOT, 'pen.html'), 'utf8');
  ok(pen.includes("'nado-draw-submit'") && pen.includes('e.data.board') && !/\p{Extended_Pictographic}/u.test(pen), '펜: 그림판의 넣기 버튼으로 저장, 이모지 없음');
  // 그림 AI 에 컷 그림 크기 (서버 size)
  run(`window.__body = []; nadoFetch = async (u, o) => { window.__body.push(o.body); return { assetId: 'a1', credits: 9 }; }; nadoBlob = async () => new Blob(['i'], { type: 'image/png' });`);
  await run(`nadoImage('p', [], { size: cutImageSize() })`);
  run(`setting.cutSize = ''`); await run(`nadoImage('p', [], { size: cutImageSize() })`);
  ok(w.__body[0].size === '800x3200' && !('size' in w.__body[1]), '그림 AI 요청에 size: 작품설정 컷 그림 크기 (없으면 보내지 않음)');
  // 가운데 [영상 편집] (새 지시 5)
  ok($('#tab-veditor')?.textContent === '영상 편집' && $('#tab-veditor').dataset.tip.startsWith('영상 편집\n') && $('#home-ved')?.dataset.tip, '가운데 탭 [영상 편집]·홈 바로 열기 (말풍선)');
  run(`showTab('veditor')`); await wait();
  ok(!$('#pane-veditor').hidden && $('#ved-box iframe')?.getAttribute('src').startsWith('video/editor.html') && $('#ved-hint').textContent.length > 0, '[영상 편집] → 가운데 창에 나도 영상편집기');
  ok(prep.includes("'editor.html', 'editor-core.js', 'animatic-core.js'") && main.includes('video\\/(?:editor\\.html') && pkg.build.files.includes('editor/video/**'), '데스크톱판: 영상편집기 파일도 설치판에');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join(' | '));
  await wait(60); w.close();
}, 400);
