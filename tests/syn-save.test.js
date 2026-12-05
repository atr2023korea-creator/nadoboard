// 2026-12-05 대표님: "목차 만들다가 안되서 저장만 하고 … 열었는데 일부 만들다 만 목차는 들어있어도 시놉시스가 안들어가 있어.
// 쓰다가 만 시놉시스도 저장누르면 저장되게 해야해." → 저장→닫기→열기 왕복 (웹툰·소설·영상 × 목차 없음/일부/전부)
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
      return { kind: 'file', name: n, async getFile() { const x = new W.File([f.data], n); x.text = async () => f.data; return x; }, async createWritable() { let buf = ''; return { async write(x) { buf += typeof x === 'string' ? x : await x.text(); }, async close() { f.data = buf; } }; } };
    },
    async *entries() { for (const [n, v] of kids) yield [n, v.kind === 'directory' ? v : { kind: 'file', name: n }]; },
    async removeEntry(n) { kids.delete(n); },
  };
  for (const [n, d] of Object.entries(files)) kids.set(n, { kind: 'file', name: n, data: d });
  return h;
}
const mk = d => {
  const w = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { W = x; x.showDirectoryPicker = async () => d; x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; }; } }).window;
  return w;
};
const OUT = { none: '', part: '## 1부 시작\n### 1화 날다\n- 요약: 처음 난다\n', full: '## 1부 시작\n### 1화 날다\n- 요약: 처음 난다\n### 2화 높다\n- 요약: 더 높이\n\n## 복선\n- 등껍질 무늬\n' };
(async () => {
  for (const med of ['webtoon', 'novel', 'video']) for (const ol of ['none', 'part', 'full']) {
    const d = memDir('거북 ' + med + ol);
    let w = mk(d); await wait(250); w.__autoAsk = true;
    w.eval(`quickStart('${med}')`); await wait(30);
    const put = (sel, v) => { const e = w.document.querySelector(sel); e.value = v; e.dispatchEvent(new w.Event('input')); };
    put('#syn-text', '쓰다 만 시놉시스, 거북이가 하늘을');
    put('#syn-keylines', '나는 난다');
    [...w.document.querySelectorAll('#syn-genres .chip input')].slice(1, 3).forEach(i => { i.checked = true; i.dispatchEvent(new w.Event('change')); });
    const aud = w.document.querySelector('#syn-audience'); aud.value = 'shojo'; aud.dispatchEvent(new w.Event('change'));
    if (OUT[ol]) put('#syn-outline', OUT[ol]);
    const want = { syn: w.eval('setting.synopsis'), kl: w.eval('setting.keyLines'), g: w.eval('setting.taste.genres.join()'), a: w.eval('setting.taste.audience'), m: w.eval('setting.medium') };
    await w.eval(`save(false)`); await wait(60);
    const first = w.eval('fileName'); w.close();
    w = mk(d); await wait(250); w.__autoAsk = true;
    await w.eval(`(async () => openDirHandle(await showDirectoryPicker(), ${JSON.stringify(first)}))()`); await wait(80);
    const got = { syn: w.eval('setting.synopsis'), kl: w.eval('setting.keyLines'), g: w.eval('setting.taste.genres.join()'), a: w.eval('setting.taste.audience'), m: w.eval('setting.medium') };
    ok(JSON.stringify(got) === JSON.stringify(want) && want.g.split(',').length === 2 && (!OUT[ol] || /1화/.test(w.eval('outlineText'))) && !w.document.querySelector('#prob-dlg').open,
      `${med} · 목차 ${ol}: 저장→열기 뒤 시놉시스·핵심 대사·장르·독자층·매체 그대로` + (JSON.stringify(got) === JSON.stringify(want) ? '' : ' ' + JSON.stringify(got)));
    w.close();
  }
  // 목차만 따로 저장(화 옮기기 등)해도 작품설정이 함께 써진다
  {
    const d = memDir('따로', { '작품설정.md': '---\nformat: ndc-setting\ntitle: 따로\n---\n', '_마스터.ndc': '---\nformat: ndc-master\nversion: 0.3\ntitle: 따로\n---\n\n## 1부\n\n### 1화 · a\n' });
    const w = mk(d); await wait(250); w.__autoAsk = true;
    await w.eval(`(async () => openDirHandle(await showDirectoryPicker(), ''))()`); await wait(50);
    const e = w.document.querySelector('#s-synopsis') || w.document.querySelector('#syn-text'); e.value = '목차만 저장해도 남는 시놉시스'; e.dispatchEvent(new w.Event('input'));
    await w.eval('saveMaster()');
    ok(/## 시놉시스\n목차만 저장해도 남는 시놉시스/.test(d._kids.get('작품설정.md').data), '목차(마스터)만 저장할 때도 작품설정에 시놉시스를 함께 씀');
    // 작품설정이 비어 열리면 이 컴퓨터 보관본에서 되살림
    d._kids.get('작품설정.md').data = '---\nformat: ndc-setting\ntitle: 따로\n---\n';
    await w.eval(`openDirHandle(dir, '')`); await wait(50);
    ok(w.eval('setting.synopsis') === '목차만 저장해도 남는 시놉시스' && w.eval('dirty') && w.document.querySelector('#prob-dlg').open && w.document.querySelector('#prob-h').textContent === '저장 안 된 시놉시스를 되살렸어요', '작품설정에 시놉시스가 빠져 열리면 보관본으로 되살리고 가운데 창으로 알림 (저장 안 함 표시)');
    ok(w.eval(`!!I18N.en['syn.back'] && !!I18N.en['syn.back.h']`), '알림 문구 한국어·영어 짝');
    w.close();
  }
  process.exit();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exit(1); });
