// [AI 작품 전체] 그림까지 (2026-12-03 대표님 "응, 그림까지 넣어"): 웹툰은 대본 → 컷 그림, 영상은 샷 표 → 컷 그림 → 컷 영상까지 끝까지
// 가짜 그림·영상 공급자로 흐름만 본다 (크레딧 0). 시작 전 예상 크레딧 확인, 모자라면 시작 안 함, 컷마다 채택·저장, 실패 컷은 건너뛰고 목록, [멈춤] 뒤 이어서
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const SCRIPT = '---\nformat: ndc\ntitle: 거북이날다\nepisode: 2\n---\n\n## 씬 1 · 하늘\n\n### #1-1\n#### 장면\n구름 위.\n\n### #1-2\n#### 장면\n별이 보인다.\n';
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/',
  beforeParse(w) {
    w.__sample = async input => { await new Promise(r => setTimeout(r, 10)); return { text: input.includes('## 채울 화') ? '## 2\n  더 높이 난다\n' : SCRIPT, truncated: false }; };
    w.showDirectoryPicker = async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); };
    w.Element.prototype.scrollIntoView = () => { }; let nU = 0; w.URL.createObjectURL = () => 'blob:' + (nU++); w.URL.revokeObjectURL = () => { };
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    if (!w.Blob.prototype.text) w.Blob.prototype.text = function () { return new Promise(r => { const f = new w.FileReader(); f.onload = () => r(f.result); f.readAsText(this); }); };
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
const until = async (f, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (f()) return true; } catch { } await wait(30); } return false; };
(async () => {
  await wait(400);
  run(`sampleFn = window.__sample; window.__asks = []; const _ask = ask; ask = (m, o) => { window.__asks.push(m); return _ask(m, o); };
    shrink = async b => b; blobB64 = async b => 'B64';
    ensureCutPrompt = async c => 'Panel: ' + c.scene.trim() + ' no text, no watermark.';
    window.__drawn = []; window.__failOnce = '별이 보인다';
    nadoImage = async (p) => { await new Promise(r => setTimeout(r, 20)); if (window.__failOnce && p.includes(window.__failOnce)) { window.__failOnce = ''; throw { code: 'refused' }; } if (window.__hard && p.includes(window.__hard)) throw { code: 'no_credits' }; window.__drawn.push(p); return imgFromBlob(new Blob(['png' + window.__drawn.length], { type: 'image/png' })); };
    nado.token = 'tok'; nado.credits = 100; nado.pricing = { imageTiers: { standard: 7 }, videoTiers: { fast: 2 } };`);
  const master = '---\nformat: ndc-master\nversion: 0.3\ntitle: 거북이날다\nlang: ko\n---\n\n## 1부\n\n### 1화 · 날다\n- 줄거리: 거북이가 처음 난다\n\n### 2화 · 높다\n- 줄거리: 더 높이\n- 컷 수: 3\n';
  const ep1 = SCRIPT.replace('episode: 2', 'episode: 1').replace('구름 위.', '바닷가.').replace('별이 보인다.', '파도가 친다.');
  const f = memDir('거북이날다', { '_마스터.ndc': master, '거북이날다_1화.ndc': ep1, '작품설정.md': '---\nformat: ndc-setting\ntitle: 거북이날다\n---\n\n## 시놉시스\n거북이가 난다\n' });
  w.__f = f; w.__autoAsk = true;
  await run(`openDirHandle(window.__f, '거북이날다_1화.ndc')`);
  // 1. 크레딧이 모자라면 시작하지 않음
  run('nado.credits = 10');
  await run(`scriptWriteAll($('#rail-ai-all'))`); await wait(50);
  ok($('#prob-dlg').open && $('#prob-dlg').textContent.includes('크레딧이 모자라요') && $('#prob-dlg').textContent.includes('약 35크레딧') && !w.__drawn.length, '크레딧이 모자라면 가운데 창으로 알리고 시작 안 함 (1화 2컷 + 2화 목차 컷 수 3 = 5장 × 7 = 35)');
  $('#prob-close').click(); await wait();
  run('nado.credits = 100');
  // 2. 끝까지: 1화(콘티 있음) 그림 → 2화 대본 → 2화 그림. 한 컷은 거절 → 건너뛰고 목록
  const b = $('#rail-ai-all');
  w.__p = run(`scriptWriteAll($('#rail-ai-all'))`);
  await until(() => $('#ai-jobs .ai-job-stop'));
  ok(!!$('#ai-jobs .ai-job-stop') && $('#ai-jobs .ai-job-stop').dataset.tipKey === 'tip.ai.stop' && $('#ai-jobs .ai-job-stop').textContent === '멈춤', '미리보기 AI 작업 줄에 [멈춤] (말풍선 있음)');
  const lab = [];
  await until(() => { const x = $('#ai-jobs .ai-job-t')?.textContent; if (x && !lab.includes(x)) lab.push(x); return !run('scriptWriteAll.on'); }, 15000);
  await w.__p;
  const a0 = w.__asks.find(m => m.includes('크레딧'));
  ok(a0 && a0.includes('컷 그림 약 5장') && a0.includes('약 35크레딧') && a0.includes('남은 크레딧 100') && a0.includes('[멈춤]'), '시작 전에 예상 크레딧(컷 수 × 단가)·남은 크레딧을 보여 주고 확인 (' + (a0 || '').slice(0, 80) + ')');
  ok(w.__drawn.length === 3 && w.__drawn.some(p => p.includes('바닷가')) && w.__drawn.some(p => p.includes('파도가 친다')) && w.__drawn.some(p => p.includes('구름 위')), '컷 그림: 1화 2컷 + 2화 1컷 (거절된 2화 #1-2는 건너뜀)');
  ok(w.__drawn.every(p => p.includes('Art style') || p.includes('Hand-drawn illustration')), '그림 요청마다 그림체 고정 문장');
  const e1 = f._kids.get('거북이날다_1화.ndc').data, e2 = f._kids.get('거북이날다_2화.ndc')?.data || '';
  ok((e1.match(/- 채택: !\[[^\]]*\]\(assets\//g) || []).length === 2 && (e2.match(/- 채택: !\[[^\]]*\]\(assets\//g) || []).length === 1, '그림은 나오자마자 채택으로 화 파일에 저장 (1화 2장, 2화 1장)');
  ok(f._kids.get('assets') && f._kids.get('assets')._kids.size === 3, '그림 파일은 assets 폴더에 3장');
  ok($('#prob-dlg').open && $('#prob-dlg').textContent.includes('1개 컷은 그림을 만들지 못해 건너뛰었어요') && $('#prob-dlg').textContent.includes('2화 #1-2'), '끝에 실패한 컷 목록을 가운데 창으로');
  ok(lab.some(x => x.includes('1화 컷 그림 1/2')) && lab.some(x => x.includes('2화 만드는 중')) && lab.some(x => x.includes('2화 컷 그림')), 'AI 작업 줄: 지금 하는 일 (' + lab.join(' | ') + ')');
  $('#prob-close').click(); await wait();
  // 3. 다시 누르면 이미 그린 컷은 건너뛰고 남은 컷만
  w.__asks.length = 0;
  const n0 = w.__drawn.length;
  await run(`scriptWriteAll($('#rail-ai-all'))`); await wait(100);
  ok(w.__drawn.length === n0 + 1 && w.__drawn[n0].includes('별이 보인다') && w.__asks[0].includes('2화의 그림이 없는 컷을 이어서'), '다시 누르면 이미 그린 컷은 건너뛰고 남은 컷(2화 #1-2)만');
  // 4. [멈춤]: 지금 컷까지만 하고 멈춤, 만든 것은 저장
  const g = f._kids.get('_마스터.ndc'); g.data += '\n### 3화 · 끝\n- 줄거리: 마지막\n';
  await run(`openDirHandle(window.__f, '거북이날다_1화.ndc')`);
  const n1 = w.__drawn.length;
  w.__p = run(`scriptWriteAll($('#rail-ai-all'))`);
  await until(() => w.__drawn.length > n1);
  $('#ai-jobs .ai-job-stop')?.click();
  await w.__p; await wait(50);
  const e3 = f._kids.get('거북이날다_3화.ndc')?.data || '';
  ok(w.__drawn.length === n1 + 1 && (e3.match(/- 채택:/g) || []).length === 1 && $('#prob-dlg').open && $('#prob-dlg').textContent.includes('멈췄어요'), '[멈춤]: 지금 컷까지 그리고 멈춤, 그린 그림은 저장, 가운데 창으로 이어서 할 수 있다고');
  $('#prob-close').click(); await wait();
  // 5. 크레딧이 떨어지는 등 멈춰야 하는 오류는 바로 멈춤
  w.__hard = '별이 보인다';
  await run(`scriptWriteAll($('#rail-ai-all'))`); await wait(100);
  ok($('#prob-dlg').open && $('#prob-dlg').textContent.includes('멈췄어요'), '크레딧 없음 같은 오류는 남은 컷을 건너뛰지 않고 바로 멈춤');
  $('#prob-close').click(); await wait(); w.__hard = '';
  // 6. 나도 AI 로그인 전이면 대본만 (예전처럼)
  run('nado.token = ""'); w.__asks.length = 0;
  await run(`scriptWriteAll($('#rail-ai-all'))`); await wait(100);
  ok(w.__asks.length === 0 && $('#toast').textContent.includes('이미 콘티가 있어요'), '나도 AI 로그인 전: 그림은 만들지 않고 대본만 (콘티가 다 있으면 할 일 없음)');
  // 7. 영상 판: 그림이 없는 컷은 그림 먼저, 그다음 영상이 없는 컷마다 컷 영상
  run(`dir = null; window.__vids = 0; makeVideo = async c => { window.__vids++; c.results.push({ img: imgFromBlob(new Blob(['v'], { type: 'video/mp4' })), role: '', note: '' }); return true; };
    doc = parseNdc('---\\nformat: ndc\\nepisode: 1\\n---\\n## 씬 1\\n### #1-1\\n#### 장면\\n달밤\\n### #1-2\\n#### 장면\\n새벽\\n');
    doc.scenes[0].cuts[0].results = [{ img: imgFromBlob(new Blob(['p'], { type: 'image/png' })), role: '채택', note: '' }];
    window.__vp = { n: 0 }; window.__vm = { n: 0 }; window.__vf = [];`);
  const nd = w.__drawn.length;
  const code = await run(`allArtEp(1, { label() { }, restart() { } }, () => false, __vf, __vp, __vm, 'video', new WeakSet())`);
  ok(code === null && w.__drawn.length === nd + 1 && w.__drawn[nd].includes('새벽') && w.__vids === 2 && w.__vm.n === 2, '영상 판: 그림 없는 컷(#1-2)만 그림을 그리고, 두 컷 모두 컷 영상까지');
  // 8. 미리보기 칸을 닫아도 AI 작업 줄(진행·[멈춤])은 오른쪽 아래 떠 있는 상자로 보임 (2026-12-03 설치판에서 찾음)
  run(`setPane('prev', false, false); window.__pr = aiProgress(null, { kind: 'image', label: '시험 일', stop: () => { } }); window.__pr.step(1, 3);`); await wait(400);
  const fl = $('#ai-jobs');
  ok(fl.parentElement === w.document.body && fl.classList.contains('float') && !fl.hidden && !!fl.querySelector('.ai-job-stop'), '미리보기를 닫으면 AI 작업 상자가 화면 오른쪽 아래에 떠서 보임 ([멈춤] 포함)');
  run(`setPane('prev', true, false)`); await wait(400);
  ok(fl.parentElement === $('#preview') && !fl.classList.contains('float'), '미리보기를 열면 다시 미리보기 칸 맨 위로');
  run(`window.__pr.cancel()`);
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  w.close();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
