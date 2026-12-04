// 2026-12-04 대표님: "시놉시스나 각종 프롬프트 따위의 글 쓰는 창에 다른 앱이나 창에서 복사한 글을 붙여넣기가 안돼. 무조건 잡아!!!"
// 원인 1: 브라우저가 실제로 넣을 때 클립보드를 다시 읽다 실패(카톡·워드 등) → 편집기가 이벤트로 받은 글을 직접 넣는다
// 원인 2: 글+그림이 함께 든 클립보드(워드·카톡)를 장면 칸이 그림으로 받음 → 글 칸이면 글 먼저
// 원인 3: PC판은 오른쪽 클릭 메뉴가 없었음, 편집 메뉴의 붙여넣기는 글 칸에서 커서가 빠진 뒤라 안 들어감
const { JSDOM, VirtualConsole } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', virtualConsole: new VirtualConsole(),
  beforeParse(w) { w.TextDecoder = TextDecoder; w.TextEncoder = TextEncoder; w.Element.prototype.scrollIntoView = () => { }; w.document.execCommand = () => false; },
});
const w = dom.window, run = s => w.eval(s), $ = s => w.document.querySelector(s);
const tick = (ms = 40) => new Promise(r => setTimeout(r, ms));
// 다른 앱에서 복사한 클립보드 흉내: 글, (워드·카톡처럼) 그림 파일
const paste = (x, text, withImage) => {
  const files = withImage ? [new w.File([new Uint8Array([137, 80, 78, 71])], 'image.png', { type: 'image/png' })] : [];
  const e = new w.Event('paste', { bubbles: true, cancelable: true });
  e.clipboardData = { files, types: [...(text ? ['text/plain'] : []), ...(files.length ? ['Files'] : [])], getData: k => (/text/.test(k) ? text : '') };
  x.dispatchEvent(e); return e;
};
setTimeout(async () => {
  run(`doc.scenes = [newScene('옥상')]; showTab('conti'); render();`);
  const sc = $('#rows tr[data-cut] td.scene textarea');
  sc.focus(); sc.value = '앞 '; sc.setSelectionRange(2, 2);
  let e = paste(sc, '워드에서 복사한 장면\r\n두 줄', true); await tick(80);
  ok(e.defaultPrevented && sc.value === '앞 워드에서 복사한 장면\n두 줄' && !run('doc.scenes[0].cuts[0].sketch'), '장면 칸: 글+그림 클립보드(워드·카톡)는 글로 들어감 (그림 스케치로 바꾸지 않음)');
  ok(run('doc.scenes[0].cuts[0].scene') === '앞 워드에서 복사한 장면\n두 줄', '붙여넣은 글이 컷에 저장됨 (input 이벤트)');
  const syn = $('#syn-text'); syn.value = ''; syn.focus();
  paste(syn, '메모장에서 복사한 시놉시스'); await tick();
  ok(syn.value === '메모장에서 복사한 시놉시스', '시놉시스 칸: 이벤트로 받은 글을 편집기가 직접 넣음 (브라우저 두 번째 읽기 실패와 상관없이)');
  const inp = w.document.createElement('input'); w.document.body.append(inp); inp.focus();
  paste(inp, '한 줄\n제목'); await tick();
  ok(inp.value === '한 줄 제목', '한 줄 칸(input)은 줄바꿈을 띄어쓰기로');
  // 그림만 있는 클립보드(캡처)는 예전처럼 그림으로
  run(`window.__sk = 0; setSketch = () => { __sk++; }; shrink = async f => f; imgFromBlob = x => x;`);
  sc.focus(); e = paste(sc, '', true); await tick(120);
  ok(sc.value === '앞 워드에서 복사한 장면\n두 줄', '글이 없는 클립보드(캡처 그림)는 글 칸 처리를 건너뜀 → 그림 붙여넣기로'); ok(run('__sk') === 1, '장면 칸에 그림만 붙여넣으면 예전처럼 콘티 스케치');
  ok(html.includes("window.addEventListener('paste', e => {") && /e\.preventDefault\(\); e\.stopImmediatePropagation\(\);\s*pasteText\(x, txt\);/.test(html), '붙여넣기는 창 맨 앞(캡처)에서 먼저 받음');
  // 편집 메뉴의 붙여넣기: 메뉴를 누르기 전 글 칸으로 돌아감
  ok(html.includes("if (/^role:(cut|copy|paste|selectAll|undo|redo)$/.test(x.action) && lastTextField?.isConnected) lastTextField.focus(); window.nadoDesktop?.runMenu?.(x.action);"), '편집 메뉴의 잘라내기·복사·붙여넣기는 마지막 글 칸으로 돌아가서 실행');
  syn.focus(); $('#mb-home')?.focus();
  ok(run('lastTextField') === syn, '마지막 글 칸을 기억함');
  // PC판 오른쪽 클릭 메뉴
  const { contextTemplate } = require('../desktop/lib/menu.js');
  const ko = contextTemplate('ko', { isEditable: true, editFlags: { canCut: false, canCopy: false, canUndo: false, canRedo: false } });
  ok(ko.filter(x => x.role).map(x => x.role).join() === 'undo,redo,cut,copy,paste,selectAll' && ko.find(x => x.role === 'paste').label === '붙여넣기' && ko.find(x => x.role === 'paste').enabled !== false, 'PC판 글 칸 오른쪽 클릭: 되돌리기·잘라내기·복사·붙여넣기(늘 켜짐)·모두 선택');
  ok(contextTemplate('en', { isEditable: true }).find(x => x.role === 'paste').label === 'Paste', '영어판은 영어 (한국어의 번역)');
  ok(contextTemplate('ko', { selectionText: '고른 글' }).map(x => x.role).join() === 'copy' && contextTemplate('ko', {}).length === 0, '글을 고른 곳은 복사만, 그 밖은 메뉴 없음 (편집기 자기 메뉴가 먼저)');
  ok(/wc\.on\('context-menu', \(_e, p\) => \{ const t = contextTemplate\(lang, p\); if \(t\.length\) Menu\.buildFromTemplate\(t\)\.popup/.test(fs.readFileSync(path.join(__dirname, '..', 'desktop', 'main.js'), 'utf8')), 'PC판 창에 오른쪽 클릭 메뉴 연결');
  process.exit();
}, 120);
