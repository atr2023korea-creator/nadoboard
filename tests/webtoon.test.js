// 나도웹툰 (webtoon/): 게시 도구, 작품 목록 → 회차 목록 → 세로 읽기, 말풍선, 한/영, 설치형 웹앱
const { JSDOM, ResourceLoader } = require('jsdom');
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const WT = path.join(ROOT, 'webtoon');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 60) => new Promise(r => setTimeout(r, ms));

// 1. 게시 도구 (원본 webtoon/works는 건드리지 않게 임시 폴더에 복사해서 돌린다)
const pub = require(path.join(WT, 'publish.js'));
ok(pub.slug('나도웹툰').startsWith('w') && pub.slug('My Toon!') === 'my-toon', 'id 만들기: 영어는 그대로, 한글 이름은 짧은 기호');
ok(pub.episodeTitles('### 1화 · 빈 원고\n### Ep. 2 · Next').toString() === '[object Object]' && pub.episodeTitles('### 1화 · 빈 원고\n### Ep. 2 · Next')[2] === 'Next', '구성.md에서 화 제목 (한/영)');
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nadowt-'));
  fs.cpSync(WT, path.join(tmp, 'webtoon'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'ndc-master.js'), path.join(tmp, 'ndc-master.js')); // 게시 도구가 마스터(_마스터.ndc) 규칙을 함께 씀
  const p2 = require(path.join(tmp, 'webtoon', 'publish.js'));
  const w = p2.publish(path.join(ROOT, 'samples', '나도웹툰'), 'test-work');
  ok(w.title === '나도 웹툰 작가' && w.episodes.length === 2 && w.episodes[0].title === '빈 원고', '예시 작품 게시: 제목·화 2개·화 제목');
  const out = path.join(tmp, 'webtoon', 'works', 'test-work');
  ok(fs.existsSync(path.join(out, '1.js')) && fs.existsSync(path.join(out, 'assets', '1화_1-1_콘티.svg')), '화 파일과 쓰는 그림만 복사');
  ok(!fs.existsSync(path.join(out, 'assets', '캐릭터_민수.svg')), '쓰지 않는 그림(캐릭터 시트)은 올리지 않음');
  const cat = fs.readFileSync(path.join(tmp, 'webtoon', 'works', 'catalog.js'), 'utf8');
  ok(/^NADO_CATALOG\(/.test(cat) && cat.includes('"test-work"') && cat.includes('"nado-webtoon"'), '작품 목록 catalog.js에 모든 작품');
  let bad = 0; for (const x of ['../x', 'a--b', 'settings']) { try { p2.publish(path.join(ROOT, 'samples', '나도웹툰'), x); } catch { bad++; } }
  ok(bad === 3, '이상한 id(경로 벗어나기, --, 예약된 이름)는 거절');
  // 등급(작품 단위): 19세는 독자 목록에서 빠지고, 지난 값을 기억
  const a = p2.publish(path.join(ROOT, 'samples', '나도웹툰'), 'adult-work', { rating: '19세' });
  const cat2 = fs.readFileSync(path.join(tmp, 'webtoon', 'works', 'catalog.js'), 'utf8');
  ok(a.rating === '19' && !cat2.includes('"adult-work"') && cat2.includes('"test-work"') && w.rating === 'all', '19세 작품은 catalog.js(독자 목록)에 안 들어감, 기본 등급 all');
  // 등급의 원본은 작품설정.md 머리말 rating: (없으면 all, "19+"·"15세"·"전체"도 받음)
  const src2 = path.join(tmp, '작품');
  fs.cpSync(path.join(ROOT, 'samples', '나도웹툰'), src2, { recursive: true });
  const setP = path.join(src2, '작품설정.md');
  fs.writeFileSync(setP, fs.readFileSync(setP, 'utf8').replace('lang: ko', 'lang: ko\nrating: 19+'));
  ok(p2.publish(src2, 'adult-work').rating === '19', '작품설정.md 머리말 rating: 19+ → 19');
  fs.writeFileSync(setP, fs.readFileSync(setP, 'utf8').replace('rating: 19+', '등급: 15세'));
  ok(p2.publish(src2, 'adult-work').rating === '15' && p2.rating('전체') === 'all', '등급: 15세 → 15, 전체 → all');
  let badR = false; try { p2.publish(path.join(ROOT, 'samples', '나도웹툰'), 'adult-work', { rating: '18' }); } catch { badR = true; }
  ok(badR, '등급은 all·12·15·19만');
  fs.rmSync(tmp, { recursive: true, force: true });
}
ok(fs.existsSync(path.join(WT, 'works', 'nado-webtoon', 'work.json')), '저장소에 예시 작품이 게시되어 있음 (webtoon/works/nado-webtoon)');

