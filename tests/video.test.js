// 나도 애니매틱 (video/): .ndc → 컷 시간표·자막·그림 고르기, 화면(모든 버튼 말풍선, 번역 짝, 작품 폴더 열기, 컷 넘기기, 자막 파일)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const A = require(path.join(ROOT, 'video', 'animatic-core.js'));
const SAMPLE = path.join(ROOT, 'samples', '나도웹툰');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

/* ---------- 핵심 ---------- */
const ep1 = A.parseNdc(fs.readFileSync(path.join(SAMPLE, '나도웹툰_1화.ndc'), 'utf8'));
ok(ep1.meta.episode === '1' && ep1.scenes.length === 2, '예시 1화: 머리말과 씬 2개');
const tl = A.buildTimeline(ep1);
ok(tl.cuts.map(c => c.id).join(',') === '1-1,1-2,1-3,2-1,2-2', '컷 5개를 순서대로');
ok(tl.cuts.every(c => c.dur >= 2.5) && Math.abs(tl.total - tl.cuts.reduce((s, c) => s + c.dur, 0)) < 1e-9, '컷 길이: 최소 2.5초, 합 = 전체');
ok(tl.cuts.every((c, i) => i === 0 || Math.abs(c.start - (tl.cuts[i - 1].start + tl.cuts[i - 1].dur)) < 1e-9), '컷이 빈틈없이 이어짐');
ok(tl.cuts[0].image.from === 'sketch' && tl.cuts[0].image.path === 'assets/1화_1-1_콘티.svg', '그림 없으면 콘티');
ok(tl.cuts[1].image.from === 'none', '콘티도 없으면 장면 글 카드');
ok(tl.cuts.every(c => c.subs.every(s => s.start >= c.start && s.end <= c.start + c.dur + 1e-9)), '자막은 자기 컷 안에서');
ok(tl.cuts[0].subs[0].kind === 'think' && tl.cuts[0].subs[1].kind === 'sfx', '대사 종류: 속마음·효과음');
ok(A.cutAt(tl, 0).id === '1-1' && A.cutAt(tl, tl.cuts[2].start + 0.01).id === '1-3' && A.cutAt(tl, 9999).id === '2-2', '시간 → 컷');

const pl = A.parseLine;
ok(pl('민수(외침): 야!').kind === 'shout' && pl('민수(외침): 야!').who === '민수', '외침');
ok(pl('나레이션: 첫 컷').kind === 'narr' && pl('Narration: hi').kind === 'narr', '나레이션 (한/영)');
ok(pl('SFX: click').kind === 'sfx' && pl('Minsu (thought): hmm').kind === 'think', '영어 대사 종류');
ok(pl('그냥 글').who === '' && pl('그냥 글').text === '그냥 글', '이름 없는 줄');
ok(A.subText(pl('민수(속마음): 음')) === '민수: (음)' && A.subText(pl('효과음: 딸깍')) === '*딸깍*', '자막 글자 꼴');

const custom = A.parseNdc(`---
format: ndc
version: 0.3
episode: 3
lang: ko
---

## 씬 1

### #1-1
#### 장면
바다
#### 연출 의도
- 길이: 4초
천천히 줌인
#### 대사
민수: 안녕

### #1-2
#### 연출 의도
고정 샷. 길이: 1.5초

### #1-3
#### 카메라
팬 왼쪽으로
#### 결과
- ![](assets/a.png)
- 채택: ![](assets/b.png)

### #1-4
#### Intent
Length: 2s, zoom out
`);
const ct = A.buildTimeline(custom);
ok(ct.cuts[0].dur === 4 && !ct.cuts[0].auto && ct.cuts[0].move === 'in', '연출 의도 "- 길이: 4초" + 줌인');
ok(ct.cuts[1].dur === 1.5 && ct.cuts[1].move === 'still', '줄 가운데 "길이: 1.5초"도 읽음, 고정 샷');
ok(ct.cuts[2].image.path === 'assets/b.png' && ct.cuts[2].image.from === 'adopted' && ct.cuts[2].move === 'left', '채택 그림 먼저, 카메라 칸의 팬 왼쪽');
ok(ct.cuts[3].dur === 2 && ct.cuts[3].move === 'out', '영어 Intent "Length: 2s", zoom out');
ok(A.parseNdc('---\nformat: ndc\n---\r\n'.replace(/\n/g, '\r\n') + '## 씬 1\r\n### #1-1\r\n#### 장면\r\n밤\r\n').scenes[0].cuts[0].f.scene === '밤', '윈도우 줄바꿈(CRLF)');

