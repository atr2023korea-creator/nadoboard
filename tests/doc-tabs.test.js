// 문서 탭 + AI 작업 현황 (2026-12-03 대표님: "한가지 창에 여러개의 탭으로 다른 일들을 동시에", "미리보기 창에 AI가 뭘하는지, 몇퍼센트, 얼마나 걸릴지")
// 첫 탭 = 이 페이지, 새 탭 = 같은 편집기를 iframe 으로. 탭마다 작품·dirty·AI 가 따로이고, 탭 줄·AI 작업 줄은 모든 탭이 함께 본다
const { JSDOM, ResourceLoader } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
// iframe 이 같은 편집기를 받도록 (그 밖의 파일은 받지 않음)
class Loader extends ResourceLoader { fetch(url, o) { if (/nadoboard\.html/.test(url)) return Promise.resolve(Buffer.from(html)); return null; } }
const patch = w => {
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
};
const dom = new JSDOM(html, { runScripts: 'dangerously', resources: new Loader(), pretendToBeVisual: true, url: 'https://nadotool.com/app/nadoboard.html', beforeParse: patch });
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
const until = async (f, ms = 15000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (f()) return true; } catch { } await wait(100); } return false; };
(async () => {
  await wait(300);
  const bar = $('#doc-tabs');
  ok(!bar.hidden && bar.querySelectorAll('.doc-tab').length === 1 && bar.querySelector('.dt-add'), '가운데 칸 맨 위 탭 줄: 지금 작품 탭 1개 + [+]');
  ok([...bar.querySelectorAll('button')].every(b => (b.dataset.tip || '').includes('\n')) && $('.dt-add').dataset.tip.startsWith('새 탭 (Ctrl+T)\n'), '탭 줄 버튼마다 말풍선 (이름 + 사용법)');
  ok(!$('#b-newtab').hidden && $('#b-newtab').dataset.tipKey === 'tip.m.newTab', '파일 메뉴 [새 탭]');
  // AI 작업 현황: 이 탭
  ok($('#ai-jobs').hidden, 'AI 일이 없으면 AI 작업 줄은 숨김');
  run(`window.__pr0 = aiProgress(null, { kind: 'claude:novel', label: 'AI 이 화 쓰기', est: 60000 })`);
  await wait(300);
  const jobs = $('#ai-jobs');
  ok(!jobs.hidden && jobs.querySelector('.ai-jobs-h').textContent === 'AI 작업 1개' && jobs.querySelector('.ai-job-t').textContent === 'AI 이 화 쓰기' && /^\d+% · 진행 중 · 약 \d+초 남음$/.test(jobs.querySelector('.ai-job-s').textContent), '미리보기 칸 맨 위: 무엇을 하는지 · 몇 % · 남은 시간');
  ok(bar.querySelector('.dt-go').classList.contains('ai-run') && bar.querySelector('.dt-go').dataset.tip.includes('AI 작업 1개 진행 중'), '탭 머리에도 그 탭의 AI 진행');
  run('__pr0.step(1, 3, "AI 작품 전체 · 2화 쓰는 중")'); await wait(300);
  ok(jobs.querySelector('.ai-job-t').textContent === 'AI 작품 전체 · 2화 쓰는 중' && jobs.querySelector('.ai-job-s').textContent.includes('1/3개 끝남'), '여러 단계 일: 지금 하는 단계 이름 + 몇 개 끝남');
  run('__pr0.done()'); await wait(900);
  ok(jobs.hidden, '끝나면 AI 작업 줄이 사라짐');
  // 새 탭
  $('.dt-add').click();
  const frame = $('#doc-frames iframe');
  ok(frame && !frame.hidden && run('__nadoHub.active') === 1, '[+] → 새 탭(iframe)이 앞에');
  ok(await until(() => frame.contentWindow.__dtOk), '새 탭에 편집기가 따로 뜸');
  const fw = frame.contentWindow, f$ = s => fw.document.querySelector(s);
  patch(fw);
  ok(!f$('#home').hidden && f$('#home-tabs').querySelectorAll('.doc-tab').length === 2 && !f$('#home-tabs').hidden && f$('#doc-tabs').querySelectorAll('.doc-tab').length === 2 && f$('#doc-tabs .doc-tab.on .dt-go').dataset.dtId === '1', '새 탭은 홈 화면, 홈 화면 맨 위에도 탭 줄 (두 탭, 새 탭이 켜짐)');
  ok($('header').inert && $('.layout').inert && w.document.body.classList.contains('doc-away'), '첫 탭 화면은 뒤로 (누르거나 Tab으로 갈 수 없음)');
  // 탭마다 작품이 따로
  fw.eval(`closeHome(); doc.title = '두 번째 작품'; render(); touch();`); await wait(100);
  ok(run('doc.title') !== '두 번째 작품' && run('__nadoHub.slots[1].name').startsWith('두 번째 작품') && run('__nadoHub.slots[1].dirty'), '새 탭의 작품은 첫 탭과 따로 (이름·저장 상태가 탭 줄에)');
  ok($('#doc-tabs').querySelectorAll('.doc-tab')[1].querySelector('.dt-dirty') && w.document.title.startsWith('● 나도보드'), '저장 안 한 탭은 이름 뒤 * 표시, 창 제목은 프로그램 이름·판 번호 (앞 탭이 저장 안 했으면 ●)');
  run(`window.nadoDesktop = Object.assign(window.nadoDesktop || {}, { version: '1.0.2 (12)' }); updateTitle()`);
  ok(w.document.title === '나도보드 1.0.2' || w.document.title === '● 나도보드 1.0.2', '창 제목 = 나도보드 + 판 번호 (태블릿 빌드 번호는 뺌): ' + w.document.title);
  ok(run('nadoIsDirty()'), '데스크톱 닫기: 어느 탭이든 저장 안 했으면 알려 줌');
  // 다른 탭의 AI 일도 보인다
  fw.eval(`window.__pr1 = aiProgress(null, { kind: 'claude:novel', label: 'AI 다음 화 쓰기', est: 60000 })`); await wait(400);
  run('dtShow(0)'); await wait(300);
  const row = $('#ai-jobs button.ai-job');
  ok(!$('#ai-jobs').hidden && row && row.querySelector('small').textContent.startsWith('두 번째 작품') && row.dataset.tip.includes('누르면 그 탭으로'), '첫 탭 미리보기에 다른 탭의 AI 일도 (탭 이름과 함께, 누르면 그 탭으로)');
  ok(!w.document.body.classList.contains('doc-away') && frame.hidden && !$('header').inert, '첫 탭으로 돌아오면 첫 탭 화면이 앞에');
  row.click(); await wait(50);
  ok(run('__nadoHub.active') === 1 && !frame.hidden, 'AI 작업 줄을 누르면 그 탭으로');
  // 닫기: AI 진행 중이면 묻고, 저장 안 했으면 묻는다
  fw.__autoAsk = false;
  await w.eval('dtClose(1)');
  ok(run('__nadoHub.slots.length') === 2, 'AI 진행 중 → 묻고, [취소]면 안 닫힘');
  fw.eval('__pr1.done()'); await wait(900);
  await w.eval('dtClose(1)');
  ok(run('__nadoHub.slots.length') === 2, '저장 안 함 → [저장하고 닫기]·[저장 안 하고 닫기] 둘 다 취소면 안 닫힘');
  fw.eval('dirty = false; updateTitle()');
  await w.eval('dtClose(1)');
  ok(run('__nadoHub.slots.length') === 1 && !$('#doc-frames iframe') && run('__nadoHub.active') === 0 && !$('header').inert, '저장된 탭은 바로 닫힘 → 첫 탭으로');
  // 첫 탭 닫기: 비우고 숨김 → 남은 탭이 없으면 빈 홈
  w.__autoAsk = true;
  run(`doc.title = '첫 작품'; dirty = false; updateTitle()`);
  await w.eval('dtClose(0)');
  ok(!$('#home').hidden && run('doc.title') === '' && run('__nadoHub.slots[0].free') === false, '마지막 탭을 닫으면 빈 홈 화면');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  w.close();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
