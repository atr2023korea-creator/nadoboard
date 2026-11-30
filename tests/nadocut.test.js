// 나도컷 첫 화면 (nadocut/): 소개·두 길·웹툰/영상 목록·만드는 길·요금제(초안)·작가 모집·앱 안내, 말풍선, 한/영, 묶기 도구
const { JSDOM, ResourceLoader } = require('jsdom');
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 80) => new Promise(r => setTimeout(r, ms));
const html = fs.readFileSync(path.join(ROOT, 'nadocut', 'index.html'), 'utf8');

// 배포와 같은 짜임: / = nadocut/index.html, /webtoon/ = webtoon 폴더
class Local extends ResourceLoader {
  fetch(url) {
    const p = decodeURIComponent(new URL(url).pathname);
    const f = p.startsWith('/webtoon/') ? path.join(ROOT, p) : path.join(ROOT, 'nadocut', p);
    if (!fs.existsSync(f)) return Promise.reject(new Error('없음 ' + url));
    return Promise.resolve(fs.readFileSync(f));
  }
}
function open(src, resources) {
  const errors = [];
  const dom = new JSDOM(src, {
    url: 'http://localhost/', runScripts: 'dangerously', resources, pretendToBeVisual: true,
    beforeParse(w) {
      w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
      w.HTMLDialogElement.prototype.close = function () { this.open = false; };
      w.addEventListener('error', e => errors.push(e.message));
    },
  });
  return { w: dom.window, d: dom.window.document, errors };
}