const srt = A.toSrt(tl);
ok(/^1\n00:00:00,\d{3} --> 00:00:0\d,\d{3}\n민수: \(나도\.\.\. 할 수 있을까\?\)\n/.test(srt), '자막 파일(.srt) 첫 줄');
ok((srt.match(/ --> /g) || []).length === 6, '자막 6개 (대사 줄 수)');
ok(A.srtTime(3725.5) === '01:02:05,500', '자막 시간 꼴');
ok(A.defaultAspect('short') === '9:16' && A.defaultAspect('anime') === '16:9' && A.defaultAspect(undefined) === '16:9', '숏폼은 세로 화면');
ok(A.listEpisodes(['b/x_10화.ndc', 'x_2화.ndc', '작품설정.md', '.nado-backup/x_1화.ndc', 'x_1화.ndc']).join() === 'x_1화.ndc,x_2화.ndc,b/x_10화.ndc', '화 목록: 번호 순, 백업 뺌');

/* ---------- 화면 ---------- */
const VDIR = path.join(ROOT, 'video');
const html = fs.readFileSync(path.join(VDIR, 'animatic.html'), 'utf8')
  .replace('<script src="animatic-core.js"></script>', () => '<script>' + fs.readFileSync(path.join(VDIR, 'animatic-core.js'), 'utf8') + '</script>');
const errors = [];
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/', beforeParse(win) { win.HTMLCanvasElement.prototype.getContext = () => null; } });
const w = dom.window;
w.URL.createObjectURL = () => 'blob:x';
w.URL.revokeObjectURL = () => {};
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.addEventListener('error', e => errors.push(e.message));
const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
const I18N = w.eval('I18N');
const saved = [];
w.HTMLAnchorElement.prototype.click = function () { saved.push(this.download); };

