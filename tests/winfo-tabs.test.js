// 작품 정보 칸(작품명·작가·화)은 시놉시스·작품 설정에만, 탭 이름 "작품명 N화" + 매체 색 동그라미 (2026-12-04 대표님)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/',
  beforeParse(w) { w.Element.prototype.scrollIntoView = () => { }; w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; }; },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
(async () => {
  await new Promise(r => setTimeout(r, 100));
  ok(!$('#pane-conti .meta input:not([type])') && !$('#m-title') && !$('#m-episode') && !$('#m-author'), '작품 연출 대본 표 위에는 작품명·화·작가 칸이 없음');
  ok($('#pane-conti .meta #m-cutsize') && $('#pane-conti .meta #b-check2'), '대본 표 위에는 컷 그림 크기·AI 일관성 검사만 남음');
  const syn = $('#syn-dlg [data-winfo]'), set = $('#setting [data-winfo]');
  ok(syn && set && ['title', 'author', 'episode'].every(k => syn.querySelector(`input[data-k=${k}]`) && set.querySelector(`input[data-k=${k}]`)), '시놉시스 창과 작품 설정에 작품명·작가·화 칸');
  ok([...w.document.querySelectorAll('[data-winfo] input')].every(i => (i.dataset.tip || '').includes('\n')), '모든 칸에 말풍선 (이름 + 사용법)');
  const ti = syn.querySelector('input[data-k=title]'), ep = set.querySelector('input[data-k=episode]');
  ti.value = '거북이날다'; ti.dispatchEvent(new w.Event('input', { bubbles: true }));
  ep.value = '3'; ep.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok(run('doc.title') === '거북이날다' && run('doc.episode') === '3', '칸에 쓰면 화 파일 값(doc)에 들어감');
  ok(set.querySelector('input[data-k=title]').value === '거북이날다' && syn.querySelector('input[data-k=episode]').value === '3', '한쪽을 고치면 다른 쪽 칸도 같은 값');
  ok(run('dtName()') === '거북이날다 3화', '탭 이름 = 작품명 N화');
  const txt = run('serialize()');
  ok(/title: 거북이날다/.test(txt) && /episode: 3/.test(txt), '저장 글 머리말에 그대로 (형식 변화 없음)');
  run(`doc = parseNdc(${JSON.stringify(txt)}); render();`);
  ok(syn.querySelector('input[data-k=title]').value === '거북이날다' && set.querySelector('input[data-k=episode]').value === '3', '다시 읽으면 두 칸에 값이 돌아옴');
  ok(run('dtMed()') === 'webtoon', '웹툰 판은 녹색 동그라미');
  run(`medView = 'novel'`); ok(run('dtMed()') === 'novel', '소설 판은 노란 동그라미'); run(`medView = 'video'`); ok(run('dtMed()') === 'video', '영상 판은 빨간 동그라미'); run(`medView = 'webtoon'`);
  ok(/\.dt-med-webtoon\{background:#2fb35a\}\.dt-med-novel\{background:#e6b800\}\.dt-med-video\{background:#e0453a\}/.test(html), '색: 웹툰 녹색 · 소설 노랑 · 영상 빨강');
  run(`prefs.lang = 'en'; render();`);
  ok(run('dtName()') === '거북이날다 Ep. 3' && syn.querySelector('[data-wl=title]').textContent === 'Title', '영어판 탭 이름·칸 이름');
  process.exit();
})();
