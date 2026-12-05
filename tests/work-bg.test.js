// 2026-12-05 대표님 지시 1·3·4·5·7·8번
// 1 켜면 홈부터 · 3 [소설] 새 작품이면 매체도 소설 · 4 '성인' 칩은 테두리 없이 19 표시만 · 5 목차 칸 [멈추기][지우기][저장]
// 7 [AI 작품 전체]는 뒤에서 써서 작가가 다른 화를 열어 읽어도 멈추지 않고, 쓰는 화는 목차 나무에서 반짝임
// 8 긴 화는 조각으로 나눠 받아 이어 붙이고(조각마다 저장), 실패한 조각만 다시, 멈추면 [AI 작품 전체 이어서 쓰기]로 멈춘 곳부터
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const until = async (f, n = 200) => { for (let i = 0; i < n && !f(); i++) await wait(25); return f(); };
const cutsText = (from, n) => Array.from({ length: n }, (_, i) => `### #1-${from + i}\n#### 장면\n장면 ${from + i}.\n`).join('\n');
let reply = null; const calls = [];
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/',
  beforeParse(w) {
    w.__sample = async (input, o) => { calls.push(input); return reply(input, o); };
    w.showDirectoryPicker = async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); };
    w.Element.prototype.scrollIntoView = () => { };
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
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
  // ---- 1. 켜면 홈부터: 처음 시놉시스 열기(synFirst)가 홈을 닫지 않음
  ok(/function synFirst\(\) \{ if \(!\$\('#home'\)\?\.hidden\) return;/.test(html), '켤 때 홈이 떠 있으면 시놉시스 탭으로 넘어가지 않음');
  run(`openHome(); synFirst()`);
  ok(!$('#home').hidden && run('curTab') !== 'syn', '홈 화면 그대로 (최근 작품에서 고름)');
  run(`closeHome()`);

  // ---- 3. [소설] 새 작품: 매체 소설로
  run(`quickStart('novel')`);
  ok(run('setting.medium') === 'novel' && $('#syn-media .chip.on')?.textContent === '소설', '[소설]로 시작하면 시놉시스 매체도 소설');
  run(`quickStart('video')`); ok(run('setting.medium') === 'anime', '[영상]이면 애니메이션(영상)');
  run(`quickStart('webtoon')`); ok(run('setting.medium') === 'webtoon' && $('#syn-media .chip.on')?.textContent === '웹툰', '[웹툰]이면 웹툰');

  // ---- 4. 성인 칩: 테두리 없이 '성인' + 19 표시
  run(`openSyn(false)`);
  const adult = $$('#syn-genres .chip').find(c => c.classList.contains('adult-label'));
  const css = $$('style').map(x => x.textContent).join('');
  ok(adult && adult.firstChild.nextSibling.textContent === '성인' && adult.querySelector('.adult-mark')?.textContent === '19' && !/\.chip\.adult-label\{border-color/.test(css), '성인 칩: 다른 19 장르처럼 이름 + 19 표시, 테두리 없음');

  // ---- 5. 목차 칸 [멈추기][지우기][저장]
  const head = $('.outline-head');
  ok(head && head.lastElementChild.id === 'b-outline-save' && ['#b-outline-stop', '#b-outline-clear', '#b-outline-save'].every(s => $(s).dataset.tip), '목차 칸 제목 줄 오른쪽 끝에 [멈추기][지우기][저장] (말풍선)');
  ok($('#b-outline-stop').hidden, 'AI가 쓰지 않을 때는 [멈추기] 숨김');
  run(`sampleFn = window.__sample; document.body.classList.add('has-claude'); setting.synopsis = '거북이가 난다'; synMode = 'tree'; openSyn(false)`);
  let gate; reply = (input, o) => new Promise((res, rej) => { gate = res; o?.signal?.addEventListener('abort', () => rej({ code: 'cancelled' })); });
  run(`outlineText = ''`); w.__autoAsk = true;
  w.document.querySelectorAll('#syn-kind .chip')[1].click(); $('#syn-eps').value = '25'; $('#syn-eps').dispatchEvent(new w.Event('input'));
  $('#b-ai-outline').click(); await wait(80);
  ok(!$('#b-outline-stop').hidden, 'AI 목차(큰 줄기)를 쓰는 동안 [멈추기] 보임');
  $('#b-outline-clear').click(); await wait(300);
  ok($('#b-outline-stop').hidden && run('outlineText') === '' && $('#syn-outline').value === '' && run('outlineJob') === null, '[지우기]: 묻고 → 멈추고 → 목차·큰 줄기 비움');
  run(`outlineText = '## 1부\\n### 1화 a\\n- 요약: s\\n'; $('#syn-outline').value = outlineText`);
  w.__autoAsk = false; $('#b-outline-clear').click(); await wait(50);
  ok(run('outlineText').includes('1화 a'), '지우기 전에 묻고, [취소]면 그대로');
  w.__autoAsk = true;
  run(`window.__saved = 0; save = async () => { window.__saved++; }`);
  $('#b-outline-save').click(); await wait(20);
  ok(run('window.__saved') === 1, '[저장]: 작품과 목차를 저장');

  // ---- 7·8. 웹툰 [AI 작품 전체]: 뒤에서 쓰기 · 조각 · 다시 시도
  const dom2 = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(x) { x.__sample = async (input, o) => { calls.push(input); return reply(input, o); }; x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; }; } });
  const v = dom2.window, $v = s => v.document.querySelector(s), runv = s => v.eval(s);
  await wait(400);
  runv('sampleFn = window.__sample; window.__aiRetryMs = 5');
  const ep1 = '---\nformat: ndc\ntitle: 거북\nepisode: 1\n---\n\n## 씬 1 · 바다\n\n### #1-1\n#### 장면\n작가가 쓴 1화.\n';
  const master = '---\nformat: ndc-master\nversion: 0.3\ntitle: 거북\nlang: ko\n---\n\n## 1부\n\n### 1화 · 날다\n- 줄거리: 난다\n\n### 2화 · 높다\n- 줄거리: 높이\n- 컷 수: 45\n\n### 3화 · 끝\n- 줄거리: 끝\n- 컷 수: 4\n';
  const f = memDir('거북', { '_마스터.ndc': master, '거북_1화.ndc': ep1, '작품설정.md': '---\nformat: ndc-setting\ntitle: 거북\n---\n\n## 시놉시스\n거북이가 난다\n' });
  v.__f = f; v.__autoAsk = true;
  await runv(`openDirHandle(window.__f, '거북_1화.ndc')`);
  calls.length = 0;
  let n2 = 0, fail = 1, hold = null;
  reply = async input => {
    const is2 = /- 이 화: 2화/.test(input);
    if (is2 && /앞부분 약 20컷만/.test(input) && fail-- > 0) throw { code: 'timeout' }; // 첫 조각 한 번 실패 → 다시
    if (is2 && !/이어서 쓰기/.test(input)) { await new Promise(r => { hold = r; }); return { text: '## 씬 1 · 하늘\n\n' + cutsText(1, 20) }; }
    if (/이어서 쓰기/.test(input)) { n2++; const have = +(/이 화를 (\d+)컷까지/.exec(input) || [0, 0])[1]; return { text: '## 씬 1 · 하늘\n\n' + cutsText(have + 1, n2 === 1 ? 20 : 5) }; }
    return { text: '## 씬 1 · 끝\n\n' + cutsText(1, 4) };
  };
  $v('#rail-ai-all').click();
  await until(() => hold);
  ok(calls.filter(c => /앞부분 약 20컷만/.test(c)).length === 2, '긴 화(45컷)는 앞 조각 약 20컷부터 · 실패한 조각은 다시 보냄');
  const lit = () => [...v.document.querySelectorAll('#rail-list .ai-writing')].map(b => b.dataset.order).join();
  ok(lit() === '2' && $v('#rail-list .ai-writing').dataset.tip.includes('AI가 지금 이 화를 쓰고 있어요'), '쓰는 화(2화)가 목차 나무에서 반짝임 (말풍선)');
  // 작가가 1화를 고치며 읽는 중
  runv(`doc.scenes[0].cuts[0].scene = '작가가 읽으며 고침'; dirty = true; render()`);
  hold();
  await until(() => !runv('aiWriting') && calls.length >= 5, 400); await wait(100);
  const e2 = f._kids.get('거북_2화.ndc')?.data || '', e3 = f._kids.get('거북_3화.ndc')?.data || '';
  ok((e2.match(/^### #/gm) || []).length === 45 && /episode: 2/.test(e2), '2화: 20컷 + 20컷 + 5컷 조각을 이어 붙여 45컷 저장 (' + (e2.match(/^### #/gm) || []).length + ')');
  ok(calls.some(c => /이 화를 20컷까지 썼다/.test(c) && /이번 답에서는 그중 앞쪽 약 20컷만/.test(c)) && calls.some(c => /이 화를 40컷까지 썼다/.test(c) && /이 화를 끝까지 마친다/.test(c)), '이어 받기: 가운데 조각은 20컷만, 마지막 조각은 끝까지');
  ok((e3.match(/^### #/gm) || []).length === 4 && !calls.some(c => /- 이 화: 3화/.test(c) && /앞부분 약/.test(c)), '짧은 화(4컷)는 한 번에');
  ok(runv('dirty') && runv(`doc.scenes[0].cuts[0].scene`) === '작가가 읽으며 고침' && f._kids.get('거북_1화.ndc').data === ep1, '작가가 연 1화(고치는 중)는 그대로, 멈추지 않고 끝까지');
  ok(!runv('aiWriting') && !v.document.querySelector('#rail-list .ai-writing'), '끝나면 반짝임 사라짐');

  // 멈춘 곳부터: 4화 쓰다가 계속 실패 → 가운데 창 [AI 작품 전체 이어서 쓰기] → 덜 쓴 4화만 마저
  runv(`dirty = false`);
  const g = f._kids.get('_마스터.ndc'); g.data = g.data + '\n### 4화 · 더\n- 줄거리: 더\n- 컷 수: 30\n';
  await runv(`openDirHandle(window.__f, '거북_1화.ndc')`);
  let k = 0; calls.length = 0;
  reply = async input => { k++; if (k === 1) return { text: '## 씬 1 · 더\n\n' + cutsText(1, 20) }; throw { code: 'failed' }; };
  await runv(`scriptWriteAll($('#rail-ai-all'))`); await wait(50);
  const cont = [...v.document.querySelectorAll('#prob-acts button')].find(b => b.textContent === 'AI 작품 전체 이어서 쓰기');
  ok($v('#prob-dlg').open && !!cont && cont.dataset.tip && calls.length === 4, '조각이 3번 실패하면 멈추고 가운데 창에 [AI 작품 전체 이어서 쓰기]');
  ok((f._kids.get('거북_4화.ndc')?.data.match(/^### #/gm) || []).length === 20 && runv(`aiPartial().includes('거북_4화.ndc')`), '받은 조각(20컷)은 저장돼 있고 덜 쓴 화로 기억');
  calls.length = 0; reply = async input => ({ text: '## 씬 1 · 더\n\n' + cutsText(+(/이 화를 (\d+)컷까지/.exec(input) || [0, 0])[1] + 1, 10) });
  cont.click(); await until(() => !runv('scriptWriteAll.on') && calls.length, 200); await wait(100);
  ok(calls.length === 1 && /이 화를 20컷까지 썼다/.test(calls[0]) && (f._kids.get('거북_4화.ndc').data.match(/^### #/gm) || []).length === 30 && !runv(`aiPartial().length`), '이어서: 다 쓴 화는 건너뛰고 4화만 21컷부터 마저 (작가가 쓴 짧은 1화는 건드리지 않음)');

  // ---- 7·8. 소설 [AI 작품 전체]: 뒤에서, 약 3,000자 조각
  const dom3 = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(x) { x.__sample = async (input, o) => { calls.push(input); return reply(input, o); }; x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; }; } });
  const u = dom3.window, runu = s => u.eval(s);
  await wait(400);
  runu('sampleFn = window.__sample; window.__aiRetryMs = 5');
  const nm = '---\nformat: ndc-master\nversion: 0.3\ntitle: 바다\nlang: ko\n---\n\n## 1부\n\n### 1화 · 시작\n- 줄거리: 시작\n\n### 2화 · 끝\n- 줄거리: 끝\n';
  const nf = memDir('바다', { '_마스터.ndc': nm, '바다_1화.ndc': '---\nformat: ndc\ntitle: 바다\nepisode: 1\nmedium: novel\n---\n\n작가가 쓴 1화 글이다.\n', '작품설정.md': '---\nformat: ndc-setting\ntitle: 바다\nmedium: novel\n---\n\n## 시놉시스\n바다 이야기\n\n## 문체\n- 한 회 분량: 7000\n' });
  u.__f = nf; u.__autoAsk = true;
  await runu(`openDirHandle(window.__f, '바다_1화.ndc')`);
  calls.length = 0;
  reply = async () => { await wait(60); return { text: '바다가 출렁였다' + '가'.repeat(2900) + '.' }; };
  const pn = runu(`novelWriteAll(null)`); await wait(30);
  ok([...u.document.querySelectorAll('#rail-list .ai-writing')].map(b => b.dataset.order).join() === '2', '소설도 쓰는 화(2화)가 목차에서 반짝임');
  await pn; await wait(50);
  const t2 = nf._kids.get('바다_2화.ndc')?.data || '';
  ok(calls.length === 3 && /앞쪽 약 3,000자만/.test(calls[0]) && /앞쪽 약 3,000자만/.test(calls[1]) && !/앞쪽 약/.test(calls[2]) && /이 화에 이미 쓴 글/.test(calls[1]), '소설 7,000자 화: 3,000자 조각 → 이어서 → 마지막 조각은 끝까지 (' + calls.length + '번)');
  ok((t2.match(/바다가 출렁였다/g) || []).length === 3 && runu(`novelBody()`).startsWith('작가가 쓴 1화 글이다.'), '2화 파일에 세 조각, 작가가 연 1화는 그대로');

  ok(['tree.aiWriting', 'btn.allCont', 'tip.allCont', 'btn.outlineClear', 'tip.outlineClear', 'btn.outlineSave', 'tip.outlineSave', 'tip.outlineStop', 'outline.clearAsk', 'toast.outlineCleared'].every(x => run(`!!I18N.ko['${x}'] && !!I18N.en['${x}']`)), '새 문구 한국어·영어 짝');
  process.exit();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exit(1); });
