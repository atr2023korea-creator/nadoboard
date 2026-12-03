// 나도컷 웹소설: 게시 도구(소설 화 → 메모 빼기·글자 수·첫 문장), 웹툰관 앱의 [웹툰][웹소설] 탭, 글 읽기 화면(설정·이어 읽기·듣기), 첫 화면·묶기
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const WT = path.join(ROOT, 'webtoon');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 60) => new Promise(r => setTimeout(r, ms));

// 1. 게시 도구 (임시 폴더에서)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nadonv-'));
fs.cpSync(WT, path.join(tmp, 'webtoon'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'ndc-master.js'), path.join(tmp, 'ndc-master.js'));
const pub = require(path.join(tmp, 'webtoon', 'publish.js'));
const src = path.join(tmp, '나도소설');
fs.mkdirSync(src);
fs.writeFileSync(path.join(src, '작품설정.md'), '---\nformat: ndc-setting\ntitle: 나도 소설\nmedium: novel\n---\n\n## 시놉시스\n새벽마다 글을 쓰는 민수.\n');
fs.writeFileSync(path.join(src, '_마스터.ndc'), '---\nformat: ndc-master\ntitle: 나도 소설\n---\n\n## 1부\n\n### 1화 · 첫 문장\n- 요약: 시작\n\n### 2화 · 둘째 밤\n- 요약: 계속\n');
const EP1 = '---\nformat: ndc\nversion: 0.4\ntitle: 나도 소설\nepisode: 1\nauthor: 나도\n---\n\n<!-- 나도콘티 소설 -->\n\n불 꺼진 방에 모니터 불빛만 남아 있었다.\n"나도… 할 수 있을까?"\n### 메모\n비밀: 팀장이 범인\n\n## 장면 2 · 회사\n\\# 해시 문단\n팀장이 섰다.\n';
fs.writeFileSync(path.join(src, '나도소설_1화.ndc'), EP1);
fs.writeFileSync(path.join(src, '나도소설_2화.ndc'), '---\nformat: ndc\nversion: 0.4\ntitle: 나도 소설\nepisode: 2\n---\n\n둘째 밤.\n');
const wk = pub.publish(src, 'nado-novel', { days: '수' });
const out = path.join(tmp, 'webtoon', 'works', 'nado-novel');
const ep1 = fs.readFileSync(path.join(out, '1.js'), 'utf8');
ok(wk.medium === 'novel' && wk.episodes[0].title === '첫 문장' && wk.episodes.length === 2, '소설 작품 게시: medium novel, 마스터의 화 제목');
ok(!ep1.includes('팀장이 범인') && !ep1.includes('### 메모') && ep1.includes('팀장이 섰다'), '작가 메모(### 메모)는 독자에게 안 나감');
ok(wk.episodes[0].chars === ('불 꺼진 방에 모니터 불빛만 남아 있었다.' + '"나도… 할 수 있을까?"' + '# 해시 문단' + '팀장이 섰다.').length && wk.episodes[0].first === '불 꺼진 방에 모니터 불빛만 남아 있었다.', '회차 목록용 글자 수·첫 문장: ' + JSON.stringify(wk.episodes[0]));
ok(!wk.episodes[0].thumb && fs.readdirSync(path.join(out, 'assets')).length === 0, '소설은 썸네일·그림 없음');
const w19 = pub.publish(src, 'nado-novel-19', { rating: '19' });
ok(w19.rating === '19' && !fs.readFileSync(path.join(tmp, 'webtoon', 'works', 'catalog.js'), 'utf8').includes('nado-novel-19'), '19세 웹소설도 독자 목록에서 빠짐 (웹툰과 같은 규칙)');
const work = JSON.parse(fs.readFileSync(path.join(out, 'work.json'), 'utf8'));
// 매체 판 (NDC-SPEC 5절): 한 폴더에 웹툰 화 + 소설 판 꼬리 파일 + 영상 판 → 웹툰 작품과 웹소설 작품(<id>-novel)을 따로 게시
{
  const mix = path.join(tmp, '거북이날다');
  fs.mkdirSync(mix);
  fs.writeFileSync(path.join(mix, '작품설정.md'), '---\nformat: ndc-setting\ntitle: 거북이날다\n---\n');
  fs.writeFileSync(path.join(mix, '_마스터.ndc'), '---\nformat: ndc-master\ntitle: 거북이날다\n---\n\n## 1부\n\n### 1화 · 날다\n- 파일: 거북이날다_2화.ndc\n\n### 2화 · 높다\n- 파일: 거북이날다_1화.ndc\n');
  const toonEp = n => `---\nformat: ndc\ntitle: 거북이날다\nepisode: ${n}\n---\n\n## 씬 1\n\n### #1-1\n#### 장면\n${n}번 파일 하늘.\n`;
  fs.writeFileSync(path.join(mix, '거북이날다_1화.ndc'), toonEp(1));
  fs.writeFileSync(path.join(mix, '거북이날다_2화.ndc'), toonEp(2));
  fs.writeFileSync(path.join(mix, '거북이날다_2화_소설.ndc'), '---\nformat: ndc\nversion: 0.4\ntitle: 거북이날다\nmedium: novel\n---\n\n거북이가 처음 날아올랐다.\n### 메모\n비밀\n');
  fs.writeFileSync(path.join(mix, '거북이날다_1화_novel.ndc'), '---\nformat: ndc\ntitle: 거북이날다\nmedium: novel\n---\n\nHigher still.\n');
  fs.writeFileSync(path.join(mix, '거북이날다_1화_영상.ndc'), '---\nformat: ndc\ntitle: 거북이날다\nmedium: video\n---\n\n## 씬 1\n\n### #1-1\n#### 장면\n영상 샷.\n');
  const tw = pub.publish(mix, 'turtle');
  const nv = JSON.parse(fs.readFileSync(path.join(tmp, 'webtoon', 'works', 'turtle-novel', 'work.json'), 'utf8'));
  ok(!tw.medium && tw.episodes.length === 2 && tw.pair === 'turtle-novel' && nv.medium === 'novel' && nv.pair === 'turtle', '판 파일: 웹툰 작품 + 웹소설 작품(turtle-novel), 서로 가리킴');
  const n1 = fs.readFileSync(path.join(tmp, 'webtoon', 'works', 'turtle-novel', '1.js'), 'utf8'), t1 = fs.readFileSync(path.join(tmp, 'webtoon', 'works', 'turtle', '1.js'), 'utf8');
  ok(n1.includes('거북이가 처음 날아올랐다') && !n1.includes('비밀') && t1.includes('2번 파일 하늘'), '판의 화 번호도 마스터 차례 (웹툰 판 이름으로 찾음), 메모는 빠짐');
  ok(nv.episodes.map(e => e.n + e.title).join() === '1날다,2높다' && fs.readFileSync(path.join(tmp, 'webtoon', 'works', 'turtle-novel', '2.js'), 'utf8').includes('Higher still'), '영어 꼬리(_novel)도 읽음');
  ok(!fs.readFileSync(path.join(tmp, 'webtoon', 'works', 'turtle', '1.js'), 'utf8').includes('영상 샷') && !fs.existsSync(path.join(tmp, 'webtoon', 'works', 'turtle-video')), '영상 판은 웹툰관에 안 올림');
  ok(pub.tailOf('a_1화_소설.ndc') === 'novel' && pub.tailOf('a_1화_video.ndc') === 'video' && pub.tailOf('a_1화.ndc') === '' && pub.baseOf('a_1화_novel.ndc') === 'a_1화.ndc', '꼬리 읽기 (한/영)');
}
fs.rmSync(tmp, { recursive: true, force: true });