(async () => {
  const { w, d, errors } = open(html, new Local());
  await wait(300);
  const $ = s => d.querySelector(s), $$ = s => [...d.querySelectorAll(s)];
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));
  ok($('.brand span').textContent === '나도컷' && d.title === '나도컷', '이름: 나도컷');
  ok($('.hero h1').textContent.includes('첫 컷') && $('.hero a.pill').getAttribute('href') === 'webtoon/', '첫머리: 소개와 웹툰관 가기');
  ok($$('.road').length === 2 && $$('.road h3').map(e => e.textContent).join('|') === '나도보드로 만들어요|나도컷에서 봐요', '두 길: 만들기(나도보드) · 보기(웹툰·영상)');

  // 웹툰·영상 목록
  const toon = $('#toons .wcard');
  ok(toon && toon.getAttribute('href') === 'webtoon/#nado-webtoon' && toon.textContent.includes('나도 웹툰 작가'), '웹툰 목록: 웹툰관 작품, 누르면 그 작품으로');
  ok(toon.querySelector('img')?.getAttribute('src').startsWith('webtoon/works/nado-webtoon/assets/'), '웹툰 표지 그림');
  ok($$('#videos .soon').length === 3 && $('#videos').textContent.includes('곧 열려요') && $$('.tag')[1].textContent === '곧 열림', '영상 목록: 곧 열림 자리');

  // 만드는 길
  ok($$('.steps li').map(li => li.querySelector('b').textContent).join(',') === '대본,콘티,웹툰,애니매틱,영상', '만드는 길: 대본 → 콘티 → 웹툰 → 애니매틱 → 영상');

  // 요금제 (초안)
  const plans = $$('.plan');
  ok(plans.length === 4 && plans.map(p => p.querySelector('h3').firstChild.textContent).join(',') === '무료,기본,작가,스튜디오', '요금제 4개');
  ok(plans[1].querySelector('.price').textContent.includes('9,900원') && plans[1].textContent.includes('매달 250크레딧') && plans[1].textContent.includes('그림 약 35장'), '기본: 9,900원, 250크레딧 = 그림 약 35장');
  ok(plans[2].classList.contains('pick') && plans[2].textContent.includes('영상 약 66초') && plans[3].textContent.includes('팀 자리 5'), '작가 추천·영상 초, 스튜디오 팀 자리');
  ok(plans[0].textContent.includes('내 AI 연결') && $('#plans .eyebrow').textContent.includes('초안') && $('#plans .note').textContent.includes('초안'), '무료 = 내 AI 연결, 초안이라고 표시');

  // 작가 모집, 앱
  ok($('#join h2').textContent.includes('첫 작가') && $('#app .howto').textContent.includes('홈 화면에 추가'), '작가 모집과 앱 설치 안내');

  // 철칙 1: 모든 버튼·링크에 말풍선
  const noTip = $$('a,button,select,input').filter(e => !e.dataset.tip).map(e => e.outerHTML.slice(0, 60));
  ok(noTip.length === 0, '모든 버튼·링크에 말풍선 ' + noTip.join(' | '));
  ok(!/\stitle=/.test(html), '브라우저 기본 title 툴팁 안 씀');
  $('#b-settings').dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true }));
  ok($('#tip').classList.contains('show') && $('#tip b').textContent === '설정', '마우스 올리면 말풍선');
  $('#b-settings').click();
  ok($('#dlg').open, '설정 창');
  const tips = $('#s-tips'); tips.checked = false; tips.dispatchEvent(new w.Event('change'));
  $('.brand').dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true }));
  ok(!$('#tip').classList.contains('show'), '설정에서 말풍선 끄기');
  ok(JSON.parse(w.localStorage.getItem('nadowebtoon')).set.tips === false, '웹툰관과 같은 설정 저장');
  tips.checked = true; tips.dispatchEvent(new w.Event('change'));

  // 철칙 2: 한국어 먼저, 영어 번역
  const I = w.eval('I18N'), ko = Object.keys(I.ko), en = Object.keys(I.en);
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝: ko ${ko.length} / en ${en.length}`);
  const lang = $('#s-lang'); lang.value = 'en'; lang.dispatchEvent(new w.Event('change')); await wait();
  ok($('.brand span').textContent === 'NadoCut' && $$('.plan')[1].querySelector('.price').textContent.includes('₩9,900') && d.documentElement.lang === 'en', '영어 화면');
  lang.value = 'ko'; lang.dispatchEvent(new w.Event('change'));
  w.close();

  // 웹툰관: 나도컷 웹툰관 이름과 첫 화면으로 가는 링크
  const toonHtml = fs.readFileSync(path.join(ROOT, 'webtoon', 'index.html'), 'utf8');
  ok(toonHtml.includes("'app.name': '나도컷 웹툰'") && /class="ib up" href="\.\.\/"/.test(toonHtml), '웹툰관: 이름 "나도컷 웹툰", 나도컷 첫 화면 링크');

  // 묶기 도구
  const nb = require(path.join(ROOT, 'nadocut', 'build.js'));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'nadocut-'));
  nb.build(out);
  ok(fs.existsSync(path.join(out, 'index.html')) && fs.existsSync(path.join(out, 'webtoon', 'index.html')) && fs.existsSync(path.join(out, 'webtoon', 'works', 'catalog.js')), '묶기: 첫 화면 + webtoon/ 한 폴더');
  ok(fs.readFileSync(path.join(out, 'CNAME'), 'utf8').trim() === 'nadocut.com' && fs.existsSync(path.join(out, '.nojekyll')), '묶기: GitHub Pages용 CNAME(nadocut.com)·.nojekyll');
  ok(!fs.existsSync(path.join(out, 'webtoon', 'PLAN.md')) && !fs.existsSync(path.join(out, 'webtoon', 'publish.js')), '묶기: 문서·게시 도구는 올리지 않음');
  fs.rmSync(out, { recursive: true, force: true });

  // 한 파일판: 목록·표지를 안에 넣어 서버 없이
  const one = nb.single();
  const loads = [];
  class None extends ResourceLoader { fetch(u) { loads.push(u); return Promise.reject(new Error('x')); } }
  const s = open(one, new None());
  await wait(200);
  ok(s.errors.length === 0 && s.d.querySelector('#toons .wcard img')?.getAttribute('src').startsWith('data:image/svg+xml;base64,'), '한 파일판: 작품 목록·표지가 파일 안에');
  ok(!loads.some(u => u.includes('catalog.js')), '한 파일판: 바깥 목록 파일을 부르지 않음');
  s.w.close();
})();
