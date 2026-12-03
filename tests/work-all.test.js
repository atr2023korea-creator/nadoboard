// 뼈대(목차 줄거리)에서 끝까지 한 번에: 웹툰 [AI 작품 전체] (2026-12-03 대표님: "스토리 뼈대가 서면, 한번에 끝까지 자동으로 만들어 주는걸 유저들은 원해")
// 줄거리가 빈 화는 AI가 먼저 채워 목차에 넣고, 콘티가 없는 화를 차례로 대본으로 만들어 화마다 저장. 진행은 미리보기 칸 'AI 작업'에
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const calls = [], labels = [];
const SCRIPT = '---\nformat: ndc\ntitle: 거북이날다\nepisode: 2\n---\n\n## 씬 1 · 하늘\n\n### #1-1\n#### 장면\n구름 위.\n#### 대사\n거북: 높다!\n\n### #1-2\n#### 장면\n별이 보인다.\n';
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/',
  beforeParse(w) {
    const sample = async input => {
      calls.push(input);
      labels.push([...w.document.querySelectorAll('#ai-jobs .ai-job-t')].map(x => x.textContent).join('|'));
      await new Promise(r => setTimeout(r, 30));
      return { text: input.includes('## 채울 화') ? '## 3\n  거북이가 바다로 돌아온다\n' : SCRIPT, truncated: false };
    };
    w.__sample = sample; // 내 AI 연결 흉내 (폴더 저장을 쓰므로 아티팩트 window.claude 는 쓰지 않음)
    w.showDirectoryPicker = async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); };
    w.Element.prototype.scrollIntoView = () => { };
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
function memDir(name, files = {}) {
  const kids = new Map();
  const h = {
    kind: 'directory', name, _kids: kids,
    async getDirectoryHandle(n, o = {}) { if (!kids.has(n)) { if (!o.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); kids.set(n, memDir(n)); } return kids.get(n); },
    async getFileHandle(n, o = {}) {
      if (!kids.has(n)) { if (!o.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); kids.set(n, { kind: 'file', name: n, data: '' }); }
      const f = kids.get(n);
      return { kind: 'file', name: n, async getFile() { const x = new w.File([f.data], n); x.text = async () => f.data; return x; }, async createWritable() { let buf = ''; return { async write(x) { buf += typeof x === 'string' ? x : await x.text(); }, async close() { f.data = buf; } }; } };
    },
    async *entries() { for (const [n, v] of kids) yield [n, v.kind === 'directory' ? v : { kind: 'file', name: n }]; },
    async removeEntry(n) { kids.delete(n); },
  };
  for (const [n, d] of Object.entries(files)) kids.set(n, { kind: 'file', name: n, data: d });
  return h;
}
(async () => {
  await wait(400);
  run('sampleFn = window.__sample');
  const master = '---\nformat: ndc-master\nversion: 0.3\ntitle: 거북이날다\nlang: ko\n---\n\n## 1부\n\n### 1화 · 날다\n- 요약: 거북이가 난다\n- 줄거리: 거북이가 처음 난다\n\n### 2화 · 높다\n- 요약: 더 높이\n- 줄거리: 거북이가 구름 위로 간다\n- 컷 수: 2\n\n### 3화 · 바다\n- 요약: 돌아온다\n- 컷 수: 2\n';
  const ep1 = SCRIPT.replace('episode: 2', 'episode: 1');
  const f = memDir('거북이날다', { '_마스터.ndc': master, '거북이날다_1화.ndc': ep1, '작품설정.md': '---\nformat: ndc-setting\ntitle: 거북이날다\n---\n\n## 시놉시스\n거북이가 난다\n' });
  w.__f = f; w.__autoAsk = true;
  await run(`openDirHandle(window.__f, '거북이날다_1화.ndc')`);
  const b = $('#rail-ai-all');
  ok(!b.hidden && !b.classList.contains('nv-only') && b.textContent === 'AI 작품 전체' && b.dataset.tip.startsWith('AI로 작품 전체 자동 만들기\n목차의 줄거리대로, 아직 콘티가 없는 화를'), '웹툰에도 목차 칸 [AI 작품 전체] (말풍선은 웹툰 일로)');
  b.click();
  for (let i = 0; i < 100 && !f._kids.has('거북이날다_3화.ndc'); i++) await wait(50);
  await wait(200);
  ok(calls.length === 3 && calls[0].includes('## 채울 화: 3') && !calls[0].includes('## 채울 화: 2'), '줄거리가 빈 화(3화)만 먼저 AI가 채움');
  ok(/- 줄거리:\n  거북이가 바다로 돌아온다/.test(f._kids.get('_마스터.ndc').data), '채운 줄거리는 목차(마스터)에 바로 들어감');
  ok(calls[1].includes('거북이가 구름 위로 간다') && calls[2].includes('거북이가 바다로 돌아온다'), '콘티가 없는 2화·3화를 그 화 줄거리로 차례로');
  const e2 = f._kids.get('거북이날다_2화.ndc')?.data || '', e3 = f._kids.get('거북이날다_3화.ndc')?.data || '';
  ok(/episode: 2/.test(e2) && e2.includes('구름 위.') && /episode: 3/.test(e3) && e3.includes('별이 보인다.'), '화마다 파일로 저장 (2화·3화)');
  ok(f._kids.get('거북이날다_1화.ndc').data === ep1, '이미 콘티가 있는 1화는 그대로');
  ok(labels[0] === 'AI 작품 전체 · 빈 줄거리 1개 채우는 중' && labels[1] === 'AI 작품 전체 · 2화 만드는 중' && labels[2] === 'AI 작품 전체 · 3화 만드는 중', '미리보기 칸 AI 작업 줄: 지금 하는 단계 (줄거리 → 2화 → 3화)');
  ok(!run('dirty') && $('#toast').textContent.includes('2개 화의 콘티를 AI가 만들어 저장했어요'), '끝나면 알림');
  // 다시 누르면: 할 화가 없음
  const n = calls.length; b.click(); await wait(200);
  ok(calls.length === n && $('#toast').textContent.includes('이미 콘티가 있어요'), '다시 누르면 남은 화가 없다고 알림');
  // 영상 판 말풍선
  await wait(800); run(`medView = 'video'; render()`);
  ok(b.dataset.tip.includes('샷 표가 없는 화를'), '영상 판: 샷 표로 만든다고 안내');
  run(`medView = 'webtoon'; render()`);
  // 멈춤: AI가 답을 못 주면 가운데 창
  const g = f._kids.get('_마스터.ndc'); g.data = g.data + '\n### 4화 · 끝\n- 줄거리: 마지막\n- 컷 수: 2\n';
  await run(`openDirHandle(window.__f, '거북이날다_1화.ndc')`);
  run(`window.__sf = sampleFn; sampleFn = async () => { throw { code: 'network' }; }`);
  await run(`scriptWriteAll($('#rail-ai-all'))`); await wait(100);
  ok($('#prob-dlg').open && $('#prob-dlg').textContent.includes('1개 화 가운데 0개 화를 만들고 멈췄어요'), '멈추면 가운데 창 (만든 화는 저장, 다시 누르면 남은 화부터)');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