// 2. 앱: 한 파일판 방식(NADO_PRE)으로 목록·화를 넣어 연다
const toon = { id: 'toon', title: '거북이날다', author: '나도', episodes: [{ n: 1, title: '날다' }], days: ['wed'] };
const html = fs.readFileSync(path.join(WT, 'index.html'), 'utf8');
const errors = [], spoken = [];
const dom = new JSDOM(html, {
  url: 'http://localhost/webtoon/index.html', runScripts: 'dangerously', pretendToBeVisual: true,
  beforeParse(w) {
    w.NADO_PRE = { catalog: { v: 1, works: [toon, work] }, eps: { 'nado-novel/1': ep1.replace(/^NADO_EP\([^,]+,\d+,/, '').replace(/\);\s*$/, '') }, assets: {} };
    w.NADO_PRE.eps['nado-novel/1'] = JSON.parse(w.NADO_PRE.eps['nado-novel/1']);
    w.NADO_PRE.eps['toon/1'] = '---\nformat: ndc\n---\n## 씬 1\n### #1-1\n#### 장면\n하늘.\n';
    w.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
    w.scrollTo = () => {}; w.scrollBy = () => {};
    w.Element.prototype.scrollIntoView = () => {};
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.CSS = { escape: s => s.replace(/["\\]/g, '\\$&') };
    w.SpeechSynthesisUtterance = function (text) { this.text = text; };
    w.speechSynthesis = { getVoices: () => [], cancel() {}, speak(u) { spoken.push(u); } };
  },
});
const w = dom.window, d = w.document;
w.addEventListener('error', e => errors.push(e.message));
const $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
const go = async h => { w.location.hash = h; await wait(150); };

setTimeout(async () => {
  await wait(200);
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));
  ok($$('.kinds button').map(b => b.textContent).join(',') === '웹툰,웹소설,영상' && $$('.kinds button').every(b => b.dataset.tip), '홈에 [웹툰][웹소설][영상] (말풍선)');
  ok($$('.works .wcard b').map(b => b.textContent).includes('거북이날다') && !$$('.wcard b').map(b => b.textContent).includes('나도 소설'), '웹툰 탭에는 웹툰만');
  $$('.kinds button')[1].click(); await wait(50);
  ok($$('.wcard b').map(b => b.textContent).join() === '나도 소설' && $('.kinds button[aria-selected=true]').textContent === '웹소설', '웹소설 탭에는 웹소설만');
  await go('#webtoon'); await go('#novel');
  ok($('.kinds button[aria-selected=true]').textContent === '웹소설', '주소 #novel = 웹소설 탭 (nadocut.com/novel/ 이 여기로)');
  // 작품 화면
  await go('#nado-novel');
  ok($('.whead .by').textContent === '글 나도', '작가 표기: 글');
  ok($$('.eplist small')[0].textContent.includes('자') && $('.eplist small.first').textContent.startsWith('불 꺼진 방'), '회차 목록: 글자 수·첫 문장');
  // 읽기 화면
  await go('#nado-novel--1');
  ok(d.body.classList.contains('ntext-on') && $$('.ntext p').length === 4, '글 읽기 화면 (문단 4개)');
  ok($('.ntext').textContent.includes('# 해시 문단') && !$('.ntext').textContent.includes('팀장이 범인'), '줄 보호 문자 지움, 메모 안 보임');
  ok($$('.ntext .div').length === 1, '## 장면 = 가운데 나눔표');
  ok($('#b-text')?.dataset.tip && $('#b-tts')?.dataset.tip && $('#b-auto'), '글 읽기 설정(Aa)·듣기·자동 스크롤 버튼');
  $('#b-text').click();
  ok($('#dlg-text').open && $$('#dlg-text select').every(s => s.dataset.tip) && $$('#dlg-text button').every(b => b.dataset.tip), '글 읽기 설정 창 (말풍선)');
  const pick = (id, v) => { const s = $('#' + id); s.value = v; s.dispatchEvent(new w.Event('change')); };
  pick('x-size', '5'); pick('x-paper', 'sepia'); pick('x-font', 'serif'); pick('x-line', '3');
  ok($('.ntext').style.getPropertyValue('--nt-fs') === '21px' && d.body.dataset.paper === 'sepia' && $('.ntext').classList.contains('serif') && $('.ntext').style.getPropertyValue('--nt-lh') === '2.2', '글자 크기·배경·글꼴·줄 간격 바로 적용');
  const st = JSON.parse(w.localStorage.getItem('nadowebtoon'));
  ok(st.set.text.size === 5 && st.set.text.paper === 'sepia', '이 기기에 기억');
  $('#b-text-reset').click();
  ok(JSON.parse(w.localStorage.getItem('nadowebtoon')).set.text.size === 3, '처음대로');
  $('#b-text-close').click();
  // 듣기
  $('#b-tts').click();
  ok(spoken.length === 1 && spoken[0].text === '불 꺼진 방에 모니터 불빛만 남아 있었다.' && spoken[0].lang === 'ko-KR' && $('.ntext p.speak'), '듣기: 첫 문단부터 한국어 목소리, 읽는 문단 표시');
  spoken[0].onend();
  ok(spoken.length === 2 && $$('.ntext p')[1].classList.contains('speak'), '다음 문단으로 이어 읽기');
  $('#b-tts').click();
  ok(!d.body.classList.contains('tts-on') && !$('.ntext p.speak'), '다시 누르면 멈춤');
  // 이어 읽기 위치(문단 번호) 기억 → 다른 화면에 갔다 와도
  w.eval(`store.npos['nado-novel/1'] = 2; save();`);
  await go('#nado-novel'); await go('#nado-novel--1');
  ok(JSON.parse(w.localStorage.getItem('nadowebtoon')).npos['nado-novel/1'] === 2 && d.body.classList.contains('ntext-on'), '문단 번호로 이어 읽기 위치 기억');
  // 웹툰은 그대로
  await go('#toon--1');
  ok(!d.body.classList.contains('ntext-on') && !$('#b-text') && !$('#b-tts') && $$('.cut.panel').length === 1, '웹툰 화는 지금 그대로 (글 읽기 버튼 없음)');
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join('|'));
  // 번역 짝
  const I = w.eval('I18N'), ko = Object.keys(I.ko), en = Object.keys(I.en);
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);

  // 3. 첫 화면·묶기
  const home = fs.readFileSync(path.join(ROOT, 'nadocut', 'index.html'), 'utf8');
  ok(home.includes("id: 'novel', open: 'webtoon/#novel'") && home.includes("'hall.novel.open': '소설관 열기 ›'") && home.includes("'hall.novel.open': 'Open novels ›'") && home.includes("'tip.hall.open'"), '나도컷 첫 화면 소설관에 [소설관 열기] (한/영·말풍선)');
  const b = require(path.join(ROOT, 'nadocut', 'build.js'));
  const dist = b.build(fs.mkdtempSync(path.join(os.tmpdir(), 'nadocut-')));
  ok(fs.readFileSync(path.join(dist, 'novel', 'index.html'), 'utf8').includes('../webtoon/#novel'), 'nadocut.com/novel/ → 웹소설');
  fs.rmSync(dist, { recursive: true, force: true });
  process.exit(process.exitCode || 0);
}, 300);
