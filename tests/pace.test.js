// 2026-12-05 대표님 6번: 시놉시스 '이야기 구조' 앞에 전개 속도 + [깔끔한 마무리]
// "요즘은 빠른전개를 선호하기 때문에 빠른 초반과 깔끔한 마무리 같은 요즘 트렌드가 있어."
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/?nohome',
  beforeParse(w) { w.Element.prototype.scrollIntoView = () => { }; w.HTMLDialogElement.prototype.showModal = function () { this.open = true; }; w.HTMLDialogElement.prototype.close = function () { this.open = false; }; },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
(async () => {
  await new Promise(r => setTimeout(r, 300));
  run(`setting.medium = 'webtoon'; openSyn(false)`);
  const pace = $('#syn-pace'), row = pace.closest('.syn-row');
  ok(row.firstElementChild.contains(pace) && row.children[1].querySelector('#syn-structure'), '전개 속도는 이야기 구조 바로 앞');
  ok(pace.value === 'fast' && [...pace.options].map(o => o.value).join() === 'fast,steady,slow,wave,short', '기본은 빠른 전개, 다섯 가지 (웹툰엔 숏폼 호흡 없음)');
  ok([...pace.options].every(o => / — ./.test(o.textContent)) && pace.dataset.tip?.startsWith('전개 속도\n') && $('.syn-tidy').dataset.tip?.startsWith('깔끔한 마무리\n'), '고를 때 한 줄 설명 · 말풍선');
  ok($('#syn-tidy').checked, '[깔끔한 마무리] 기본 켜짐');
  run(`setting.medium = 'short'; openSyn(false)`);
  ok([...$('#syn-pace').options].some(o => o.value === 'shorts'), '영상 매체면 숏폼 호흡도 고를 수 있음');
  run(`setting.medium = 'webtoon'; openSyn(false)`);

  // 요청에 짧게 (철칙 3)
  run(`outlineText = ''; setting.synopsis = '거북이가 난다'`);
  const pt = run('paceText(false)');
  ok(/^\n## 전개 속도: 빠른 전개 \(사이다\)\n.*3화 안에 첫 큰 사건.*\n깔끔한 마무리: .*결말을 확정/s.test(pt) && pt.length < 400, '요청: 빠른 전개 지시 + 깔끔한 마무리 (' + pt.length + '자)');
  ok(/부마다 그 부에서 연 작은 떡밥/.test(run('paceText(true)')), '연재형이면 부 끝마다 정리');
  pace.value = 'slow'; pace.dispatchEvent(new w.Event('change'));
  $('#syn-tidy').checked = false; $('#syn-tidy').dispatchEvent(new w.Event('change'));
  ok(/## 전개 속도: 천천히 쌓기/.test(run('paceText()')) && !/깔끔한 마무리/.test(run('paceText()')), '고른 속도로, 끄면 마무리 지시 없음');
  ok(/\$\{paceText\(\)\}\$\{audienceText\(\)\}/.test(html) && /\$\{paceText\(serial\)\}\$\{audienceText\(\)\}/.test(html) && /\$\{paceText\(serial\)\}\$\{chars \?/.test(html) && /paceText\(\)\.trim\(\)/.test(html), 'AI 목차·다음 부·화 펼치기·소설 쓰기 요청에 붙음');
  ok(!/전개 속도/.test(run(`prefs.promptOff = { structure: true }; trimPrompt('a\\n## 전개 속도: 빠른\\n지시\\n## 장르 지식\\nb')`)), '요청 다듬기에서 이야기 구조를 끄면 전개 속도도 빠짐');
  run(`prefs.promptOff = {}`);

  // 작품설정 ## 스타일 한 줄, 두 언어로 읽기
  run(`setting.taste.genres = ['romance']`);
  const md = run('serializeSetting()');
  ok(/\n- 전개 속도: 천천히 쌓기 \(슬로우번\)\n/.test(md), '저장: - 전개 속도: 천천히 쌓기 (마무리 끄면 붙지 않음)');
  pace.value = 'fast'; pace.dispatchEvent(new w.Event('change')); $('#syn-tidy').checked = true; $('#syn-tidy').dispatchEvent(new w.Event('change'));
  ok(/\n- 전개 속도: 빠른 전개 \(사이다\) · 깔끔한 마무리\n/.test(run('serializeSetting()')), '저장: - 전개 속도: 빠른 전개 (사이다) · 깔끔한 마무리');
  const rd = s => run(`(() => { const x = parseSetting(${JSON.stringify(s)}); return x.setting.taste.pace + '/' + x.setting.taste.tidy; })()`);
  ok(rd('---\nformat: ndc-setting\ntitle: a\n---\n\n## 스타일\n- 전개 속도: 완급 조절 · 깔끔한 마무리\n') === 'wave/', '읽기: 한국어');
  ok(rd('---\nformat: ndc-setting\ntitle: a\n---\n\n## Style\n- Pace: Balanced\n') === 'steady/off', '읽기: 영어 (마무리 없으면 끔)');

  // 스킬 (원본은 PACES 하나, build-skill 이 genres.md 로)
  const g = fs.readFileSync(path.join(root, 'skills/nadoconti/references/pace.md'), 'utf8') + fs.readFileSync(path.join(root, 'skills/nadoconti/references/genres.md'), 'utf8');
  ok(/## 전개 속도/.test(g) && /### 빠른 전개 \(사이다\) \(fast\)/.test(g) && /### 깔끔한 마무리 \(tidy\)/.test(g), '스킬 genres.md 에 전개 속도 절');
  ok(/전개 속도/.test(fs.readFileSync(path.join(root, 'skills/nadoconti/references/tree-method.md'), 'utf8')) && /- 전개 속도:/.test(fs.readFileSync(path.join(root, 'NDC-SPEC.md'), 'utf8')), '트리 방식 문서·NDC-SPEC 에 반영');
  ok(['syn.pace', 'tip.syn.pace', 'syn.tidy', 'tip.syn.tidy'].every(k => run(`!!I18N.ko['${k}'] && !!I18N.en['${k}']`)) && run(`Object.values(PACES).every(p => p.name.en && p.tip.en)`), '한국어·영어 짝');
  process.exit();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exit(1); });
