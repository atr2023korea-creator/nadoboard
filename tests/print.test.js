// 파일 → 인쇄·PDF로 저장: 드라마 대본·영화 시나리오·콘티 표, 표지·머리글·쪽 번호, 흰 종이 검은 글씨, 여러 화, 데스크톱 PDF
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const NDC = (n, s) => ['---', 'format: ndc', 'version: 0.3', 'title: 나도', `episode: ${n}`, '---', '', '## 옥상 (밤)', '', '### #1-1', '#### 장면', s, '#### 대사', '지연(외침): 민수야!'].join('\n');
function memDir(name, files) {
  const fileH = n => ({ kind: 'file', name: n, getFile: async () => new File([files[n]], n), createWritable: async () => { let buf = ''; return { write: async d => { buf += typeof d === 'string' ? d : await d.text(); }, close: async () => { files[n] = buf; } }; } });
  return {
    kind: 'directory', name, files,
    async *entries() { for (const n of Object.keys(files)) yield [n, fileH(n)]; },
    getFileHandle: async (n, o) => { if (!(n in files)) { if (o?.create) files[n] = ''; else throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); } return fileH(n); },
    getDirectoryHandle: async () => { throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); },
    removeEntry: async n => { delete files[n]; },
  };
}
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.File = File; w.Blob = Blob; } });
  const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(200); w.__autoAsk = true;
  const files = { '나도_1화.ndc': NDC(1, '디스크 1화'), '나도_2화.ndc': NDC(2, '바람이 분다.') };
  w.__d = memDir('나도', files);
  await run(`openDirHandle(__d, '나도_1화.ndc')`); await wait();
  run(`doc.title = '거북이날다'; doc.author = '나도'; doc.scenes = [{ heading: '교실 (낮)', cuts: [{ ...newCut(), scene: '민수가 창밖을 본다.', intent: '클로즈업', dialogue: '민수: 비가 오네\\n민수(속마음): 집에 가고 싶다\\n민수(각성 후): 간다\\n효과음: 쏴아아\\n나레이션: 그날은 비가 왔다\\n지연(전화): 여보세요' }] }]; render();`);

  // 1. 메뉴
  const m = $('#f-print');
  ok(m && m.closest('#m-file') && m.dataset.tip.startsWith('인쇄·PDF로 저장\n') && m.textContent.includes('인쇄·PDF로 저장…'), '파일 메뉴에 [인쇄·PDF로 저장…] (말풍선)');
  m.click(); await wait(80);
  ok($('#print-dlg').open && w.document.activeElement === $('#print-h') && $$('#print-dlg button').every(b => b.dataset.tip) && $$('#print-dlg label').every(l => l.dataset.tip || l.closest('[data-tip]')), '미리보기 창: 제목에 포커스, 모든 버튼·고르기 말풍선');
  // 2. 드라마 대본
  let h = run('printCur.html');
  ok(/<div class="cover"><h1>거북이날다<\/h1><div class="eps">1화<\/div><div class="by">글 나도<\/div>/.test(h) && h.includes('드라마 대본'), '첫 장은 표지 (작품명·화·작가·형식)');
  ok(h.includes('@page{size:A4 portrait') && h.includes('@top-left{content:"거북이날다 · 1화"') && h.includes('counter(page) " / " counter(pages)') && h.includes('@page:first{@top-left{content:none}'), '모든 장에 머리글(작품명·화)과 쪽 번호, 표지는 빼고');
  ok(h.includes('html,body{background:#fff;color:#000'), '테마와 상관없이 흰 종이에 검은 글씨');
  ok(h.includes('<p class="sh">S#1. 교실 (낮)</p><p class="act">민수가 창밖을 본다.</p><p class="dir">(클로즈업)</p>'), '드라마: S#1. 장소 (때), 장면 = 지문, 연출 의도 = 괄호 줄');
  ok(h.includes('<span class="who">민수</span><span class="txt">비가 오네</span>') && h.includes('<span class="who">민수 (V.O.)</span>') && h.includes('<span class="who">(E)</span><span class="txt">쏴아아') && h.includes('<span class="who">(N)</span>') && h.includes('<span class="who">지연 (F)</span>'), '드라마: 왼쪽 이름·오른쪽 대사, (E)·(N)·(V.O.)·(F)');
  ok(h.includes('<span class="who">민수</span><span class="txt">간다</span>'), '변신 모습 이름은 인쇄하지 않음');
  ok(/\.sc\{margin-bottom:7mm\}/.test(h), '씬이 바뀌는 곳에서 줄 띄우기');
  // 연출 의도 끄기
  $('#print-intent').click(); await wait(60);
  ok(!run('printCur.html').includes('(클로즈업)'), '[연출 의도도 넣기]를 끄면 빠짐');
  $('#print-intent').click(); await wait(60);
  // 3. 영화 시나리오
  $('input[name="print-fmt"][value="film"]').click(); await wait(60);
  h = run('printCur.html');
  ok(h.includes('<p class="sh">S#1. 실내. 교실 - 낮</p>') && h.includes('<span class="who">민수 (V.O.)</span><span class="txt">집에 가고 싶다') && h.includes('<p class="sfx">효과음: 쏴아아</p>') && h.includes('나레이션 (V.O.)') && h.includes('영화 시나리오'), '영화: S#1. 실내. 장소 - 때, 가운데 이름·아래 대사');
  ok(run(`filmHead('옥상 (밤)')`) === '실외. 옥상 - 밤' && run(`filmHead('어딘가')`) === '어딘가' && run(`filmHead('원룸 · 새벽 2시')`) === '실내. 원룸 - 새벽 2시' && run(`dramaHead('원룸 · 새벽 2시')`) === '원룸 (새벽 2시)','실내·실외는 장소로 짐작, 모르면 뺌');
  // 4. 여러 화 한꺼번에 (지금 화는 편집 중인 글, 다른 화는 폴더에서, 화 번호 순)
  $('#print-all').click(); await wait(80);
  h = run('printCur.html');
  ok(h.includes('1화, 2화') && h.includes('거북이날다 · 1화 ~ 2화') && h.indexOf('민수가 창밖을') < h.indexOf('바람이 분다.') && !h.includes('디스크 1화'), '[모든 화 고르기]: 1~2화를 이어서 (지금 화는 편집 중인 글)');
  $('#print-all').click(); await wait(60);
  ok(!run('printCur.html').includes('바람이 분다.'), '다시 누르면 이 화만');
  // 5. 콘티 표: A4 가로, 그림 포함
  run(`doc.scenes[0].cuts[0].refs = [{ kind: 'image', role: '포즈', note: '', img: { path: 'assets/a.png', file: new Blob(['x'], { type: 'image/png' }) } }]`);
  $('input[name="print-fmt"][value="conti"]').click(); await wait(120);
  h = run('printCur.html');
  ok(h.includes('body.land .cover{height:150mm}') && h.includes('@page{size:A4 landscape') && h.includes('<th>컷</th><th>장면</th><th>연출 의도</th><th>대사(효과음)</th><th>레퍼런스</th>') && h.includes('#1-1') && /<img src="data:image\/png;base64,/.test(h) && $('#print-intent').disabled, '콘티 표: A4 가로, 컷 표 그대로, 레퍼런스 그림은 data: 주소로');
  // 6. 출력: 데스크톱이면 printPdf, 아니면 브라우저 인쇄
  run(`window.nadoDesktop = { printPdf: async r => { window.__pdf = r; return '거북이날다_1화.pdf'; } }`);
  $('#print-pdf').click(); await wait(60);
  ok(w.__pdf && w.__pdf.landscape === true && w.__pdf.html === run('printCur.html') && w.__pdf.name === '거북이날다_1화' && w.__pdf.header === '거북이날다 · 1화', '데스크톱: printPdf({ html, name, landscape, header })');
  run('delete window.nadoDesktop');
  let printed = 0; $('#print-frame').contentWindow && ($('#print-frame').contentWindow.print = () => { printed++; }, $('#print-frame').contentWindow.focus = () => { });
  $('#print-go').click(); await wait();
  ok(printed === 1, '웹판: 미리보기 창을 그대로 인쇄');
  $('#print-close').click();
  // 7. 데스크톱 쪽 창구와 PDF 옵션
  const pl = require(path.join(ROOT, 'desktop', 'lib', 'print.js'));
  const o = pl.pdfOptions({ landscape: true, header: '<a>' });
  ok(o.pageSize === 'A4' && o.landscape && o.displayHeaderFooter && o.headerTemplate.includes('&lt;a&gt;') && o.footerTemplate.includes('pageNumber') && o.footerTemplate.includes('totalPages'), 'PDF: A4, 머리글(작품명·화, 글자 막기)과 쪽 번호');
  const main = fs.readFileSync(path.join(ROOT, 'desktop', 'main.js'), 'utf8'), pre = fs.readFileSync(path.join(ROOT, 'desktop', 'preload.js'), 'utf8');
  ok(main.includes("ipcMain.handle('nado:print-pdf', wrap(") && pre.includes("printPdf: req => unwrap(inv('print-pdf', req))") && fs.readFileSync(path.join(ROOT, 'desktop', 'lib', 'print.js'), 'utf8').includes('javascript: false'), '데스크톱 창구: 편집기에서만, 스크립트 없는 창에서 PDF로');
  // 8. 규격 문서와 번역
  const spec = fs.readFileSync(path.join(ROOT, 'NDC-SPEC.md'), 'utf8');
  ok(/## 인쇄/.test(spec) && spec.includes('지문') && spec.includes('(V.O.)'), 'NDC-SPEC 에 인쇄 규칙 단락');
  const re = /^(btn\.print|tip\.print|print\.|btn\.printGo|tip\.printGo|btn\.printPdf|tip\.printPdf|tip\.printClose)/;
  const ko = Object.keys(run('I18N.ko')).filter(k => re.test(k)), en = Object.keys(run('I18N.en')).filter(k => re.test(k));
  ok(ko.length >= 30 && ko.join() === en.join(), `번역 짝 (${ko.length}개)`);
  run(`prefs.lang = 'en'; applyStatic()`);
  ok($('#f-print').textContent.includes('Print / Save as PDF') && run(`printLine('Minsu(thought): hi').mark`) === 'V.O.', '영어판');
  setTimeout(() => process.exit(), 50);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
