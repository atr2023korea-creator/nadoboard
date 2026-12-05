// 2026-12-05 대표님: "18화에 글이 있는채로 열기로 열었는데 AI로 전체 쓰기 하니까 왜 18화에는 글이 없다고 18화 부터 20~몇화 까지 AI가 글을 쓴다고 쓰는데 왜이래?"
// 대표님 '미로'와 같은 모양(옛 소설 방식 미로_N화.ndc + 1~3화만 _소설.ndc, 예전 판의 이어 쓰기 기록이 18화에 남음)으로 재현:
// 글이 있는 화는 디스크에서 직접 읽어 건너뛰고 절대 덮지 않는다. 시작 전에 "1~18화는 이미 있어요. 19~20화를 써요" 창, [다시 쓰기]는 따로
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
function memDir(w, name, files = {}) {
  const kids = new Map();
  const h = {
    kind: 'directory', name, _kids: kids,
    async getDirectoryHandle(n, o = {}) { if (!kids.has(n)) { if (!o.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); kids.set(n, memDir(w, n)); } return kids.get(n); },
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
const N = 20, eps = Array.from({ length: N }, (_, i) => `### ${i + 1}화 · 제목${i + 1}\n- 줄거리: 줄거리${i + 1}`).join('\n\n');
const master = `---\nformat: ndc-master\nversion: 0.3\ntitle: 미로\nlang: ko\n---\n\n## 1부\n\n${eps}\n`;
const setting = `---\nformat: ndc-setting\ntitle: 미로\nmedium: novel\n---\n\n## 시놉시스\n미로 이야기\n\n## 문체\n- 한 회 분량: 3000\n`;
const epText = (n, body) => `---\nformat: ndc\ntitle: 미로\nepisode: ${n}\nmedium: novel\n---\n\n${body}\n`;
let reply = null; const calls = [];
(async () => {
  const w = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.__sample = async (input, o) => { calls.push(input); return reply(input, o); }; x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; } }).window;
  const run = s => w.eval(s), $ = s => w.document.querySelector(s);
  await wait(400);
  run('sampleFn = window.__sample; window.__aiRetryMs = 5');
  const files = { '작품설정.md': setting, '_마스터.ndc': master };
  for (let n = 1; n <= 18; n++) files[`미로_${n}화.ndc`] = epText(n, `미로 ${n}화 완성본 글이다.` + '가'.repeat(3200) + ' 끝 훅.');
  for (let n = 1; n <= 3; n++) files[`미로_${n}화_소설.ndc`] = epText(n, `미로 ${n}화 소설 판 글이다.` + '나'.repeat(3200));
  const miro = memDir(w, '미로', files), done18 = files['미로_18화.ndc'];
  w.__m = miro;
  // 예전 판(0.1.8)이 남긴 기록: 18화를 쓰다 멈춤 (지문 없음). 그 뒤 18화는 완성본으로 되돌려 놓음
  run(`localStorage.setItem('nadoboard-ai-partial', JSON.stringify({ 'b:미로': ['미로_18화.ndc'] })); 1`);
  for (const [label, open] of [['18화를 열고(옛 방식 화 파일)', '미로_18화.ndc'], ['1화를 열고(소설 판이 있는 화)', '미로_1화.ndc']]) {
    w.__autoAsk = true;
    await run(`openDirHandle(window.__m, '${open}')`); await wait(30);
    // 시작 전 창 (실제 창으로)
    w.__autoAsk = undefined; calls.length = 0; reply = async () => ({ text: '새로 쓴 글' + '다'.repeat(3200) + '.' });
    const job = run(`novelWriteAll(null)`); await wait(80);
    const acts = [...w.document.querySelectorAll('#prob-acts button')];
    ok($('#prob-dlg').open && /1~18화는 이미 글이 있어요/.test($('#prob-why').textContent) && /19~20화\(2개 화\)/.test($('#prob-why').textContent) && /크레딧 약 \d+/.test($('#prob-why').textContent), label + ': 시작 전 창 "1~18화는 이미 있어요 · 19~20화를 써요 · 크레딧 약" (' + $('#prob-why').textContent.replace(/\n/g, ' / ') + ')');
    ok(acts.map(b => b.textContent).join('|') === 'AI 빈 화 2개 쓰기|AI 다시 쓰기 (20개 화 모두)' && acts.every(b => b.dataset.tip), label + ': [AI 빈 화 2개 쓰기] / [AI 다시 쓰기] 따로 (말풍선)');
    acts[0].click(); await job; await wait(60);
    ok(miro._kids.get('미로_18화.ndc').data === done18 && !miro._kids.has('미로_18화_소설.ndc'), label + ': 18화 완성본은 그대로 (덮지 않음, 소설 판도 만들지 않음)');
    ok(calls.length >= 2 && !calls.some(c => /이 화에 이미 쓴 글/.test(c) && /미로 18화 완성본/.test(c)), label + ': AI 요청은 19·20화만 (' + calls.length + '번)');
    const w19 = miro._kids.get('미로_19화.ndc')?.data || miro._kids.get('미로_19화_소설.ndc')?.data || '';
    ok(/새로 쓴 글/.test(w19), label + ': 19화는 새로 씀');
    ok([1, 2, 3].every(n => /소설 판 글이다/.test(miro._kids.get(`미로_${n}화_소설.ndc`).data)) && [1, 2, 17].every(n => miro._kids.get(`미로_${n}화.ndc`).data === files[`미로_${n}화.ndc`]), label + ': 다른 화도 그대로');
    for (const n of [19, 20]) { miro._kids.delete(`미로_${n}화.ndc`); miro._kids.delete(`미로_${n}화_소설.ndc`); }
    run(`localStorage.setItem('nadoboard-ai-partial', JSON.stringify({ 'b:미로': ['미로_18화.ndc'] })); 1`);
  }
  // 모두 글이 있으면 [다시 쓰기]만, 고르면 처음부터 다시 (지금 글은 백업)
  for (const n of [19, 20]) miro._kids.set(`미로_${n}화.ndc`, { kind: 'file', name: `미로_${n}화.ndc`, data: epText(n, `미로 ${n}화 글.` + '라'.repeat(3200)) });
  w.__autoAsk = true; await run(`openDirHandle(window.__m, '미로_18화.ndc')`); await wait(30);
  w.__autoAsk = undefined; calls.length = 0;
  let job = run(`novelWriteAll(null)`); await wait(80);
  let acts = [...w.document.querySelectorAll('#prob-acts button')];
  ok(/모든 화에 글이 있어요/.test($('#prob-why').textContent) && acts.map(b => b.textContent).join('|') === 'AI 다시 쓰기 (20개 화 모두)', '모든 화에 글이 있으면 [AI 다시 쓰기]만');
  $('#prob-close').click(); await job;
  ok(!calls.length && miro._kids.get('미로_18화.ndc').data === done18, '닫으면 아무것도 쓰지 않음');
  w.__autoAsk = 'redo'; reply = async () => ({ text: '다시 쓴 글' + '마'.repeat(3200) + '.' });
  await run(`novelWriteAll(null)`); await wait(60);
  const bk = miro._kids.get('.nado-backup'), bkNames = bk ? [...bk._kids.keys()] : [];
  ok(/다시 쓴 글/.test(miro._kids.get('미로_18화.ndc').data) && !/완성본/.test(miro._kids.get('미로_18화.ndc').data) && bkNames.some(n => /미로_18화/.test(n)), '[다시 쓰기]를 골랐을 때만 처음부터 다시 쓰고, 예전 글은 .nado-backup에 (' + bkNames.slice(0, 3).join(',') + ')');
  ok(['nv.all.askH', 'nv.all.has', 'nv.all.will', 'nv.all.noneLeft', 'nv.all.range', 'btn.nvAllWrite', 'tip.nvAllWrite', 'btn.nvAllRedo', 'tip.nvAllRedo'].every(k => run(`!!I18N.ko['${k}'] && !!I18N.en['${k}']`)), '새 문구 한국어·영어 짝');
  process.exit();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exit(1); });
