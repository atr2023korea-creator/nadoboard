// 나도컷 첫 화면 (nadocut/, ChatGPT 시안 기준): 대표작 배너 → 웹툰관(장르 거르기) → 만드는 법 → 요금제(초안) → 앱 → 비전, 말풍선, 한/영, 묶기 도구
const { JSDOM, ResourceLoader } = require('jsdom');
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.join(__dirname, '..');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 80) => new Promise(r => setTimeout(r, ms));
const html = fs.readFileSync(path.join(ROOT, 'nadocut', 'index.html'), 'utf8');

// 배포와 같은 짜임: / = nadocut/, /webtoon/ = webtoon 폴더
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
      w.HTMLDialogElement.prototype.close = function () { if (!this.open) return; this.open = false; this.dispatchEvent(new w.Event('close')); };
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
  ok($('.brand span').textContent === '나도컷' && $('.brand img').getAttribute('src') === 'webtoon/icon.svg', '머리: 나도컷 + 우리 앱 아이콘(NADO)');
  ok($$('header nav a').map(a => a.textContent).join(',') === '웹툰관,만드는 법' && $('.maker-link').textContent === '작가로 시작하기', '머리 메뉴: 웹툰관 · 만드는 법 · 작가로 시작하기');

  // 대표작 배너 (시안 문구 그대로)
  ok($('.hero img').getAttribute('src') === 'assets/rain.jpg' && fs.existsSync(path.join(ROOT, 'nadocut', 'assets', 'rain.jpg')), '대표작 배너: 노란 우산 그림');
  ok($('#feature-title').textContent === '비가그치면' && $('.hero .meta').textContent === '대표 미리보기 · 판타지 · 1화', '대표작 제목·정보 (시안 문구)');
  ok($('.hero .primary').textContent.includes('첫 컷 읽기') && $('.hero .secondary').getAttribute('href') === '#browse', '첫 컷 읽기 · 다른 작품 둘러보기');
  $('.hero .primary').click();
  ok($('#work-dialog').open && $('#dialog-title').textContent === '비가 그치면' && $('#dialog-content img.reader-art') && $('#dialog-content').textContent.includes('1화 첫 컷 미리보기'), '첫 컷 읽기 → 첫 컷 미리보기 창');
  $('#work-dialog .close').click();
  ok(!$('#work-dialog').open && d.activeElement === $('.hero .primary'), '창을 닫으면 누른 버튼으로 돌아감');

  // 웹툰관: 대표작·시연용 다섯 개가 먼저, 실제 작품은 뒤에
  const cards = $$('#cards .card');
  ok(cards.length === 6, '웹툰관: 시연용 5 + 실제 작품 1 = ' + cards.length);
  const real = cards[5];
  ok(real.tagName === 'A' && real.getAttribute('href') === 'webtoon/#nado-webtoon' && real.textContent.includes('나도 웹툰 작가') && real.textContent.includes('일상'), '실제 작품: 웹툰관으로 연결, 장르(일상)');
  w.NADO_CATALOG({ v: 1, works: [{ id: 'teen', title: '15세 작품', rating: '15', episodes: [{ n: 1 }] }, { id: 'adult', title: '19세 작품', rating: '19', episodes: [{ n: 1 }] }] });
  ok($$('#cards .card').some(c => c.textContent.includes('15세 작품')) && !$$('#cards .card').some(c => c.textContent.includes('19세 작품')), '19세 작품(작품 단위)은 첫 화면 웹툰관에 안 보임');
  w.NADO_CATALOG(JSON.parse(/NADO_CATALOG\((.*)\);/s.exec(fs.readFileSync(path.join(ROOT, 'webtoon', 'works', 'catalog.js'), 'utf8'))[1]));
  ok(real.querySelector('.poster').style.backgroundImage.includes('webtoon/works/nado-webtoon/assets/'), '실제 작품 표지');
  ok(cards.slice(1, 5).every(c => c.textContent.includes('시연용 표지')) && cards[0].textContent.includes('첫 컷'), '가상 작품은 "시연용" 표시');
  ok($$('#filters button').map(b => b.textContent).join(',') === '전체,판타지,스릴러,로맨스,SF,일상', '장르 거르기: 전체·판타지·스릴러·로맨스·SF·일상 (시안 순서)');
  $$('#filters button').find(b => b.textContent === '판타지').click();
  ok($$('#cards .card').length === 2 && $$('#filters button').find(b => b.textContent === '판타지').getAttribute('aria-pressed') === 'true', '판타지만: 2개, 고른 것 표시');
  $$('#filters button')[0].click();
  $$('#cards .card').find(c => c.textContent.includes('마지막 엘리베이터')).click();
  ok($('#work-dialog').open && $('#dialog-content .preview-cover') && $('#dialog-content').textContent.includes('시연용'), '가상 작품 → 소개 창(시연용)');
  $('#work-dialog .close').click();

  // 만드는 법 (시안 문구)
  ok($('#studio h2').textContent === '내 이야기의 첫 컷,나도 할 수 있다.' && $$('.process li').length === 3 && $$('.process li')[0].textContent.includes('Claude와 Markdown 원고'), '만드는 법: 세 단계');
  ok($('.maker-link').getAttribute('href') === '#studio', '작가로 시작하기 → 만드는 법');

  // 요금제 (대표님 확정 2026-12-01: 무료·기본·웹툰 헤비·영상 헤비, 연간 할인 없음)
  const plans = $$('.plan');
  ok(plans.length === 4 && plans[1].textContent.includes('9,900원') && plans[1].textContent.includes('그림 약 35장') && plans[1].textContent.includes('20GB') && plans[1].classList.contains('pick')
    && plans[2].textContent.includes('69,000원부터') && plans[2].textContent.includes('2,590,000원') && plans[3].textContent.includes('49,000원부터') && !$('#plans').textContent.includes('2달 무료'), '요금제 4개 (기본 9,900원 추천 + 웹툰·영상 헤비 업로더, 연간 할인 없음)');
  ok($('#plans .note').textContent.includes('7일') && $('#plans .note a').href.includes('nadotool.com/pricing.html'), '환불 규정 요약 + 요금 안내 링크');
  ok([...$$('footer a')].some(a => a.href.includes('terms.html')) && $('#biz').hidden, '꼬리말: 이용약관 링크, 사업자 정보 칸은 자리표시라 숨김');
  ok($('#app .howto').textContent.includes('홈 화면에 추가'), '앱 설치 안내');
  // 앱 설치: 첫 화면도 설치 정보(PNG 아이콘)와 설치 버튼을 가진다
  const mf = JSON.parse(fs.readFileSync(path.join(ROOT, 'nadocut', 'manifest.webmanifest'), 'utf8'));
  ok($('link[rel=manifest]').getAttribute('href') === 'manifest.webmanifest' && mf.display === 'standalone' && mf.start_url === './'
    && ['192x192', '512x512'].every(z => mf.icons.some(i => i.sizes === z && i.type === 'image/png' && fs.existsSync(path.join(ROOT, i.src)))), '설치 정보: 첫 화면 매니페스트 + PNG 아이콘 192·512');
  const tmf = JSON.parse(fs.readFileSync(path.join(ROOT, 'webtoon', 'manifest.webmanifest'), 'utf8'));
  ok(tmf.icons.some(i => i.sizes === '512x512' && i.type === 'image/png' && fs.existsSync(path.join(ROOT, 'webtoon', i.src))), '웹툰관 설치 정보에도 PNG 아이콘');
  $('#b-install').click(); await wait();
  ok(!$('#install-note').hidden && $('#install-note').textContent.includes('설치'), '설치 버튼: 바로 설치가 안 되는 브라우저면 방법 안내');
  let prompted = false;
  const ev = new w.Event('beforeinstallprompt'); ev.prompt = () => { prompted = true; }; ev.userChoice = Promise.resolve({ outcome: 'accepted' });
  w.dispatchEvent(ev); $('#b-install').click(); await wait();
  ok(prompted, '설치 버튼: 크롬이 허락하면 바로 설치 창');
  ok($('.vision h2').textContent === '웹툰에서 시작해, 이야기의 우주로.' && $('.vision code').textContent === '.ndc', '비전: 이야기의 우주, .ndc');

  // 철칙 1: 모든 버튼·링크에 말풍선, 설정에서 끄기
  const noTip = $$('a,button,select,input').filter(e => !e.dataset.tip).map(e => e.outerHTML.slice(0, 60));
  ok(noTip.length === 0, '모든 버튼·링크에 말풍선 ' + noTip.join(' | '));
  ok(!/\stitle=/.test(html), '브라우저 기본 title 툴팁 안 씀');
  $('#b-settings').dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true }));
  ok($('#tip').classList.contains('show') && $('#tip b').textContent === '설정', '마우스 올리면 말풍선');
  $('#b-settings').click();
  ok($('#dlg-set').open, '설정 창');
  const tips = $('#s-tips'); tips.checked = false; tips.dispatchEvent(new w.Event('change'));
  $('.brand').dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true }));
  ok(!$('#tip').classList.contains('show') && JSON.parse(w.localStorage.getItem('nadowebtoon')).set.tips === false, '설정에서 말풍선 끄기 (웹툰관과 같은 저장)');
  tips.checked = true; tips.dispatchEvent(new w.Event('change'));

  // 철칙 2: 한국어 먼저, 영어 번역
  const I = w.eval('I18N'), ko = Object.keys(I.ko), en = Object.keys(I.en);
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝: ko ${ko.length} / en ${en.length}`);
  const lang = $('#s-lang'); lang.value = 'en'; lang.dispatchEvent(new w.Event('change')); await wait();
  ok($('.brand span').textContent === 'NadoCut' && $('#feature-title').textContent === 'When therain stops' && $$('#cards .card')[0].textContent.includes('When the rain stops') && $$('.plan')[1].textContent.includes('₩9,900'), '영어 화면 (작품 제목·요금도)');
  lang.value = 'ko'; lang.dispatchEvent(new w.Event('change'));
  w.close();

  // 웹툰관: 나도컷 웹툰관 이름, 첫 화면 링크, 같은 색
  const toonHtml = fs.readFileSync(path.join(ROOT, 'webtoon', 'index.html'), 'utf8');
  ok(toonHtml.includes("'app.name': '나도컷 웹툰'") && /class="ib up" href="\.\.\/"/.test(toonHtml) && toonHtml.includes('--accent:#c6f490'), '웹툰관: 이름 "나도컷 웹툰", 첫 화면 링크, 첫 화면과 같은 박하 연두');

  // 묶기 도구
  const nb = require(path.join(ROOT, 'nadocut', 'build.js'));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'nadocut-'));
  nb.build(out);
  ok(fs.existsSync(path.join(out, 'index.html')) && fs.existsSync(path.join(out, 'manifest.webmanifest')) && fs.existsSync(path.join(out, 'sw.js')) && fs.existsSync(path.join(out, 'webtoon', 'icon-512.png')) && fs.existsSync(path.join(out, 'assets', 'rain.jpg')) && fs.existsSync(path.join(out, 'webtoon', 'works', 'catalog.js')), '묶기: 첫 화면·그림 + webtoon/ 한 폴더');
  ok(fs.readFileSync(path.join(out, 'CNAME'), 'utf8').trim() === 'nadocut.com' && fs.existsSync(path.join(out, '.nojekyll')), '묶기: GitHub Pages용 CNAME(nadocut.com)·.nojekyll');
  ok(!fs.existsSync(path.join(out, 'webtoon', 'PLAN.md')) && !fs.existsSync(path.join(out, 'webtoon', 'publish.js')), '묶기: 문서·게시 도구는 올리지 않음');
  fs.rmSync(out, { recursive: true, force: true });

  // 한 파일판: 목록·표지·그림을 안에 넣어 서버 없이
  const one = nb.single();
  const loads = [];
  class None extends ResourceLoader { fetch(u) { loads.push(u); return Promise.reject(new Error('x')); } }
  const s = open(one, new None());
  await wait(200);
  ok(s.errors.length === 0 && s.d.querySelector('.hero img').getAttribute('src').startsWith('data:image/jpeg;base64,') && [...s.d.querySelectorAll('#cards a.card')].some(a => a.getAttribute('href') === 'webtoon/#nado-webtoon'), '한 파일판: 그림·작품 목록이 파일 안에');
  ok(!loads.some(u => /catalog\.js|assets\//.test(u)), '한 파일판: 바깥 파일을 부르지 않음');
  s.w.close();
})();
