// 2026-12-05 대표님: "나도보드 모든 부위에 드롭다운 되게 해줘. 선택된 화 또는 씬 컷으로 들어가게"
// 놓는 자리마다 들어가는 곳 · 놓기 전 테두리와 "여기에 놓으면: …" · 있으면 묻기 · 종류가 안 맞으면 가운데 창
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 60) => new Promise(r => setTimeout(r, ms));
(async () => {
  const w = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) {
    x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); };
    x.URL.createObjectURL = () => 'blob:x';
    const rd = (b, how) => new Promise(r => { const fr = new x.FileReader(); fr.onload = () => r(fr.result); fr[how](b); });
    if (!x.Blob.prototype.text) x.Blob.prototype.text = function () { return rd(this, 'readAsText'); };
  } }).window;
  const run = s => w.eval(s), $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
  await wait(400);
  const errs = []; w.addEventListener('error', e => errs.push(e.message));
  const F = (name, data, type) => new w.File([data], name, { type });
  const ev = (type, target, files) => { const e = new w.Event(type, { bubbles: true, cancelable: true }); Object.defineProperty(e, 'dataTransfer', { value: { files, items: files.map(() => ({ kind: 'file' })), types: ['Files'], dropEffect: '' } }); target.dispatchEvent(e); return e; };
  const drop = async (target, files, ms = 80) => { ev('dragover', target, files); const e = ev('drop', target, files); await wait(ms); return e; };
  const gif = () => F('anim.gif', 'GIF89a', 'image/gif'), mp4 = () => F('promo.mp4', 'mp4', 'video/mp4');
  run('shrink = async b => b; 1'); // jsdom 은 그림을 읽지 못해 줄이기에서 멈춤
  w.__autoAsk = true;
  run(`dirty = false; quickStart('webtoon'); showTab('conti'); doc.scenes = [newScene('방'), newScene('거리')]; doc.scenes[0].cuts.push(newCut()); doc.scenes[0].cuts[0].scene = '첫 컷'; doc.scenes[0].cuts[1].scene = '둘째 컷'; render(); 1`);
  await wait(40);
  // 놓기 전: 테두리와 안내
  const row = () => $('#rows tr[data-cut="0,1"]');
  ev('dragover', row().querySelector('td.dialogue textarea'), [gif()]);
  ok(row().classList.contains('drop-here') && /여기에 놓으면: 1화 · 씬 1 · 컷 #1-2의 그림/.test($('#drop-tip')?.textContent || ''), '놓기 전: 컷 줄에 테두리 + "여기에 놓으면: 1화 · 씬 1 · 컷 #1-2의 그림" (' + ($('#drop-tip')?.textContent) + ')');
  ev('dragover', row().querySelector('td.scene textarea'), [gif()]);
  ok(/장면\(콘티\) 그림/.test($('#drop-tip').textContent), '장면 칸 위: 콘티 그림이라고 안내');
  ev('dragleave', w.document.body, []); ev('dragend', w.document.body, []);
  ok(!$('#drop-tip') && !$('.drop-here'), '끌기를 멈추면 안내와 테두리가 사라짐');
  // 컷 줄: 빈 컷 → 그림·영상이 그 컷의 결과로
  await drop(row().querySelector('td.intent textarea'), [gif(), mp4()]);
  ok(run('doc.scenes[0].cuts[1].results.length') === 2 && run('isVideo(doc.scenes[0].cuts[1].results[1].img)') && run('selCut.join()') === '0,1', '컷 줄에 놓기: 움짤·영상이 그 컷 그림·영상으로 (그 컷이 골라짐)');
  ok(/넣었어요 → 1화 · 씬 1 · 컷 #1-2의 그림: 파일 2개/.test($('#toast').textContent), '알림: ' + $('#toast').textContent);
  // 이미 그림이 있으면 묻기 → [이걸로 바꾸기]
  w.__autoAsk = undefined;
  drop(row().querySelector('th'), [F('new.png', 'png', 'image/png')], 10); await wait(80);
  const acts = $$('#prob-acts button');
  ok($('#prob-dlg').open && /이미 그림이 있어요/.test($('#prob-h').textContent) && acts.map(b => b.textContent).join('|') === '이걸로 바꾸기|뒤에 더하기' && acts.every(b => b.dataset.tip), '그림이 있으면 [이걸로 바꾸기]/[뒤에 더하기]/[취소] (말풍선)');
  acts[0].click(); await wait(80);
  ok(run('doc.scenes[0].cuts[1].results.length') === 3 && run('isChosen(doc.scenes[0].cuts[1].results[2])') && run('cutPic(doc.scenes[0].cuts[1]) === doc.scenes[0].cuts[1].results[2].img'), '[이걸로 바꾸기]: 새 그림이 채택, 지난 그림은 지우지 않음');
  w.__autoAsk = true;
  // 장면 칸 = 콘티 그림, 레퍼런스 칸 = 레퍼런스
  await drop(row().querySelector('td.scene'), [F('sk.png', 'png', 'image/png')]);
  ok(!!run('doc.scenes[0].cuts[1].sketch'), '장면 칸에 놓기: 콘티(장면) 그림');
  await drop(row().querySelector('td.refs'), [F('r.png', 'png', 'image/png')]);
  ok(run('doc.scenes[0].cuts[1].refs.length') === 1, '레퍼런스 칸에 놓기: 레퍼런스');
  await drop(row().querySelector('td.scene'), [mp4()]);
  ok($('#prob-dlg').open && /장면\(콘티\) 칸에는 그림만/.test($('#prob-why').textContent), '장면 칸에 영상: 가운데 창으로 이유'); $('#prob-close').click();
  await drop(row().querySelector('td.intent'), [F('a.txt', '글', 'text/plain')]);
  ok($('#prob-dlg').open && /컷에는 그림·움짤·영상만/.test($('#prob-why').textContent), '컷에 글 파일: 가운데 창으로 이유'); $('#prob-close').click();
  await drop(row(), [F('x.pdf', '%PDF', 'application/pdf')]);
  ok($('#prob-dlg').open && /x\.pdf/.test($('#prob-why').textContent), '모르는 파일: 가운데 창'); $('#prob-close').click();
  // 씬 머리: 빈 컷만 있던 씬이면 그 자리에, 파일마다 새 컷
  await drop($$('#rows tr.scene-row')[1], [F('1.png', 'a', 'image/png'), F('2.png', 'b', 'image/png'), mp4()]);
  ok(run('doc.scenes[1].cuts.length') === 3 && run('doc.scenes[1].cuts.every(c => c.results.length === 1)'), '씬 머리에 놓기: 파일 3개 → 그 씬의 새 컷 3개 (빈 컷 자리에)');
  // 목차 나무의 씬
  await drop($('#rail-list .tr-scene[data-scene="0"]'), [gif()]);
  ok(run('doc.scenes[0].cuts.length') === 3 && run('doc.scenes[0].cuts[2].results.length') === 1, '목차의 씬에 놓기: 그 씬 끝에 새 컷');
  // 목차 나무의 컷
  await drop($('#rail-list .tr-cut[data-cut="0,0"]'), [gif()]);
  ok(run('doc.scenes[0].cuts[0].results.length') === 1, '목차의 컷에 놓기: 그 컷 그림');
  // 목차의 지금 화: 글은 새 씬의 컷들(문단마다), 그림은 새 컷
  await drop($('#rail-list .tr-ep.cur'), [F('콘티.md', '비 오는 거리.\n\n민수가 우산을 편다.\n\n하늘을 본다.', 'text/markdown')]);
  ok(run('doc.scenes.length') === 3 && run('doc.scenes[2].cuts.map(c => c.scene).join("|")') === '비 오는 거리.|민수가 우산을 편다.|하늘을 본다.', '목차의 화에 글: 새 씬, 문단마다 컷의 장면 칸');
  // 그 밖의 빈 곳: 지금 고른 컷
  run('selectCut(1, 2); 1');
  ev('dragover', $('#rail'), [gif()]);
  ok(/지금 고른 곳: 1화 · 씬 2 · 컷 #2-3의 그림/.test($('#drop-tip').textContent), '빈 곳: "지금 고른 곳: …" 안내 (' + $('#drop-tip').textContent + ')');
  await drop($('#rail'), [gif()]);
  ok(run('doc.scenes[1].cuts[2].results.length') === 2, '빈 곳에 놓기: 지금 고른 컷으로');
  // 캐릭터 카드
  run(`setting.characters = [newChar('민수'), newChar('서진')]; showTab('chars'); renderSetting(); 1`); await wait(40);
  const card = () => $$('#s-chars > .char')[1];
  await drop(card().querySelector('input'), [F('face.png', 'p', 'image/png'), F('memo.txt', '왼손잡이', 'text/plain')]);
  ok(run('setting.characters[1].sheets.length') === 1 && run('setting.characters[0].sheets.length') === 0 && /왼손잡이/.test(run('setting.characters[1].memo')), '캐릭터 카드에 놓기: 그 캐릭터 시트 그림 (글은 메모)');
  w.__autoAsk = 'replace';
  await drop(card(), [F('face2.png', 'qq', 'image/png')]);
  ok(run('setting.characters[1].sheets.length') === 2 && run('setting.characters[1].sheets[0].img.blob.size') === 2, '이미 시트가 있으면 [맨 앞에 두기]로 대표 그림');
  await drop(card(), [mp4()]);
  ok($('#prob-dlg').open && /캐릭터 시트에는 그림만/.test($('#prob-why').textContent), '캐릭터에 영상: 가운데 창'); $('#prob-close').click();
  w.__autoAsk = true;
  // 그림 목록(작품 설정의 그림체 레퍼런스)
  run(`showTab('conti'); setPrevTab('set'); renderSetting(); 1`); await wait(40);
  const il = $('#s-style-refs .imglist');
  ev('dragover', il, [gif()]);
  ok(/그림 목록/.test($('#drop-tip')?.textContent || ''), '그림 목록 위: 그 목록이라고 안내 (' + $('#drop-tip')?.textContent + ')');
  await drop(il, [F('style.png', 's', 'image/png')]);
  ok(run('setting.styleRefs.length') === 1, '그림체 레퍼런스 목록에 놓기: 그 목록으로');
  // 소설 본문: 커서 자리에 글
  run(`quickStart('novel'); showTab('conti'); medView = 'novel'; doc.scenes = parseNovelBody('첫 문단.\\n끝 문단.'); render(); 1`); await wait(40);
  const ta = $('#nv-text');
  ok(!!ta, '소설 본문 칸');
  if (ta) {
    ta.focus(); ta.selectionStart = ta.selectionEnd = ta.value.indexOf('끝');
    ev('dragover', ta, [F('a.txt', '', 'text/plain')]);
    ok(/소설 본문의 커서 자리/.test($('#drop-tip').textContent), '소설 본문 위: 커서 자리 안내');
    await drop(ta, [F('중간.txt', '가운데 문단.', 'text/plain'), gif()]);
    ok(/첫 문단\.\n가운데 문단\.\n끝 문단\./.test(run('novelBody()')) && run('setting.refs.length') === 1, '소설 본문에 놓기: 커서 자리에 글, 움짤은 참고 자료 (' + JSON.stringify(run('novelBody()')) + ')');
  }
  // 시놉시스는 앞의 시놉시스 놓기 그대로
  run(`openSyn(false); 1`); await wait(30);
  ev('dragover', $('#syn-dlg'), [gif()]);
  ok($('#pane-syn').classList.contains('drop-here') && /시놉시스 · 참고 자료/.test($('#drop-tip')?.textContent), '시놉시스 탭 위: 시놉시스 · 참고 자료 (' + $('#drop-tip')?.textContent + ' ' + $('#pane-syn').className + ' ' + $$('dialog[open]').map(d => d.id) + ')');
  ev('dragend', w.document.body, []);
  // .ndc 만 놓으면 예전처럼 작품 열기 (우리가 막지 않음)
  const nd = ev('drop', $('#rail'), [F('작품_1화.ndc', '---', '')]);
  ok(/\.ndc/.test($('#toast').textContent) || nd.defaultPrevented, '.ndc 만 놓으면 문서의 열기 처리로');
  const keys = Object.keys(run('I18N.ko')).filter(k => /^(drop\.|btn\.drop|tip\.drop)/.test(k));
  ok(keys.length > 30 && keys.every(k => run(`!!I18N.en['${k}']`)), '새 문구 한국어·영어 짝 (' + keys.length + ')');
  ok(!errs.length, '스크립트 오류 없음 ' + errs.join(' | '));
  process.exit();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exit(1); });
