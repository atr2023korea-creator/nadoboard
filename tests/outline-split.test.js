// 2026-12-05 대표님: "다음단계 버튼을 저장하고 다음단계 로 바꿔서 저장도 같이되게. 그리고 시놉시스창을 반으로 잘라서 목차만들기 창으 하나더 만들자 …"
// 시놉시스(위 절반) → 캐릭터 시트 → 목차 만들기(아래 절반) → 쓰기, 단계마다 [저장하고 다음 단계: ○○]
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/?nohome', beforeParse(x) { x.Element.prototype.scrollIntoView = () => { }; x.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; x.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new x.Event('close')); }; } });
const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
const shown = el => { for (let e = el; e && e !== w.document.body; e = e.parentElement) { if (e.hidden || w.getComputedStyle(e).display === 'none') return false; } return true; };
(async () => {
  await wait(300);
  w.__autoAsk = true;
  run(`dirty = false; quickStart('novel')`); await wait(30);
  ok(run('curTab') === 'syn' && $('#pane-syn').classList.contains('part-a'), '새 작품: 시놉시스 탭(위 절반)');
  ok(shown($('#syn-text')) && shown($('#b-ai-chars').parentElement) && shown($('#syn-genres')) && shown($('#syn-audience')), '시놉시스 탭: 시놉시스·장르·독자층·AI 캐릭터 시트 초안');
  ok(!shown($('#syn-pace')) && !shown($('#syn-structure')) && !shown($('#syn-keylines')) && !shown($('#b-ai-outline')) && !shown($('#syn-outline')), '시놉시스 탭에는 전개 속도·구조·핵심 대사·목차가 없음');
  // 탭·목차 나무에서 목차 만들기 따로 열기
  const tab = $('#tab-outline');
  ok(tab && tab.textContent === '목차 만들기' && tab.dataset.tip.startsWith('목차 만들기\n') && $$('.tabs [role=tab]:not([hidden])').map(b => b.dataset.tab).slice(0, 4).join() === 'syn,chars,outline,dir', '위 탭: 시놉시스 · 캐릭터 시트 · 목차 만들기 · 쓰기 (말풍선)');
  const steps = $$('#rail-list .tr-step');
  ok(steps.length === 2 && steps.map(b => b.textContent).join('|') === '시놉시스|목차 만들기' && steps.every(b => b.dataset.tip), '왼쪽 목차 나무 맨 위: 시놉시스 · 목차 만들기 (말풍선)');
  steps[1].click(); await wait(30);
  ok(run('curTab') === 'outline' && $('#pane-syn').classList.contains('part-b') && $('#syn-dlg').open, '목차 나무 [목차 만들기] → 목차 만들기 탭');
  ok(shown($('#syn-pace')) && shown($('#syn-structure')) && shown($('#syn-keylines')) && shown($('#syn-modes')) && !shown($('#syn-text')) && !shown($('#syn-genres')) && !shown($('#syn-audience')) && !shown($('#b-ai-chars').parentElement) && !shown($('#b-syn-next')), '목차 만들기 탭: 전개 속도·이야기 구조·핵심 대사·목차, 시놉시스 칸은 없음');
  ok($('#b-outline-next').hidden, '목차가 없으면 [저장하고 다음 단계] 없음');
  run(`outlineText = ['## 1부', '', '### 1화 · 시작', '- 줄거리: 시작', ''].join(String.fromCharCode(10)); renderRail(); 1`);
  ok(!$('#b-outline-next').hidden && $('#b-outline-next').textContent === '저장하고 다음 단계: 소설 쓰기' && $('#b-outline-next').dataset.tip.startsWith('저장하고 다음 단계: 소설 쓰기\n'), '목차가 생기면 [저장하고 다음 단계: 소설 쓰기] (말풍선)');
  $('#tab-syn').click(); await wait(20);
  ok(run('curTab') === 'syn' && $('#syn-dlg').open, '위 탭 [시놉시스]로 돌아가기');

  // 저장하고 넘어가기: 저장 실패 → 가운데 창, 그대로 / 저장을 그만두면 그대로 / 저장되면 넘어감
  const saves = [];
  run(`canFolder = () => true; save = async () => { window.__saves.push(1); window.__saveMode === 'fail' ? (saveErr = '디스크가 가득 찼어요') : window.__saveMode === 'ok' ? (dirty = false, fileName = '거북이_1화.ndc') : 0; }; dirty = true; 1`);
  w.__saves = saves; w.__saveMode = 'fail';
  await run(`$('#b-syn-next').onclick()`);
  ok(saves.length === 1 && run('curTab') === 'syn' && $('#prob-dlg').open && /저장하지 못해서 다음 단계로 넘어가지 않았어요/.test($('#prob-h').textContent) && /디스크가 가득/.test($('#prob-why').textContent), '저장이 안 되면 넘어가지 않고 가운데 창으로 알림');
  $('#prob-close').click(); await wait(10);
  w.__saveMode = 'cancel'; await run(`$('#b-syn-next').onclick()`);
  ok(saves.length === 2 && run('curTab') === 'syn' && !$('#prob-dlg').open, '이름·폴더 고르기를 그만두면 그 자리에 그대로');
  w.__saveMode = 'ok'; await run(`$('#b-syn-next').onclick()`);
  ok(saves.length === 3 && run('curTab') === 'chars', '[저장하고 다음 단계: 캐릭터 시트] → 저장 뒤 캐릭터 시트');
  run(`dirty = true; 1`); await run(`$('#b-chars-next').onclick()`);
  ok(saves.length === 4 && run('curTab') === 'outline' && $('#syn-dlg').open, '[저장하고 다음 단계: 목차 만들기] → 저장 뒤 목차 만들기');
  run(`dirty = true; 1`); await run(`$('#b-outline-next').onclick()`); await wait(30);
  ok(saves.length === 5 && run('curTab') === 'conti' && run('novelMode()'), '[저장하고 다음 단계: 소설 쓰기] → 저장 뒤 소설 쓰는 화면');
  // 웹툰: 쓰기 단계 이름은 그 매체 탭 이름
  run(`setting.medium = 'webtoon'; medView = 'webtoon'; doc.scenes = [newScene()]; render(); applyStatic(); openOutline(); 1`); await wait(20);
  ok($('#b-outline-next').textContent === '저장하고 다음 단계: ' + $('#tab-dir').textContent, '웹툰: [저장하고 다음 단계: ' + $('#tab-dir').textContent + ']');
  ok(['btn.nextChars', 'btn.nextOutline', 'btn.nextWrite', 'tip.nextWrite', 'next.saveFailH', 'tab.outline', 'tip.tab.outline', 'outline.h', 'outline.desc', 'tip.tree.syn', 'tip.tree.outlineStep'].every(k => run(`!!I18N.ko['${k}'] && !!I18N.en['${k}']`)), '새 문구 한국어·영어 짝');
  process.exit();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exit(1); });
