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
  ok(cards.length >= 1 && cards[0].textContent.includes('나도 웹툰 작가') && cards[0].textContent.includes('2화'), '홈: 작품 카드(제목·화 수)');
  ok(cards[0].querySelector('img')?.getAttribute('src').startsWith('works/nado-webtoon/assets/'), '표지 그림');
  ok(noTip().length === 0, '홈: 모든 버튼·링크에 말풍선 ' + noTip().join(' | '));

  // 작품: 회차 목록
  await go('#nado-webtoon');
  ok($('h1')?.textContent === '나도 웹툰 작가' && $('.syn')?.textContent.includes('민수'), '작품 화면: 제목·시놉시스');
  ok($$('.eplist li').length === 2 && $('.eplist').textContent.includes('빈 원고'), '회차 목록 2개, 화 제목');
  ok(noTip().length === 0, '작품 화면: 모든 버튼에 말풍선 ' + noTip().join(' | '));
  const sortBtn = $('.listbar button'); sortBtn.click(); await wait();
  ok($$('.eplist li a')[0].getAttribute('href').endsWith('--2'), '순서 바꾸기: 최신 화부터');
  sortBtn.click(); await wait();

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

  // 자동 스크롤
  w.__reader.toggleAuto();
  ok(w.__reader.auto && d.body.classList.contains('autoscroll'), '자동 스크롤 켜기');
  w.__reader.setSpeed(2);
  ok(JSON.parse(w.localStorage.getItem('nadowebtoon')).set.speed === 5, '속도 조절 저장');
  $('.strip .cut').dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  ok(!w.__reader.auto, '화면을 누르면 자동 스크롤 멈춤');

  // 다음 화
  $('#b-next').click(); await wait(200);
  ok(w.location.hash === '#nado-webtoon--2' && $$('.strip .cut').length > 0 && $('.end h2').textContent === '2화 끝', '다음 화로');
  ok($('.end').textContent.includes('마지막 화'), '마지막 화 안내');

  // 홈의 이어 보기
  await go('#');
  ok($('.continue')?.getAttribute('href') === '#nado-webtoon--2', '홈: 이어 보기');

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
  ok($('.logo span').textContent === 'NadoWebtoon' && $('.sec-t').textContent === 'Series' && d.documentElement.lang === 'en', '영어 화면');
  lang.value = 'ko'; lang.dispatchEvent(new w.Event('change')); await wait(100);

  // 번역 짝 (철칙 2)
  const I = w.eval('I18N');
  const ko = Object.keys(I.ko), en = Object.keys(I.en);
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝: ko ${ko.length} / en ${en.length}`);
  ok(!/\stitle=/.test(html), '브라우저 기본 title 툴팁 안 씀');

  // 설치형 웹앱
  const man = JSON.parse(fs.readFileSync(path.join(WT, 'manifest.webmanifest'), 'utf8'));
  ok(man.display === 'standalone' && man.start_url && man.icons.length, '설치형 웹앱 설명서(manifest)');
  ok(/caches\.open/.test(fs.readFileSync(path.join(WT, 'sw.js'), 'utf8')), '서비스 워커: 본 화는 끊겨도 다시 읽기');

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