(async () => {
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));
  ok(!$('#start').hidden && $('#player').hidden, '처음에는 열기 화면');
  const ko = Object.keys(I18N.ko), en = Object.keys(I18N.en);
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length} / en ${en.length})`);
  const used = [...html.matchAll(/data-(?:i18n|tip-key)="([^"]+)"/g)].map(m => m[1]);
  ok(used.every(k => k in I18N.ko), '화면에서 쓰는 문구가 사전에 모두 있음');

  // 오류·안 됨 알림은 가운데 큰 창 (무엇이·왜·어떻게 + 버튼)
  const failKeys = [...new Set([...html.matchAll(/failBox\('([\w.]+)'/g)].map(m => m[1]))];
  ok(failKeys.length >= 4 && failKeys.every(k => ['title', 'why', 'fix'].every(p => I18N.ko[k + '.' + p] && I18N.en[k + '.' + p])), '큰 오류 창 문구: 제목·이유·해결 방법이 ko/en 모두 ' + failKeys.join(','));
  const failOpen = () => $('#fail').open && !!$('#fail-title').textContent && !!$('#fail-why').textContent && !!$('#fail-fix').textContent;
  const closeFail = () => { $('#fail-close').click(); return !$('#fail').open; };
  ok(await w.eval('folderPick')([]) === false && failOpen() && /작품 폴더를 열 수 없어요/.test($('#fail-title').textContent) && $('#fail-retry').textContent === '다른 폴더 고르기', '.ndc 없는 폴더: 가운데 큰 창 + 다른 폴더 고르기');
  ok(w.document.activeElement === $('#fail-retry') && $('#fail-close').dataset.tip && closeFail(), '큰 창 버튼에 포커스·말풍선, 닫기 누르면 닫힘');

  // 작품 폴더 열기 (폴더 고르기와 같은 모양: 맨 위 폴더 이름이 붙은 경로)
  const files = [];
  const walk = (d, pre) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p, pre + n + '/'); else { const f = new w.File([fs.readFileSync(p)], n); Object.defineProperty(f, 'webkitRelativePath', { value: pre + n }); files.push(f); } } };
  walk(SAMPLE, '나도웹툰/');
  const loaded = await w.eval('folderPick')(files);
  ok(loaded === true && $('#start').hidden && !$('#player').hidden, '작품 폴더 열기');
  ok($('#w-title').textContent === '나도 웹툰 작가' && $('#ep-sel').options.length === 2, '제목과 화 2개');
  ok($$('#tl button').length === 5 && $('#tl button').dataset.tip.startsWith('#1-1'), '시간표 막대에 컷 5개');
  ok($('#tl button.on') && $('#tl button.on').dataset.i === '0', '처음 컷 표시');

  const all = $$('button, select, input:not([type=file])');
  const noTip = all.filter(e => !e.dataset.tip || e.dataset.tip.split('\n').length < 2);
  ok(noTip.length === 0, '모든 버튼·메뉴에 말풍선(이름 + 사용법) ' + noTip.map(e => e.id || e.textContent).join(','));
  ok(!/\stitle="/.test(html), '브라우저 기본 title 툴팁 안 씀');
  ok(!/\p{Extended_Pictographic}|️|[▶⏮❚◀⏺]/u.test(html), '이모지·그림 글자 없음 (글자와 단색 선 아이콘만)');

  $$('#tl button')[2].click();
  ok($('#tl button.on').dataset.i === '2' && /^0:0[5-9]/.test($('#clock').textContent), '컷 누르면 그 컷으로');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  ok($('#tl button.on').dataset.i === '3', '→ 키로 다음 컷');
  w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
  ok($('#tl button.on').dataset.i === '0', 'Home 키로 처음');

  $('#b-srt').click();
  ok(saved[0] === '나도 웹툰 작가_1화_애니매틱.srt', '자막 파일 내보내기: ' + saved[0]);
  $('#b-export').click();
  ok(failOpen() && /영상을 내보낼 수 없어요/.test($('#fail-title').textContent) && /크롬|엣지/.test($('#fail-fix').textContent) && $('#fail-retry').hidden, '녹화를 못 하는 브라우저: 가운데 큰 창 (닫기만)');
  ok(closeFail(), '녹화 안 됨 창 닫기');
  // 비어 나온 영상 → 실패 큰 창 + 다시 하기
  w.HTMLCanvasElement.prototype.captureStream = () => ({});
  w.MediaRecorder = class { static isTypeSupported(m) { return /webm/.test(m); } constructor() { this.state = 'inactive'; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; this.onstop(); } };
  $('#b-export').click(); w.eval('stop(); finishRec()');
  ok(failOpen() && /영상을 만들지 못했어요/.test($('#fail-title').textContent) && $('#fail-retry').textContent === '다시 하기' && !saved.some(n => /\.webm$/.test(n)), '비어 나온 영상: 내려받지 않고 실패 큰 창 + 다시 하기');
  ok(closeFail(), '실패 창 닫기');
  delete w.MediaRecorder; delete w.HTMLCanvasElement.prototype.captureStream;
  ok(w.eval("badFiles.add('assets/깨진.png'); showBadFiles()") === true && /그림 1개를 열 수 없어요/.test($('#fail-title').textContent) && /깨진\.png/.test($('#fail-why').textContent) && closeFail(), '못 연 그림: 이름을 보여 주는 큰 창');

  $('#ep-sel').value = $('#ep-sel').options[1].value;
  $('#ep-sel').dispatchEvent(new w.Event('change'));
  await new Promise(r => setTimeout(r, 50));
  ok(/2화/.test($('#toast').textContent), '2화로 바꾸기');

  $('#b-prefs').click();
  $('#p-lang').value = 'en'; $('#p-lang').dispatchEvent(new w.Event('change'));
  ok($('#b-restart').textContent.includes('To start') && $('#b-open').dataset.tip.startsWith('Open work folder') && $('#ep-sel').options[0].textContent === 'Ep. 1', '영어로 바꾸기');
  $('#p-tips').checked = false; $('#p-tips').dispatchEvent(new w.Event('change'));
  ok(w.eval('prefs.tips') === false, '설정에서 말풍선 끄기');
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join('|'));
})().catch(e => { console.log('FAIL 실행 오류 ' + e.stack); process.exitCode = 1; });