// 2. 화면: http://localhost/webtoon/ 를 흉내 내 webtoon 폴더의 파일을 돌려준다
class Local extends ResourceLoader {
  fetch(url) {
    const p = decodeURIComponent(new URL(url).pathname).replace(/^\/webtoon\//, '');
    const f = path.join(WT, p);
    if (!f.startsWith(WT) || !fs.existsSync(f)) return Promise.reject(new Error('없음 ' + url));
    return Promise.resolve(fs.readFileSync(f));
  }
}
const html = fs.readFileSync(path.join(WT, 'index.html'), 'utf8');
const errors = [];
const dom = new JSDOM(html, {
  url: 'http://localhost/webtoon/index.html', runScripts: 'dangerously', resources: new Local(), pretendToBeVisual: true,
  beforeParse(w) {
    w.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
    w.scrollTo = () => {}; w.scrollBy = () => {};
    w.Element.prototype.scrollIntoView = function () {};
    w.HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
    w.HTMLMediaElement.prototype.pause = function () {};
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.CSS = { escape: s => s.replace(/["\\]/g, '\\$&') };
  },
});
const w = dom.window, d = w.document;
w.addEventListener('error', e => errors.push(e.message));
const $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
const go = async h => { w.location.hash = h; await wait(150); };
const tips = () => $$('button,a,select,input').filter(e => !e.closest('#tip'));
const noTip = () => tips().filter(e => !e.dataset.tip).map(e => e.outerHTML.slice(0, 60));

setTimeout(async () => {
  await wait(200);
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));

  // 홈: 작품 목록
  const cards = $$('.wcard');
  ok(cards.length >= 1 && cards[0].textContent.includes('나도 웹툰 작가') && cards[0].textContent.includes('나도'), '홈: 작품 카드(제목·작가)');
  ok(cards[0].querySelector('img')?.getAttribute('src').startsWith('works/nado-webtoon/assets/'), '표지 그림');
  ok(noTip().length === 0, '홈: 모든 버튼·링크에 말풍선 ' + noTip().join(' | '));
  // 요일 탭 (예시 작품은 월·목 연재)
  const tabs = $$('.tabs button');
  ok(tabs.map(b => b.textContent).join(',') === '전체,월,화,수,목,금,토,일,완결', '요일 탭: 전체·월~일·완결');
  const tab = k => { $(`.tabs button[data-k="${k}"]`).click(); return $$('.works .wcard').length; };
  ok(tab('mon') === 1 && tab('thu') === 1 && tab('tue') === 0 && $('.works .empty'), '요일 탭: 연재 요일에만 작품, 없는 요일은 안내');
  ok(tab('done') === 0 && tab('all') === 1, '완결 탭·전체 탭');
  ok(require(path.join(WT, 'publish.js')).parseDays('목, 월 sat').join() === 'mon,thu,sat', '게시 도구: 연재 요일 읽기 (한/영)');

  // 작품: 회차 목록
  await go('#nado-webtoon');
  ok($('h1')?.textContent === '나도 웹툰 작가' && $('.syn')?.textContent.includes('민수'), '작품 화면: 제목·시놉시스');
  ok($$('.eplist li').length === 2 && $('.eplist').textContent.includes('빈 원고'), '회차 목록 2개, 화 제목');
  ok(noTip().length === 0, '작품 화면: 모든 버튼에 말풍선 ' + noTip().join(' | '));
  const sortBtn = $('.listbar button'); sortBtn.click(); await wait();
  ok($$('.eplist li a')[0].getAttribute('href').endsWith('--2'), '순서 바꾸기: 최신 화부터');
  sortBtn.click(); await wait();
  ok($('.days')?.textContent === '월·목 연재', '작품 화면: 연재 요일');
  ok($('.eplist .thumb img')?.getAttribute('src').includes('assets/'), '회차 목록: 그 화의 첫 그림을 썸네일로');
  const fav = $('.whead .fav'); fav.click();
  ok(fav.getAttribute('aria-pressed') === 'true' && JSON.parse(w.localStorage.getItem('nadowebtoon')).fav.includes('nado-webtoon'), '관심 웹툰 넣기');
  await go('#');
  ok($('.works.row .wcard') && $$('.sec-t')[0].textContent === '관심 웹툰', '홈 맨 위에 관심 웹툰');
  await go('#nado-webtoon');

  // 읽기
  await go('#nado-webtoon--1');
  ok(d.body.classList.contains('reading'), '읽기 화면');
  ok($$('.strip .cut').length === 5, '1화 컷 5개가 세로로: ' + $$('.strip .cut').length);
  ok($('.strip .cut img')?.getAttribute('src').includes(encodeURIComponent('1화_1-1_콘티.svg')), '그림 있는 컷은 그림(콘티)');
  ok($$('.strip .panel .scene').length === 4, '그림 없는 컷은 장면 글로 대신');
  ok($('.bubble.thought')?.textContent.includes('나도... 할 수 있을까?'), '속마음은 생각 말풍선');
  ok($('.caption')?.textContent === '처음은 언제나 빈 칸이다.', '나레이션은 설명 상자');
  ok($('.sfx')?.textContent === '딸깍', '효과음은 효과 글자');
  ok(!$('.strip').textContent.includes('webtoon panel') && !$('.strip').textContent.includes('youtube'), '프롬프트·레퍼런스는 독자에게 안 보임');
  ok($('#b-prev').disabled && !$('#b-next').disabled, '1화: 이전 화 없음, 다음 화 있음');
  ok(noTip().length === 0, '읽기 화면: 모든 버튼에 말풍선 ' + noTip().join(' | '));
  const st = JSON.parse(w.localStorage.getItem('nadowebtoon'));
  ok(st.read['nado-webtoon'].includes(1) && st.last['nado-webtoon'].n === 1, '읽은 화·이어 보기 위치 기억');

  // 자동 스크롤: 아래 [자동] → 조절판(재생·멈춤, 속도 막대 1~10, -, +, 닫기)
  ok(!d.body.classList.contains('automode'), '처음엔 조절판 없음');
  $('#b-auto').click();
  ok(w.__reader.auto && d.body.classList.contains('automode') && d.body.classList.contains('autoscroll'), '[자동]을 누르면 조절판이 뜨고 바로 내려감');
  const sp = $('#auto-speed');
  ok(sp.min === '1' && sp.max === '10', '속도 막대 1~10');
  sp.value = '7'; sp.dispatchEvent(new w.Event('input', { bubbles: true }));
  ok(JSON.parse(w.localStorage.getItem('nadowebtoon')).set.speed === 7 && $('.autoctl output').textContent === '7', '막대로 속도 바꾸기 (내려가는 중에도), 저장');
  const btns = $$('.autoctl button');
  btns[2].click(); ok(sp.value === '8', '+ 버튼으로 빠르게');
  btns[1].click(); btns[1].click(); ok(sp.value === '6', '- 버튼으로 느리게');
  for (let i = 0; i < 12; i++) btns[2].click();
  ok(sp.value === '10', '속도는 10을 넘지 않음');
  $('.strip .cut').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok(!w.__reader.auto && d.body.classList.contains('automode') && $('#b-play').textContent === '▶', '화면을 누르면 멈춤 (조절판은 남음)');
  $('.strip .cut').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok(w.__reader.auto && $('#b-play').textContent === '❚❚', '한 번 더 누르면 다시 내려감');
  $('#b-play').click(); ok(!w.__reader.auto, '재생·멈춤 버튼');
  btns[3].click();
  ok(!d.body.classList.contains('automode'), '✕로 조절판 닫기');
  w.__reader.setSpeed(3);
  ok($('.end .nextcard')?.textContent.includes('2화 · 두 번째 컷'), '화 끝: 다음 화 카드(제목)');

  // 다음 화 자동으로 넘기기·유료 회차 포인트 결제: 조절판 아래 줄의 체크 칸 (설정 창과 같은 값)
  ok(w.eval('pxPerSec(1)') === 40 && w.eval('pxPerSec(10)') >= 1000, '속도: 1 = 초당 40px, 10 = 초당 1000px 넘게');
  const cNext = $('#c-autonext'), cPay = $('#c-autopay');
  ok(cNext && cPay && cNext.closest('.autoctl') && cNext.dataset.tip && cPay.dataset.tip, '조절판에 다음 화 자동·유료 포인트 결제 체크 칸 (말풍선)');
  ok(cNext.checked === true && cPay.checked === false, '기본: 다음 화 자동 켜짐, 포인트 결제 꺼짐');
  ok($('#s-autonext') && $('#s-autopay'), '설정 창에도 같은 체크 칸');
  $('#s-autopay').checked = true; $('#s-autopay').dispatchEvent(new w.Event('change'));
  ok(cPay.checked === true, '설정 창에서 바꾸면 조절판도 같이 바뀜');
  cPay.checked = false; cPay.dispatchEvent(new w.Event('change'));
  ok(JSON.parse(w.localStorage.getItem('nadowebtoon')).set.autoPay === false, '조절판에서 바꾼 값 저장');
  w.eval("catalog.works[0].episodes[1].paid = true");
  w.__reader.atEnd(); await wait(150);
  ok(w.location.hash === '#nado-webtoon--1', '다음 화가 유료이고 포인트 결제가 꺼져 있으면 멈춤');
  w.eval("delete catalog.works[0].episodes[1].paid");
  cNext.checked = false; cNext.dispatchEvent(new w.Event('change'));
  w.__reader.atEnd(); await wait(150);
  ok(w.location.hash === '#nado-webtoon--1' && JSON.parse(w.localStorage.getItem('nadowebtoon')).set.autoNext === false, '다음 화 자동을 끄면 끝에서 그냥 멈춤 (저장)');
  cNext.checked = true; cNext.dispatchEvent(new w.Event('change'));
  w.__reader.atEnd(); await wait(150);
  // (jsdom은 쪽 높이가 0이라 바로 끝에 닿으므로 조절판이 켜졌는지로 본다)
  ok(w.location.hash === '#nado-webtoon--2' && d.body.classList.contains('automode'), '끝에 닿으면 기다리지 않고 바로 다음 화로, 자동 스크롤 이어 감');
  w.__reader.closeAuto();
  await go('#nado-webtoon--1');

  // 다음 화
  $('.end .nextcard').click(); await wait(200);
  ok(w.location.hash === '#nado-webtoon--2' && $$('.strip .cut').length > 0 && $('.end h2').textContent === '2화 끝', '다음 화로');
  ok($('.end').textContent.includes('마지막 화'), '마지막 화 안내');

  // 홈의 이어 보기
  await go('#');
  ok($('.hero .pill')?.getAttribute('href') === '#nado-webtoon--2' && $('.hero h2').textContent === '나도 웹툰 작가', '홈 첫머리: 오늘 밤 읽을 이야기에서 이어 보기');
  ok(d.documentElement.dataset.theme === 'dusk', '기본 화면: 새벽 밤하늘');

  // 말풍선: 올리기·포커스, 설정에서 끄기
  const btn = $('#b-settings');
  btn.dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true }));
  ok($('#tip').classList.contains('show') && $('#tip b').textContent === '설정', '마우스 올리면 말풍선 (첫 줄 이름)');
  btn.dispatchEvent(new w.FocusEvent('focusout', { bubbles: true }));
  btn.dispatchEvent(new w.FocusEvent('focusin', { bubbles: true }));
  ok($('#tip').classList.contains('show'), '키보드 포커스에도 말풍선');
  btn.click();
  ok($('#dlg-settings').open, '설정 창');
  const tipsBox = $('#s-tips'); tipsBox.checked = false; tipsBox.dispatchEvent(new w.Event('change'));
  btn.dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true }));
  $('#b-set-close').dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true }));
  ok(!$('#tip').classList.contains('show'), '설정에서 말풍선 끄기');
  tipsBox.checked = true; tipsBox.dispatchEvent(new w.Event('change'));

  // 영어
  const lang = $('#s-lang'); lang.value = 'en'; lang.dispatchEvent(new w.Event('change')); await wait(150);
  ok($('.logo span').textContent === 'NadoCut Webtoon' && $$('.sec-t').some(e => e.textContent === 'Series') && $('.tabs button').textContent === 'All' && d.documentElement.lang === 'en', '영어 화면');
  lang.value = 'ko'; lang.dispatchEvent(new w.Event('change')); await wait(100);

  // 결과 칸의 영상 줄(- 영상: .mp4)은 그림으로 쓰지 않고 영상으로
  const vc = w.eval("parseNdc('### 1-1\\n#### 결과\\n- 영상: ![](assets/a.mp4)\\n- 채택: ![](assets/a.png)\\n### 1-2\\n#### 콘티\\n![](assets/b.webm)\\n#### 결과\\n- 영상: ![](assets/b.webm)\\n')");
  ok(vc[0].video === 'assets/a.mp4' && vc[0].img === 'assets/a.png' && vc[1].img === '' && vc[1].video === 'assets/b.webm', '영상 결과: 그림과 나눠 읽음');
  const ro = w.eval("parseNdc(" + JSON.stringify("---\nformat: ndc\nversion: 0.2\ntitle: 거북이\nepisode: 1\n---\n\n## 씬 1\n\n### #1-1\n#### 장면\n골목\n#### 결과\n- ![만든 그림](assets/1화_1-1_결과_3.jpg)\n- ![만든 그림](assets/1화_1-1_결과_4.jpg)\n- 영상: ![](assets/1화_1-1_결과.mp4)\n") + ")");
  ok(ro[0].img === 'assets/1화_1-1_결과_4.jpg', '채택·콘티가 없으면 마지막 결과 그림 (거북이날다)');
  // 나도보드에서 올린 작품(서버 /v1/pub): 그림 'assets/<해시>'는 서버 그림 주소로, 정적 작품은 그대로
  const hh = 'a'.repeat(64);
  w.eval("apiIds.add('srv-toon')");
  ok(w.eval(`assetUrl('srv-toon', 'assets/${hh}.webp')`) === w.eval('API') + `/v1/pub/img/${hh}.webp` && w.eval(`assetUrl('nado-webtoon', 'assets/${hh}.webp')`).startsWith('works/nado-webtoon/'), '서버 작품 그림은 /v1/pub/img 에서, 정적 작품은 works/ 에서');
  ok(require(path.join(ROOT, 'webtoon', 'publish.js')).images('![](assets/a.mp4) ![](assets/b.png)').length === 2, '게시: 영상 파일도 복사 대상');

  // 영상 작품(medium: video): 영상 탭에만 나오고, 컷 영상을 소리 켠 채(controls) 차례로, 끝나면 다음 컷 재생
  const h2 = 'b'.repeat(64), h3 = 'c'.repeat(64);
  w.eval(`apiIds.add('srv-vid'); catalog.works.push({ ...catalog.works.find(x => x.id === 'nado-webtoon'), id: 'srv-vid', title: '영상 시험', medium: 'video', cover: '' });
    epCache['srv-vid/1'] = '### 1\\n#### 결과\\n- 영상: ![](assets/${hh}.mp4)\\n### 2\\n#### 결과\\n- 채택: ![](assets/${h2}.webp)\\n### 3\\n#### 결과\\n- 영상: ![](assets/${h3}.mp4)\\n';`);
  ok(w.eval("kindOf({ medium: 'video' })") === 'video' && w.eval("kindOf({ medium: 'novel' })") === 'novel' && w.eval("kindOf({})") === 'webtoon', '종류: 웹툰·웹소설·영상');
  await go('#video');
  ok($$('.kinds button').length === 3 && $$('.kinds button')[2].getAttribute('aria-selected') === 'true' && $$('.kinds button')[2].dataset.tip, '홈: 영상 탭(말풍선 있음)');
  ok($$('.wcard').some(c => c.textContent.includes('영상 시험')) && !$$('.wcard').some(c => c.textContent.includes('나도 웹툰 작가')), '영상 탭에는 영상 작품만');
  $$('.tabs button').find(b => b.dataset.k === 'mon').click(); $$('.tabs button').find(b => b.dataset.k === 'all').click();
  ok(!$$('.works .wcard').some(c => c.textContent.includes('나도 웹툰 작가')) && $$('.works .wcard').some(c => c.textContent.includes('영상 시험')), '요일 탭을 눌러도 고른 종류의 작품만 (다른 종류가 섞이지 않음)');
  await go('#srv-vid--1');
  const vs = $$('.vid-strip video');
  ok(vs.length === 2 && vs.every(v => v.controls && !v.muted && !v.loop) && vs[0].getAttribute('src') === w.eval('API') + `/v1/pub/img/${hh}.mp4` && $$('.vid-strip .vcut img').length === 1, '영상 보기: 컷 영상 2개(소리·조작 단추)와 영상 없는 컷의 그림');
  let played = 0; vs[1].play = () => { played++; return Promise.resolve(); };
  vs[0].dispatchEvent(new w.Event('ended'));
  ok(played === 1, '한 컷이 끝나면 다음 컷 영상을 재생');
  await go('#webtoon');
  w.eval("catalog.works = catalog.works.filter(x => x.id !== 'srv-vid')");

  ok(w.eval("forReaders({ works: [{ id: 'a', rating: '19' }, { id: 'b', rating: '15' }, { id: 'c' }] }).works.map(x => x.id).join()") === 'b,c', '웹툰관: 19세 작품은 목록에서 뺌(성인 인증 전)');

  // 번역 짝 (철칙 2)
  const I = w.eval('I18N');
  const ko = Object.keys(I.ko), en = Object.keys(I.en);
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝: ko ${ko.length} / en ${en.length}`);
  ok(!/\stitle=/.test(html), '브라우저 기본 title 툴팁 안 씀');

  // 설치형 웹앱
  const man = JSON.parse(fs.readFileSync(path.join(WT, 'manifest.webmanifest'), 'utf8'));
  ok(man.display === 'standalone' && man.start_url && man.icons.length, '설치형 웹앱 설명서(manifest)');
  ok(/caches\.open/.test(fs.readFileSync(path.join(WT, 'sw.js'), 'utf8')), '서비스 워커: 본 화는 끊겨도 다시 읽기');
  { const sw = fs.readFileSync(path.join(WT, 'sw.js'), 'utf8'); ok(sw.includes("if (r.ok) { const c = r.clone(); caches.open(SHELL)") && sw.includes("mode === 'navigate' ? caches.match('./')"), '서비스 워커: 성공한 응답만 저장(404·500 저장 X), 저장본 없는 쪽 이동은 웹툰관 첫 화면'); }

  // 없는 작품
  await go('#none--1');
  ok($('.empty')?.textContent === '작품을 찾을 수 없어요.', '없는 작품 안내');
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join('|'));
  w.close();
  await single();
}, 100);

// 3. 한 파일판: 서버 없이 파일 하나로 (그림은 data:)
async function single() {
  const one = require(path.join(WT, 'build-single.js')).build();
  ok(!/<link rel="manifest"/.test(one) && one.includes('window.NADO_PRE='), '한 파일판: 목록·화·그림을 안에 넣음');
  const loads = [], e2 = [];
  class None extends ResourceLoader { fetch(u) { loads.push(u); return Promise.reject(new Error('x')); } }
  const d2 = new JSDOM(one, {
    url: 'http://localhost/x.html#nado-webtoon--1', runScripts: 'dangerously', resources: new None(), pretendToBeVisual: true,
    beforeParse(w) { w.matchMedia = q => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }); w.scrollTo = () => {}; w.CSS = { escape: s => s }; w.addEventListener('error', e => e2.push(e.message)); },
  });
  await wait(200);
  const q = d2.window.document;
  ok(e2.length === 0 && q.querySelectorAll('.strip .cut').length === 5, '한 파일판: 바로 1화 읽기 ' + e2.join('|'));
  ok(q.querySelector('.strip .cut img').getAttribute('src').startsWith('data:image/svg+xml;base64,'), '한 파일판: 그림은 파일 안에서');
  ok(!loads.some(u => u.includes('/works/')), '한 파일판: 바깥 파일을 부르지 않음');
  d2.window.close();
}
