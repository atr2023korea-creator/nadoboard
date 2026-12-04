// 나도컷 첫 화면 (nadocut/, ChatGPT 시안 기준): 대표작 배너 → 웹툰관·소설관·영상관(장르 거르기) → 만드는 법 → 앱 → 비전 (독자 공간이라 요금 없음), 말풍선, 한/영, 묶기 도구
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
  ok($$('header nav a').map(a => a.textContent).join(',') === '웹툰관,소설관,영상관' && $$('header nav a').map(a => a.getAttribute('href')).join(',') === '#hall-webtoon,#hall-novel,#hall-video', '머리 메뉴: 웹툰관 · 소설관 · 영상관');
  ok($('.maker-link').textContent === '작가로 시작하기' && $('.maker-link').getAttribute('href') === 'https://nadotool.com', '작가로 시작하기 → 나도툴(nadotool.com)');
  ok(!$('#b-login').hidden && $('#b-login').textContent === '로그인' && $('#acct-wrap').hidden, '로그인 안 한 사람: 설정 다음에 로그인 버튼');
  w.localStorage.setItem('nadocut-reader', JSON.stringify({ token: 't', email: 'reader@example.com', author: false })); w.eval('Object.assign(me, JSON.parse(localStorage.getItem("nadocut-reader"))); renderMe()');
  ok($('#b-login').hidden && !$('#acct-wrap').hidden && $('#acct-mail').textContent === 'reader@example.com' && $('#acct-author').hidden, '로그인한 독자: 사람 모양 + 구글 이메일, 작가 페이지 링크는 안 보임');
  $('#b-acct').click();
  ok(!$('#acct-menu').hidden && $('#acct-menu a[href="points.html"]'), '내 정보 메뉴: 내 정보 · 포인트');
  w.eval('me.author = true; renderMe()');
  ok(!$('#acct-author').hidden && $('#acct-author').getAttribute('href') === 'author.html', '작가면 내 정보에 [작가 페이지] 링크가 하나 더');
  $('#b-logout').click(); await wait();
  ok(!$('#b-login').hidden && $('#acct-wrap').hidden && !JSON.parse(w.localStorage.getItem('nadocut-reader')).token, '로그아웃');

  // 대표작 배너 (시안 문구 그대로)
  ok($('.hero img').getAttribute('src') === 'assets/rain.jpg' && fs.existsSync(path.join(ROOT, 'nadocut', 'assets', 'rain.jpg')), '대표작 배너: 노란 우산 그림');
  ok($('#feature-title').textContent === '비가그치면' && $('.hero .meta').textContent === '대표 미리보기 · 판타지 · 1화', '대표작 제목·정보 (시안 문구)');
  ok($('.hero .primary').textContent.includes('첫 컷 읽기') && $('.hero .secondary').getAttribute('href') === '#hall-webtoon', '첫 컷 읽기 · 다른 작품 둘러보기');
  $('.hero .primary').click();
  ok($('#work-dialog').open && $('#dialog-title').textContent === '비가 그치면' && $('#dialog-content img.reader-art') && $('#dialog-content').textContent.includes('1화 첫 컷 미리보기'), '첫 컷 읽기 → 첫 컷 미리보기 창');
  $('#work-dialog .close').click();
  ok(!$('#work-dialog').open && d.activeElement === $('.hero .primary'), '창을 닫으면 누른 버튼으로 돌아감');

  // 웹툰관·소설관·영상관 순서, 관마다 장르 거르기
  ok($$('#halls .hall').map(x => x.id).join(',') === 'hall-webtoon,hall-novel,hall-video' && $$('#halls .hall h2').map(x => x.textContent).join(',') === '웹툰관,소설관,영상관', '관 셋: 웹툰관 → 소설관 → 영상관');
  const cardsOf = id => $$('#hall-' + id + ' .card'), chips = id => $$('#hall-' + id + ' .filters button');
  const cards = cardsOf('webtoon');
  ok(cards.length === 6, '웹툰관: 시연용 5 + 실제 작품 1 = ' + cards.length);
  const real = cards[5];
  ok(real.tagName === 'A' && real.getAttribute('href') === 'webtoon/#nado-webtoon' && real.textContent.includes('나도 웹툰 작가') && real.textContent.includes('일상'), '실제 작품: 웹툰관으로 연결, 장르(일상)');
  ok(real.querySelector('.poster').style.backgroundImage.includes('webtoon/works/nado-webtoon/assets/'), '실제 작품 표지');
  ok(cards.slice(1, 5).every(c => c.textContent.includes('시연용 표지')) && cards[0].textContent.includes('첫 컷'), '가상 작품은 "시연용" 표시');
  ['webtoon', 'novel', 'video'].forEach(id => { const g = chips(id).map(b => b.textContent);
    ok(g[0] === '전체' && g.length >= 15 && ['판타지', '로맨스', '무협', '스릴러', 'SF', '일상·힐링', '공포', '로맨스 판타지'].every(x => g.includes(x)) && chips(id).every(b => b.dataset.tip), id + ' 장르 거르기: 전체 + ' + (g.length - 1) + '개 (다양하게, 말풍선)'); });
  chips('webtoon').find(b => b.textContent === '판타지').click();
  ok(cardsOf('webtoon').length === 2 && chips('webtoon').find(b => b.textContent === '판타지').getAttribute('aria-pressed') === 'true', '판타지만: 2개, 고른 것 표시');
  chips('webtoon').find(b => b.textContent === '무협').click();
  ok(cardsOf('webtoon').length === 0 && $('#hall-webtoon .empty').textContent.includes('무협'), '그 장르 작품이 없으면 빈 칸 안내');
  chips('webtoon')[0].click();
  ok($('#hall-video .empty') && $('#hall-novel .empty'), '소설관·영상관: 작품이 없으면 안내 글');
  w.NADO_CATALOG({ v: 1, works: [{ id: 'teen', title: '15세 작품', rating: '15', genre: '무협', episodes: [{ n: 1 }] }, { id: 'adult', title: '19세 작품', rating: '19', episodes: [{ n: 1 }] }, { id: 'nv', title: '소설 하나', medium: 'novel', genre: '로맨스', episodes: [{ n: 1 }] }] });
  ok(cardsOf('webtoon').some(c => c.textContent.includes('15세 작품')) && !$$('#halls .card').some(c => c.textContent.includes('19세 작품')), '19세 작품(작품 단위)은 첫 화면에 안 보임');
  ok(cardsOf('novel').length === 1 && cardsOf('novel')[0].textContent.includes('소설 하나') && !cardsOf('webtoon').some(c => c.textContent.includes('소설 하나')), '소설(medium: novel)은 소설관에');
  w.NADO_CATALOG(JSON.parse(/NADO_CATALOG\((.*)\);/s.exec(fs.readFileSync(path.join(ROOT, 'webtoon', 'works', 'catalog.js'), 'utf8'))[1]));
  cardsOf('webtoon').find(c => c.textContent.includes('마지막 엘리베이터')).click();
  ok($('#work-dialog').open && $('#dialog-content .preview-cover') && $('#dialog-content').textContent.includes('시연용'), '가상 작품 → 소개 창(시연용)');
  $('#work-dialog .close').click();

  // 만드는 법 (시안 문구)
  ok($('#studio h2').textContent === '내 이야기의 첫 컷,나도 할 수 있다.' && $$('.process li').length === 3 && $$('.process li')[0].textContent.includes('Claude와 Markdown 원고'), '만드는 법: 세 단계');

  ok(!$('#plans') && !$$('.plan').length && !/9,900|요금제/.test(d.body.textContent), '나도컷은 독자 공간: 요금 안내 없음');
  ok([...$$('footer a')].some(a => a.href.includes('terms.html')) && $('#biz').hidden, '꼬리말: 이용약관 링크, 사업자 정보 칸은 자리표시라 숨김');
  ok([...$$('footer a')].some(a => a.href.endsWith('nadotool.com/faq.html#nadocut') && a.dataset.tip), '꼬리말: 도움말(나도툴 자주 묻는 질문의 나도컷 갈래) 링크와 말풍선');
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
  ok($('.brand span').textContent === 'NadoCut' && $('#feature-title').textContent === 'When therain stops' && $$('#hall-webtoon .card')[0].textContent.includes('When the rain stops') && $$('header nav a').map(a => a.textContent).join(',') === 'Webtoons,Novels,Videos' && $('#b-login').textContent === 'Sign in', '영어 화면 (작품 제목·관 이름·로그인)');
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
  {
    const nf = fs.readFileSync(path.join(out, '404.html'), 'utf8'), d = new JSDOM(nf).window.document;
    const keys = l => Object.keys(eval('(' + nf.match(/const I18N = (\{[\s\S]*?\n\});/)[1] + ')')[l]).sort().join();
    ok(nf.includes('<base href="/">') && [...d.querySelectorAll('a')].every(a => a.dataset.tipKey) && !/ title=/.test(nf) && keys('ko') === keys('en'), '묶기: 없는 주소 404.html (깊은 주소용 base, 모든 링크 말풍선, 한/영 짝)');
  }
  {
    const rd = f => fs.readFileSync(path.join(out, f), 'utf8'), ogOk = f => ['og:title', 'og:description', 'og:image" content="https://nadocut.com/assets/rain.jpg', 'og:url'].every(k => rd(f).includes(k));
    ok(rd('robots.txt').includes('Sitemap: https://nadocut.com/sitemap.xml') && /Disallow: \/points\.html/.test(rd('robots.txt')) && rd('sitemap.xml').includes('<loc>https://nadocut.com/webtoon/</loc>') && fs.existsSync(path.join(out, 'assets', 'rain.jpg')) && ogOk('index.html') && ogOk('webtoon/index.html'),
      '묶기: robots.txt·sitemap.xml, 첫 화면·웹툰관 공유 미리보기(og 제목·설명·그림)');
  }
  ok(!fs.existsSync(path.join(out, 'webtoon', 'PLAN.md')) && !fs.existsSync(path.join(out, 'webtoon', 'publish.js')), '묶기: 문서·게시 도구는 올리지 않음');
  fs.rmSync(out, { recursive: true, force: true });

  // 한 파일판: 목록·표지·그림을 안에 넣어 서버 없이
  const one = nb.single();
  const loads = [];
  class None extends ResourceLoader { fetch(u) { loads.push(u); return Promise.reject(new Error('x')); } }
  const s = open(one, new None());
  await wait(200);
  ok(s.errors.length === 0 && s.d.querySelector('.hero img').getAttribute('src').startsWith('data:image/jpeg;base64,') && [...s.d.querySelectorAll('#hall-webtoon a.card')].some(a => a.getAttribute('href') === 'webtoon/#nado-webtoon'), '한 파일판: 그림·작품 목록이 파일 안에');
  ok(!loads.some(u => /catalog\.js|assets\//.test(u)), '한 파일판: 바깥 파일을 부르지 않음');
  s.w.close();
})();
