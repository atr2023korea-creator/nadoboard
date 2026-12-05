// 2026-12-05 대표님: "다른 AI로 만든 홍보영상이나 움짤등을 한 폴더에 넣어놓고 다른AI의 엠디 파일을 우리 나도보드의 시놉시스에 넣으면 어떻게 되지? … 엠디파일이나 사진 영상들을 시놉시스 입력칸에 드롭다운으로 넣어도 되게 해줘"
// 시놉시스 탭에 끌어다 놓기(.md·.txt → 작품명·시놉시스·등장인물, 사진·움짤·영상 → 참고 자료) + 다른 AI 파일만 있는 폴더 열기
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
const gpt = [
  '# 하늘을 나는 거북', '', '## 로그라인', '날고 싶은 거북이가 바다를 떠난다.', '', '## 시놉시스', "바닷가 마을의 거북 '토토'는 갈매기처럼 날고 싶다. 어느 날 폭풍이 오고…", '',
  '## 등장인물', '- **토토** (17세): 주인공. 겁이 많지만 꿈이 크다.', '  - 등껍질에 낡은 고글', '- **미아**: 갈매기 친구, 말이 빠르다.', '', '## 기획 의도', '청소년의 꿈 이야기.', ''].join('\n');
const gemini = ['---', 'title: 별빛 우체국', '---', '**작품명:** 무시됨', '', '### 캐릭터', '| 이름 | 나이 | 역할 |', '|---|---|---|', '| 하늘 | 20대 | 우체부 |', '| 별이 | 10세 | 의뢰인 |', '', '### 줄거리', '밤에만 문을 여는 우체국 이야기.', ''].join('\n');
(async () => {
  const w = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; x.URL.createObjectURL = () => 'blob:x'; const rd = (b, how) => new Promise(r => { const fr = new x.FileReader(); fr.onload = () => r(fr.result); fr[how](b); }); if (!x.Blob.prototype.text) x.Blob.prototype.text = function () { return rd(this, 'readAsText'); }; if (!x.Blob.prototype.arrayBuffer) x.Blob.prototype.arrayBuffer = function () { return rd(this, 'readAsArrayBuffer'); }; } }).window;
  const run = s => w.eval(s), $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
  await wait(400);
  const errs = []; w.addEventListener('error', e => errs.push(e.message));
  // 1. 나누기
  w.__g = gpt; w.__m = gemini;
  const a = JSON.parse(run(`JSON.stringify(splitOtherAi(window.__g))`));
  ok(a.title === '하늘을 나는 거북' && /토토.*날고 싶다/s.test(a.synopsis) && /로그라인/.test(a.synopsis) && /기획 의도/.test(a.synopsis) && !/고글/.test(a.synopsis), 'ChatGPT식: # 제목 → 작품명, 나머지(로그라인·시놉시스·기획 의도)는 시놉시스, 등장인물 절은 빼냄');
  ok(a.chars.length === 2 && a.chars[0].name === '토토' && /17세/.test(a.chars[0].memo) && /고글/.test(a.chars[0].memo) && a.chars[1].name === '미아', 'ChatGPT식 인물: **이름** (나이): 설명 · 아래 줄까지 (' + JSON.stringify(a.chars) + ')');
  const b = JSON.parse(run(`JSON.stringify(splitOtherAi(window.__m))`));
  ok(b.title === '별빛 우체국' && b.chars.map(c => c.name).join() === '하늘,별이' && /나이: 20대/.test(b.chars[0].memo) && /우체국 이야기/.test(b.synopsis), 'Gemini식: 머리말 title, ### 캐릭터 표 → 인물, 줄거리 → 시놉시스 (' + JSON.stringify(b) + ')');
  const c = JSON.parse(run(`JSON.stringify(splitOtherAi('그냥 한 줄 시놉시스입니다.'))`));
  ok(c.synopsis === '그냥 한 줄 시놉시스입니다.' && !c.title && !c.chars.length, '머리 줄이 없는 글은 원문 그대로 시놉시스');
  // 2. 시놉시스 탭에 끌어다 놓기
  w.__autoAsk = true;
  run(`dirty = false; quickStart('novel')`); await wait(30);
  ok($('.syn-drop-hint') && /끌어다 놓아도 돼요/.test($('.syn-drop-hint').textContent), '시놉시스 탭에 끌어다 놓기 안내와 참고 자료 줄');
  const drop = files => { const e = new w.Event('drop', { bubbles: true, cancelable: true }); Object.defineProperty(e, 'dataTransfer', { value: { files, items: files.map(() => ({ kind: 'file' })) } }); $('#syn-text').dispatchEvent(e); return e; };
  const F = (name, data, type) => new w.File([data], name, { type });
  let ev = drop([F('기획서.md', gpt, 'text/markdown')]); await wait(80);
  ok(ev.defaultPrevented && run('doc.title') === '하늘을 나는 거북' && /토토/.test(run('setting.synopsis')) && run('setting.characters.map(c => c.name).join()') === '토토,미아' && $('#syn-text').value === run('setting.synopsis'), '.md를 놓으면 작품명·시놉시스·등장인물 칸으로');
  ok(/넣었어요: 작품명 · 시놉시스 · 등장인물 2명/.test($('#toast').textContent), '무엇을 넣었는지 알림: ' + $('#toast').textContent);
  // 이미 글이 있으면 묻기 → [뒤에 붙이기]
  w.__autoAsk = undefined;
  drop([F('추가.txt', '덧붙일 이야기.', 'text/plain')]); await wait(60);
  const acts = $$('#prob-acts button');
  ok($('#prob-dlg').open && /이미 글이 있어요/.test($('#prob-h').textContent) && acts.map(x => x.textContent).join('|') === '바꾸기|뒤에 붙이기' && acts.every(x => x.dataset.tip), '이미 글이 있으면 [바꾸기]/[뒤에 붙이기]/[취소] (말풍선)');
  acts[1].click(); await wait(60);
  ok(/토토/.test(run('setting.synopsis')) && /덧붙일 이야기\.$/.test(run('setting.synopsis')) && run('setting.characters.length') === 2, '[뒤에 붙이기]: 원래 글 뒤에, 같은 인물은 다시 넣지 않음');
  // 사진·움짤·영상 → 참고 자료
  drop([F('promo.mp4', 'mp4data', 'video/mp4'), F('anim.gif', 'GIF89a', 'image/gif')]); await wait(80);
  ok(run('setting.refs.length') === 2 && $$('#syn-refs .ref').length === 2 && $('#syn-refs video') && run(`setting.refs.map(r => r.role).join()`) === 'promo,anim', '영상·움짤은 참고 자료 줄에 미리보기 (영상은 video)');
  ok($$('#syn-refs button').every(x => x.dataset.tip), '참고 자료 줄 버튼에 말풍선');
  drop([F('보고서.pdf', '%PDF', 'application/pdf')]); await wait(40);
  ok($('#prob-dlg').open && /넣을 수 없는 파일/.test($('#prob-h').textContent) && /보고서\.pdf/.test($('#prob-why').textContent), '넣을 수 없는 파일은 가운데 창으로');
  $('#prob-close').click();
  // 저장: assets/에 복사, 작품설정.md에는 경로만
  w.__autoAsk = true;
  const d = memDir(w, '거북작품'); w.__d = d;
  run(`dir = window.__d; canFolder = () => true; 1`);
  await run(`save()`); await wait(60);
  const st = d._kids.get('작품설정.md')?.data || '', assets = d._kids.get('assets');
  const refSec = (st.match(/## 참고 자료\n[\s\S]*?(?=\n\n|$)/) || [''])[0];
  ok(/- promo: !\[\]\(assets\/참고_자료_promo\.mp4\)/.test(refSec) && /- anim: !\[\]\(assets\/참고_자료_anim\.gif\)/.test(refSec) && assets && assets._kids.has('참고_자료_promo.mp4'), '저장: 영상·움짤은 assets/에, 작품설정.md에는 경로 줄만 (' + refSec.replace(/\n/g, ' / ') + ')');
  ok(!/mp4data|GIF89a/.test(st), '텍스트 파일에 그림·영상 내용은 들어가지 않음');
  ok(run(`parseSetting(window.__d._kids.get('작품설정.md').data).setting.refs.map(r => r.img.path).join()`) === 'assets/참고_자료_promo.mp4,assets/참고_자료_anim.gif', '다시 읽으면 참고 자료 경로 그대로');
  // 3. 다른 AI 파일만 있는 폴더를 열기
  const f = memDir(w, '홍보폴더', { '기획서.md': gemini, 'promo.mp4': 'xx', 'cover.png': 'png' }); w.__f = f;
  run(`dirty = false; 1`);
  await run(`openDirHandle(window.__f, '')`); await wait(80);
  ok(run('curTab') === 'syn' && run('doc.title') === '별빛 우체국' && /우체국 이야기/.test(run('setting.synopsis')) && run('setting.characters.length') === 2, '다른 AI 폴더 열기: .md로 새 작품 (작품명·시놉시스·인물), 시놉시스 탭');
  ok(run(`setting.refs.map(r => r.img.path).sort().join()`) === 'cover.png,promo.mp4' && run(`setting.refs.every(r => r.img.saved)`), '사진·영상은 그 자리 경로로 참고 자료 (복사하지 않음)');
  w.__autoAsk = undefined;
  const f2 = memDir(w, '홍보폴더2', { '기획.md': '# 제목\n글', 'a.gif': 'GIF89a' }); w.__f2 = f2;
  run(`dirty = false; 1`);
  const op = run(`openDirHandle(window.__f2, '')`); await wait(80);
  const fa = $$('#prob-acts button');
  ok($('#prob-dlg').open && /나도 작품이 없어요/.test($('#prob-h').textContent) && fa.map(x => x.textContent).join('|') === '「기획.md」로 새 작품|빈 새 작품' && fa.every(x => x.dataset.tip), '그냥 열면: [「기획.md」로 새 작품] / [빈 새 작품] 묻기 (말풍선)');
  fa[1].click(); await op; await wait(40);
  ok(!run('setting.synopsis').trim() && run('setting.refs.length') === 1, '[빈 새 작품]: 시놉시스는 비우고 움짤만 참고 자료');
  const keys = ['syn.drop.hint', 'syn.refs', 'syn.refs.desc', 'btn.addRef', 'syn.drop.hasH', 'btn.synReplace', 'tip.synReplace', 'btn.synAppend', 'tip.synAppend', 'syn.drop.done', 'syn.drop.otherH', 'foreign.h', 'foreign.why', 'btn.foreignMd', 'tip.foreignMd', 'btn.foreignBlank', 'tip.foreignBlank', 'foreign.done'];
  ok(keys.every(k => run(`!!I18N.ko['${k}'] && !!I18N.en['${k}']`)), '새 문구 한국어·영어 짝');
  ok(!errs.length, '스크립트 오류 없음 ' + errs.join(' | '));
  process.exit();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exit(1); });
