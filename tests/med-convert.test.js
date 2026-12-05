// 2026-12-05 대표님: "웹툰으로 열었다가 소설로 바꿀수있는 방법 찾아봐" · "한폴더 안에 소설, 웹툰, 영상 파일이 뒤섞여 있을 때 … 어떤 매체인지 한눈에"
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
let W = null;
function memDir(name, files = {}) {
  const kids = new Map();
  const h = {
    kind: 'directory', name, _kids: kids,
    async getDirectoryHandle(n, o = {}) { if (!kids.has(n)) { if (!o.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); kids.set(n, memDir(n)); } return kids.get(n); },
    async getFileHandle(n, o = {}) {
      if (!kids.has(n)) { if (!o.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); kids.set(n, { kind: 'file', name: n, data: '' }); }
      const f = kids.get(n);
      return { kind: 'file', name: n, async getFile() { const x = new W.File([f.data], n, { lastModified: Date.now() }); x.text = async () => f.data; return x; }, async createWritable() { let buf = ''; return { async write(x) { buf += typeof x === 'string' ? x : await x.text(); }, async close() { f.data = buf; } }; } };
    },
    async *entries() { for (const [n, v] of kids) yield [n, v.kind === 'directory' ? v : { kind: 'file', name: n }]; },
    async removeEntry(n) { kids.delete(n); },
  };
  for (const [n, d] of Object.entries(files)) kids.set(n, { kind: 'file', name: n, data: d });
  return h;
}
const mk = d => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { W = x; x.showDirectoryPicker = async () => d; x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; }; } }).window;
const ep = (title, n, body, extra = '') => `---\nformat: ndc\ntitle: ${title}\nepisode: ${n}\n${extra}---\n\n${body}\n`;
(async () => {
  // 1. 웹툰으로 시작해 시놉시스·캐릭터·목차를 쓴 뒤 시놉시스 [매체]에서 소설 → 그대로 넘어감
  const d = memDir('거북');
  let w = mk(d); await wait(250); w.__autoAsk = true;
  const $ = s => w.document.querySelector(s), run = s => w.eval(s);
  run(`quickStart('webtoon')`); await wait(30);
  const put = (sel, v) => { const e = $(sel); e.value = v; e.dispatchEvent(new w.Event('input')); };
  put('#syn-text', '거북이가 하늘을 난다'); put('#syn-keylines', '나는 난다'); put('#syn-outline', '## 1부\n### 1화 날다\n- 요약: 처음 난다\n');
  run(`setting.characters = [Object.assign(newChar('거북'), { look: '초록 등껍질' })]`);
  ok($('#syn-med-now .med-badge.m-webtoon') && /그 매체로 바꿔요/.test($('#syn-med-now').textContent), '시놉시스 위에 지금 매체(초록 웹툰 라벨)와 바꾸는 법');
  const novelChip = [...w.document.querySelectorAll('#syn-media .chip')].find(b => b.textContent === '소설');
  ok(novelChip.dataset.tip.includes('그 판으로 바꿔요'), '매체 칩 말풍선: 다른 판이면 이 작품을 바꿈');
  novelChip.click(); await wait(80);
  ok(run('medView') === 'novel' && run('setting.medium') === 'novel' && run('setting.synopsis') === '거북이가 하늘을 난다' && run('setting.keyLines') === '나는 난다' && /1화 날다/.test(run('outlineText')) && run('setting.characters[0].look') === '초록 등껍질', '웹툰 → 소설: 시놉시스·핵심 대사·목차·캐릭터 그대로, 가운데는 소설 판');
  ok($('#syn-med-now .med-badge.m-novel') && [...w.document.querySelectorAll('#syn-media .chip.on')].map(b => b.textContent).join() === '소설', '지금 매체 표시도 노란 소설 라벨');

  // 2. 웹툰 대본이 있는 작품을 소설로: 웹툰 화 파일은 지우지 않고 남김 (확인 창)
  run(`quickStart('webtoon')`); await wait(30);
  put('#syn-text', '대본이 있는 작품');
  run(`doc.scenes[0].cuts[0].scene = '웹툰 1컷 장면'; dirty = true; render()`);
  w.__autoAsk = undefined; let asked = '';
  run(`window.__askMsg = ''`);
  w.eval(`ask = (m) => { window.__askMsg = m; return Promise.resolve(true); }`);
  w.eval(`askSaveName = async () => '거북_1화.ndc'`);
  [...w.document.querySelectorAll('#syn-media .chip')].find(b => b.textContent === '소설').click(); await wait(150);
  asked = run('window.__askMsg');
  ok(/지우지 않고 웹툰 판 파일에 남아요/.test(asked), '대본이 있으면 지우지 않고 남긴다고 먼저 물음');
  ok(/웹툰 1컷 장면/.test(d._kids.get('거북_1화.ndc')?.data || '') && run('medView') === 'novel' && run('setting.synopsis') === '대본이 있는 작품', '웹툰 대본은 웹툰 화 파일에 그대로, 소설 판으로 바뀜');
  w.close();

  // 3. 위쪽 [+소설]을 눌렀는데 지금 작품에 쓴 것이 있으면: [이 작품을 소설로 바꾸기] / [새 소설 작품]
  w = mk(memDir('x')); await wait(250); w.__autoAsk = true;
  const $2 = s => w.document.querySelector(s), run2 = s => w.eval(s);
  w.__autoAsk = undefined; run2(`window.__asks = 0; ask = m => { window.__asks++; return Promise.resolve(true); }`);
  run2(`quickStart('webtoon'); setting.synopsis = '가져갈 시놉시스'; outlineText = '## 1부\\n### 1화 a\\n'`);
  const p = run2(`quickNew('novel')`); await wait(30);
  const acts = [...w.document.querySelectorAll('#prob-acts button')];
  ok($2('#prob-dlg').open && $2('#prob-h').textContent === '지금 작품을 소설로 이어서 쓸까요?' && acts.map(b => b.textContent).join('|') === '이 작품을 소설로 바꾸기|새 소설 작품' && acts.every(b => b.dataset.tip), '[+소설]: 지금 작품을 바꿀지 새로 만들지 가운데 창으로 (말풍선)');
  acts[0].click(); await p; await wait(80);
  ok(run2('medView') === 'novel' && run2('setting.synopsis') === '가져갈 시놉시스' && /1화 a/.test(run2('outlineText')), '[이 작품을 소설로 바꾸기]: 시놉시스·목차 그대로 소설로');
  ok(run2('window.__asks') === 0, '[이 작품을 소설로 바꾸기]를 고른 뒤 같은 것을 또 묻지 않음 (2026-12-05 점검)');
  ok($2('#qn-novel').dataset.tip.startsWith('새 소설 프로젝트\n') && /시놉시스 탭의 \[매체\]/.test($2('#qn-novel').dataset.tip), '[+소설] 말풍선: 새 작품이고, 지금 작품을 바꾸려면 시놉시스 [매체]');
  w.close();

  // 4. 열기: 한 폴더에 웹툰·소설·영상이 섞여 있으면 화마다 색 라벨, 매체별 무리
  const mix = memDir('섞임', {
    '가_1화.ndc': ep('가', 1, '## 씬 1\n\n### #1-1\n#### 장면\n가 웹툰 장면.'),
    '가_1화_소설.ndc': ep('가', 1, '가 소설 글이다.', 'medium: novel\n'),
    '나_1화.ndc': ep('나', 1, '나 예전 소설 글이다.', 'medium: novel\n'),
    '다_1화_영상.ndc': ep('다', 1, '## 씬 1\n\n### #1-1\n#### 장면\n다 영상 샷.', 'medium: video\n'),
  });
  w = mk(mix); await wait(250); w.__autoAsk = true;
  const $3 = s => w.document.querySelector(s), run3 = s => w.eval(s);
  let op = run3(`(async () => openDirHandle(await showDirectoryPicker()))()`); await wait(80);
  const groups = [...w.document.querySelectorAll('#picker-list .pk-group')].map(g => g.textContent);
  ok($3('#picker').open && groups.join('|') === '웹툰웹툰 1개|소설소설 1개|영상영상 1개', '열기 고르기 창: 웹툰·소설·영상 무리 머리줄 (' + groups.join('|') + ')');
  const rowA = [...w.document.querySelectorAll('#picker-list .pk-row')].find(r => r.textContent.startsWith('가'));
  ok(rowA && [...rowA.querySelectorAll('.med-badge')].map(b => b.className.replace('med-badge ', '')).join() === 'm-webtoon,m-novel' && [...rowA.querySelectorAll('button')].every(b => b.dataset.tip), '같은 화의 웹툰·소설 판이 한 줄에 초록·노랑 라벨로 나란히 (말풍선)');
  ok(rowA.querySelector('.pk-sub').textContent === '1화' && /\d/.test(rowA.querySelectorAll('.pk-sub')[1].textContent), '화·마지막 고친 때');
  rowA.querySelector('.med-badge.m-novel').click(); await op; await wait(80);
  ok(run3('medView') === 'novel' && run3('fileName') === '가_1화.ndc' && /가 소설 글이다/.test(run3('novelBody()')), '노란 [소설] 라벨을 누르면 그 화의 소설 판으로 열림');
  op = run3(`openDirHandle(dir)`); await wait(80);
  [...w.document.querySelectorAll('#picker-list .pk-row')].find(r => r.textContent.startsWith('다')).querySelector('.pk-open').click(); await op; await wait(80);
  ok(run3('medView') === 'video' && run3('fileName') === '다_1화.ndc' && run3('doc.scenes[0].cuts[0].scene') === '다 영상 샷.', '영상 판 파일만 있는 화도 고를 수 있고 영상 판으로 열림');
  op = run3(`openDirHandle(dir)`); await wait(80);
  [...w.document.querySelectorAll('#picker-list .pk-row')].find(r => r.textContent.startsWith('나')).querySelector('.pk-open').click(); await op; await wait(80);
  ok(run3('medView') === 'webtoon' && run3('fileName') === '나_1화.ndc' && run3('novelMode()') && /나 예전 소설/.test(run3('novelBody()')), '예전 소설 작품(화 파일 자체가 소설)은 소설 무리에, 열면 소설 글');
  ok(['syn.medNow', 'syn.medNow.how', 'tip.syn.medConv', 'med.convAsk', 'med.convAskKeep', 'med.converted', 'qn.convH', 'qn.convWhy', 'btn.qnConv', 'tip.qnConv', 'btn.qnNew', 'tip.qnNew', 'pk.group', 'tip.pk.med', 'tip.pk.row', 'tip.pk.at'].every(k => run3(`!!I18N.ko['${k}'] && !!I18N.en['${k}']`)), '새 문구 한국어·영어 짝');
  process.exit();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exit(1); });
