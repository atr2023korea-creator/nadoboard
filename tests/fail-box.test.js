// 2026-12-05 점검(워드·포토샵은 저장 실패를 가운데 창으로 알림): 저장·복사·불러오기 실패가 몇 초 뒤 사라지는 작은 알림이라 못 보고 지나갈 수 있었다.
// → 가운데 창(failBox → showProblem). 대표님 규칙(12-01): 이상·안 되는 메시지는 화면 가운데 창.
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const mk = () => new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome', beforeParse(x) { x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; } }).window;
(async () => {
  const bad = ['toast.saveFail', 'toast.zipFail', 'toast.importFail', 'restore.readFail', 'draft.fail', 'share.fail', 'toast.copyFail'].filter(k => html.includes(`toast(t('${k}'`));
  ok(!bad.length, '실패 알림은 작은 알림(toast)으로 띄우지 않음' + (bad.length ? ': ' + bad.join(', ') : ''));
  const w = mk(); await wait(300);
  const $ = s => w.document.querySelector(s), run = s => w.eval(s);
  run('console.error = () => { }');
  // 실제 저장 실패: 폴더에 쓰다가 오류
  run(`canFolder = () => true; saveClash = async () => 'mine'; writePendingImgs = async () => { }; backupBeforeWrite = async () => { }; saveMaster = async () => { }; writeText = async () => { throw new Error('디스크 공간이 부족해요'); }; dir = { name: '작품' }; fileName = '작품_1화.ndc'; dirty = true`);
  await run('save(false)'); await wait(50);
  ok($('#prob-dlg').open && $('#prob-h').textContent === '저장하지 못했어요' && /디스크 공간이 부족해요/.test($('#prob-why').textContent), '저장 실패 → 가운데 창 (제목 + 까닭)');
  ok(run('dirty'), '저장 실패면 저장 안 한 상태 그대로');
  run(`$('#prob-close').click()`);
  run(`failBox(t('toast.copyFail'))`);
  ok($('#prob-dlg').open && $('#prob-h').textContent === '복사하지 못했어요' && $('#prob-why').textContent.includes('다시 한 번 해 보세요'), '까닭이 없는 실패는 "다시 해 보세요" 안내');
  run(`$('#prob-close').click(); prefs.lang = 'en'; failBox(t('toast.copyFail'))`);
  ok($('#prob-h').textContent === 'Could not copy' && /try once more/.test($('#prob-why').textContent), '영어판도 같음');
  process.exit();
})();
