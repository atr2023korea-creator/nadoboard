// 클라우드 받기와 저장 안 한 고침: 실제 고친 게 없으면 다시 열기, 안 고친 파일은 받은 판으로, 둘 다 고치면 묻기,
// 저장 전 연 뒤 바뀐 파일 덮기 전에 묻기, [지금 동기화]는 먼저 저장, 자동 동기화 상태에 '저장 안 한 고침' 알림
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const NDC = s => ['---', 'format: ndc', 'version: 0.3', 'title: 나도', 'episode: 1', '---', '', '## 씬 1', '', '### #1-1', '#### 장면', s].join('\n');
const SET = sheets => ['---', 'format: ndc-setting', 'title: 나도', '---', '', '## 시놉시스', '민수가 웹툰 작가가 된다', '', '## 캐릭터', '', '### 강하루', '- 외모: 단발', ...sheets.map(n => `- 시트: ![](assets/${n}.png)`), ''].join('\n');
function memDir(name, files) {
  const subs = {};
  const fileH = n => ({ kind: 'file', name: n, getFile: async () => new File([files[n]], n), createWritable: async () => { let buf = ''; return { write: async d => { buf += typeof d === 'string' ? d : (d && d.text ? await d.text() : ''); }, close: async () => { files[n] = buf; } }; } });
  return {
    kind: 'directory', name, files,
    async *entries() { for (const n of Object.keys(files)) yield [n, fileH(n)]; for (const n of Object.keys(subs)) yield [n, subs[n]]; },
    getFileHandle: async (n, o) => { if (!(n in files)) { if (o?.create) files[n] = ''; else throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); } return fileH(n); },
    getDirectoryHandle: async (n, o) => { if (!subs[n]) { if (!o?.create) throw Object.assign(new Error('nf'), { name: 'NotFoundError' }); subs[n] = memDir(n, {}); } return subs[n]; },
    removeEntry: async n => { delete files[n]; }, subs,
  };
}
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(w) { w.File = File; w.Blob = Blob; w.showDirectoryPicker = async () => w.__d; } });
  const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
  w.Element.prototype.scrollIntoView = () => { }; w.URL.createObjectURL = () => 'blob:x';
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(200); w.__autoAsk = true;
  const files = { '나도_1화.ndc': NDC('옛 장면'), '작품설정.md': SET([]) };
  w.__d = memDir('나도', files);
  await run(`openDirHandle(__d, '나도_1화.ndc')`); await wait();
  // 가짜 클라우드: 받기 = 디스크 파일을 바꿔 둠
  run(`nado.token = 't'; const o = cloudStore(); o.on = true; cloudScope(o).works = { [folderKey()]: 'w1' }; cloudKeep(o);
    NadoCloud.createClient = () => ({ overview: async () => ({ works: [] }) });
    NadoCloud.syncWork = async () => window.__next();`);
  const pull = (patch) => { w.__next = () => { Object.assign(files, patch); return { rev: 2, pushed: 0, pulled: Object.keys(patch).length, removed: 0, conflicts: [] }; }; };

  // 0. 캐릭터 시트 탭만 열어도 dirty 가 켜지지 않음
  run(`showTab('chars'); showTab('setting'); showTab('conti')`); await wait();
  ok(!run('dirty'), '탭만 여닫으면 dirty 가 켜지지 않음');
  // 1. dirty 인데 실제로 고친 게 없음 → 받은 판을 그냥 다시 연다 (태블릿에서 본 일)
  run('dirty = true');
  pull({ '작품설정.md': SET(['a', 'b']) });
  await run('cloudSync(false)'); await wait(80);
  ok(!run('dirty') && run('setting.characters[0].sheets.length') === 2, '실제 고친 게 없으면 받은 작품설정(시트 2개)을 바로 화면에');
  // 2. 이 화를 고치는 중 + 다른 기기에서 작품설정이 바뀜 → 작품설정만 받은 판으로, 내 고침은 그대로
  run(`doc.scenes[0].cuts[0].scene = '내가 고친 장면'; touch()`);
  pull({ '작품설정.md': SET(['a', 'b', 'c']) });
  await run('cloudSync(false)'); await wait(80);
  ok(run('dirty') && run('doc.scenes[0].cuts[0].scene') === '내가 고친 장면' && run('setting.characters[0].sheets.length') === 3 && !$('#prob-dlg').open, '안 고친 작품설정은 받은 판(시트 3개), 고치던 화는 그대로');
  // 3. 저장: 작품설정을 옛 판으로 덮지 않음 (받은 시트 3개가 남음)
  await run('save(false)'); await wait(80);
  ok(files['나도_1화.ndc'].includes('내가 고친 장면') && (files['작품설정.md'].match(/assets\//g) || []).length === 3 && !run('dirty'), '저장해도 받은 작품설정을 덮지 않음, 내 화는 저장');
  // 4. 둘 다 고침: 같은 화를 다른 기기에서도 바꿈 → 가운데 창으로 묻기
  run(`doc.scenes[0].cuts[0].scene = '또 고침'; touch()`);
  pull({ '나도_1화.ndc': NDC('다른 기기 장면') });
  const cs = run('cloudSync(false)'); await wait(80);
  ok($('#prob-dlg').open && $('#prob-h').textContent === '다른 기기에서도 같은 파일이 바뀌었어요' && $('#prob-why').textContent.includes('나도_1화.ndc') && $('#prob-retry').textContent === '받은 것 열기' && run('doc.scenes[0].cuts[0].scene') === '또 고침', '둘 다 바뀌면 가운데 창 ([받은 것 열기] / 닫기)');
  $('#prob-close').click(); await cs;
  // 5. 그대로 저장하려 하면: 연 뒤 바뀐 파일 → [내 것으로 저장] / [받은 것 열기]
  const sp = run('save(false)'); await wait(80);
  ok($('#prob-dlg').open && $('#prob-h').textContent === '연 뒤에 다른 기기에서 바뀐 파일이 있어요' && [...$('#prob-acts').children].map(b => b.textContent).join('|') === '내 것으로 저장|받은 것 열기' && files['나도_1화.ndc'].includes('다른 기기 장면'), '저장 전에 묻고, 아직 덮지 않음');
  [...$('#prob-acts').children].find(b => b.textContent === '받은 것 열기').click(); await sp; await wait(80);
  ok(run('doc.scenes[0].cuts[0].scene') === '다른 기기 장면' && !run('dirty'), '[받은 것 열기] → 받은 판을 다시 엶');
  // 6. [지금 동기화]: 저장 안 한 고침이 있으면 먼저 저장해서 올림
  run(`doc.scenes[0].cuts[0].scene = '동기화 전에 고침'; touch()`);
  let saw = ''; w.__next = () => { saw = files['나도_1화.ndc']; return { rev: 3, pushed: 1, pulled: 0, removed: 0, conflicts: [] }; };
  const r = await run('cloudSync(true)'); await wait();
  ok(saw.includes('동기화 전에 고침') && r?.pushed === 1 && !run('dirty'), '[지금 동기화] → 먼저 저장, 내 고침이 올라감');
  // 7. 자동 동기화 상태: 저장 안 한 고침은 아직 안 올라감 (말풍선)
  run(`doc.scenes[0].cuts[0].scene = '자동'; touch(); setCloud('ok')`);
  ok($('#cloud-st').dataset.tip.includes('저장 안 한 고침은 아직 올라가지 않았어요') && $('#cloud-st').classList.contains('dirty'), "자동 동기화 상태에 '저장 안 한 고침은 아직 안 올라감'");
  const re = /^(cloud\.(pulledMerged|dirtyNote|clash)|save\.clash|btn\.(saveMine|openTheirs)|tip\.(saveMine|openTheirs))/;
  const ko = Object.keys(run('I18N.ko')).filter(k => re.test(k)), en = Object.keys(run('I18N.en')).filter(k => re.test(k));
  ok(ko.length === 10 && ko.join() === en.join(), '번역 짝');
  setTimeout(() => process.exit(), 50);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
