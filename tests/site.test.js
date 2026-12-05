// 나도툴 홈페이지 (site/): 공통 머리줄(☰ 전체 메뉴·로그인)·꼬리말, 제품 쪽, 자주 묻는 질문(faq.json), 소식(news.json), 말풍선, 한/영, 이모지 없음
const { JSDOM, ResourceLoader } = require('jsdom');
const fs = require('fs'), path = require('path');
const SITE = path.join(__dirname, '..', 'site');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 80) => new Promise(r => setTimeout(r, ms));

class Local extends ResourceLoader {
  fetch(url) {
    const u = new URL(url);
    if (u.hostname !== 'localhost') return Promise.reject(new Error('바깥 ' + url));
    const f = path.join(SITE, decodeURIComponent(u.pathname));
    return fs.existsSync(f) ? Promise.resolve(fs.readFileSync(f)) : Promise.reject(new Error('없음 ' + url));
  }
}
async function open(file, query = '', lang = 'ko') {
  const errors = [];
  const dom = new JSDOM(fs.readFileSync(path.join(SITE, file), 'utf8'), {
    url: 'http://localhost/' + file + query, runScripts: 'dangerously', resources: new Local(), pretendToBeVisual: true,
    beforeParse(w) {
      w.localStorage.setItem('nado.lang', lang);
      w.matchMedia = () => ({ matches: false, addEventListener() {} });
      w.IntersectionObserver = class { observe() {} };
      w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
      w.HTMLDialogElement.prototype.close = function () { this.open = false; };
      w.fetch = async u => { if (String(u).endsWith('/v1/pricing') && global.MOCK_PRICING) return { ok: true, json: async () => global.MOCK_PRICING }; const f = path.join(SITE, String(u).split('?')[0]); if (!fs.existsSync(f)) return { ok: false, json: async () => ({}) }; const txt = fs.readFileSync(f, 'utf8'); return { ok: true, json: async () => JSON.parse(txt) }; };
      w.addEventListener('error', e => errors.push(e.message));
    },
  });
  await wait(250);
  const d = dom.window.document;
  return { w: dom.window, d, errors, $: s => d.querySelector(s), $$: s => [...d.querySelectorAll(s)] };
}
// 철칙 1: 누르거나 쓰는 모든 곳에 말풍선 (설정 칸의 체크 상자는 말풍선 있는 label 안)
const noTip = $$ => $$('a,button,summary,input,select').filter(e => !e.dataset.tip && !e.closest('label[data-tip]')).map(e => e.outerHTML.slice(0, 70));

(async () => {
  const PAGES = ['index.html', 'products.html', 'product.html', 'pricing.html', 'download.html', 'start.html', 'guide.html', 'faq.html', 'news.html', 'support.html', 'nadori.html', 'make.html', 'terms.html', 'privacy.html', '404.html'];
  for (const p of PAGES) {
    const s = await open(p, p === 'product.html' ? '?p=board' : '');
    const nt = noTip(s.$$);
    ok(s.errors.length === 0 && s.$('#b-menu') && s.$$('.mast nav a').length === 5 && s.$('#b-login') && s.$('.foot-grid') && s.$('#drawer') && nt.length === 0,
      `${p}: 오류 없음 · ☰ · 머리 메뉴 5 · 로그인 · 꼬리말 · 모든 버튼 말풍선 ${s.errors.join('|')} ${nt.join(' | ')}`);
    ok(s.d.title && !s.d.title.includes('title.'), `${p}: 쪽 제목 "${s.d.title}"`);
    s.w.close();
  }
  { // 검색엔진: robots.txt(결제 쪽 제외)·sitemap.xml에 공개 쪽 모두
    const sm = fs.readFileSync(path.join(SITE, 'sitemap.xml'), 'utf8'), rb = fs.readFileSync(path.join(SITE, 'robots.txt'), 'utf8');
    const miss = PAGES.filter(p => p !== '404.html').map(p => p === 'index.html' ? '' : p === 'product.html' ? 'product.html?p=board' : p).filter(p => !sm.includes(`<loc>https://nadotool.com/${p.replace(/&/g, '&amp;')}</loc>`));
    ok(miss.length === 0 && !sm.includes('pay.html') && /Disallow: \/pay\.html/.test(rb) && rb.includes('Sitemap: https://nadotool.com/sitemap.xml'), '검색엔진: sitemap.xml에 공개 쪽 모두, robots.txt는 결제 쪽 제외 ' + miss.join());
  }

  // 머리줄·전체 메뉴·로그인 (첫 화면)
  const h = await open('index.html');
  ok(h.$$('.mast nav a').map(a => a.textContent).join(',') === '제품,요금,다운로드,도움말,나도컷', '머리 메뉴: 제품·요금·다운로드·도움말·나도컷');
  const ctrl = [...h.$('.ctrl').children].filter(e => !e.hidden && e.id !== 'prefs');
  ok(ctrl[ctrl.length - 1].id === 'b-login' && h.$('#acct-wrap').hidden && h.$('#b-login').textContent === '로그인', '오른쪽 끝: 로그인 안 했으면 [로그인]');
  ok(h.$('#b-menu svg path') && !/[\u{1F300}-\u{1FAFF}]/u.test(h.$('#b-menu').innerHTML), '왼쪽 끝 ☰: 선 세 개 SVG (이모지 아님)');
  h.$('#b-menu').click();
  ok(!h.$('#drawer').hidden && h.$('#b-menu').getAttribute('aria-expanded') === 'true' && h.d.activeElement === h.$('#b-menu-close'), '☰ → 전체 메뉴 열림, 닫기 버튼에 포커스');
  ok(h.$$('#drawer section h3').map(e => e.textContent).join(',') === '제품,시작하기,요금,도움말,나도' && h.$$('#drawer a[href^="product.html?p="]').length === 8, '전체 메뉴: 제품·시작하기·요금·도움말·나도, 제품 8개');
  ok(['faq.html', 'news.html', 'support.html', 'download.html', 'guide.html', 'nadori.html', 'pricing.html#refund', 'terms.html', 'privacy.html'].every(u => h.$(`#drawer a[href="${u}"]`)), '전체 메뉴에 Q&A·소식·고객센터·다운로드·가이드·나도리·환불·약관·개인정보');
  h.$('#drawer').dispatchEvent(new h.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  ok(h.$('#drawer').hidden && h.d.activeElement === h.$('#b-menu'), 'Esc로 닫으면 ☰로 돌아감');
  h.w.localStorage.setItem('nadotool-account', JSON.stringify({ token: 't', email: 'writer@example.com' }));
  Object.assign(h.w.eval('nadoShell').me, { token: 't', email: 'writer@example.com' }); h.w.eval('nadoShell').render();
  ok(h.$('#b-login').hidden && !h.$('#acct-wrap').hidden && h.$('#acct-mail').textContent === 'writer@example.com' && h.$('#b-acct .face svg'), '로그인하면: 동그라미 사람 아이콘 + 구글 이메일');
  h.$('#b-acct').click();
  ok(!h.$('#acct-menu').hidden && h.$$('#acct-menu a,#acct-menu button').map(e => e.textContent).join(',') === '내 정보,요금제,로그아웃', '누르면 내 정보 · 요금제 · 로그아웃');
  h.$('#b-logout').click(); await wait();
  ok(!h.$('#b-login').hidden && h.$('#acct-wrap').hidden && !JSON.parse(h.w.localStorage.getItem('nadotool-account')).token, '로그아웃');
  ok(h.$$('#prod-strip .pcard').length === 8, '첫 화면: 제품 8개 줄');
  ok(h.$('[data-biz]').hidden, '사업자 정보 칸: 자리표시라 숨김');
  // 철칙 2: 번역 짝
  const I = h.w.eval('I18N'), ko = Object.keys(I.ko), en = Object.keys(I.en);
  const miss = ko.filter(k => !en.includes(k)).concat(en.filter(k => !ko.includes(k)));
  ok(miss.length === 0, `번역 짝: ko ${ko.length} / en ${en.length} ${miss.slice(0, 8).join(',')}`);
  h.w.eval("setLang('en')");
  ok(h.$$('.mast nav a').map(a => a.textContent).join(',') === 'Products,Pricing,Download,Help,NadoCut' && h.$('#b-login').textContent === 'Sign in' && h.$$('#prod-strip .pcard')[0].textContent.includes('NadoBoard'), '영어 화면 (메뉴·로그인·제품 카드)');
  h.w.close();

  // 제품 쪽
  const ps = await open('products.html');
  ok(ps.$$('#prod-groups .pcard').length === 8 && ps.$$('#prod-groups h2').length === 3, '전체 제품: 만들기·잇기·독자에게, 8개');
  ps.w.close();
  for (const id of ['board', 'viewer', 'video', 'memo', 'cloud', 'ai', 'novel', 'publish']) {
    const p = await open('product.html', '?p=' + id);
    ok(p.$('#product h1') && p.$$('.feats article').length >= 3 && p.$$('#product .pgrid .pcard').length === 7 && p.d.title.includes(p.$('#product h1').firstChild.textContent), `제품 소개: ${p.$('#product h1')?.firstChild.textContent} (할 수 있는 것 ${p.$$('.feats article').length}개, 다른 제품 7)`);
    p.w.close();
  }
  const bad = await open('product.html', '?p=nothing');
  ok(bad.$('#product .lead') && bad.$('#product a[href="products.html"]'), '없는 제품이면 안내 + 전체 제품 링크');
  bad.w.close();

  // 자주 묻는 질문 (faq.json)
  const faqJson = JSON.parse(fs.readFileSync(path.join(SITE, 'faq.json'), 'utf8'));
  ok(faqJson.items.every(i => faqJson.cats.some(c => c.id === i.cat) && i.ko.q && i.ko.a && i.en.q && i.en.a), 'faq.json: 모든 질문에 갈래·한국어·영어');
  ok(['install', 'account', 'cloud', 'credits', 'policy', 'format', 'myai', 'save', 'nadocut'].every(c => faqJson.items.some(i => i.cat === c)), 'faq.json: 설치·로그인·클라우드·크레딧·정책·형식·내 AI·저장·나도컷 갈래');
  const f = await open('faq.html');
  ok(f.$$('#list .qa').length === faqJson.items.length && f.$$('#faq-cats button').length === faqJson.cats.length + 1, `자주 묻는 질문: ${faqJson.items.length}개, 갈래 ${faqJson.cats.length} + 전체`);
  f.$$('#faq-cats button').find(b => b.dataset.cat === 'cloud').click();
  ok(f.$$('#list .qa').length === faqJson.items.filter(i => i.cat === 'cloud').length && f.$('#faq-cats [data-cat=cloud]').getAttribute('aria-pressed') === 'true', '갈래 고르기: 클라우드만');
  f.$$('#faq-cats button')[0].click();
  const q = f.$('#faq-q'); q.value = '환불'; q.dispatchEvent(new f.w.Event('input'));
  ok(f.$$('#list .qa').length >= 1 && f.$$('#list .qa').every(e => e.textContent.includes('환불')), '찾기: "환불"');
  q.value = '없는낱말쿵'; q.dispatchEvent(new f.w.Event('input'));
  ok(f.$('#list .empty'), '찾는 것이 없으면 안내');
  f.w.close();
  ok(['.nado-backup', 'assets', '_2', 'zip'].every(w => faqJson.items.some(i => i.cat === 'save' && i.ko.a.includes(w))), 'faq.json: 나도보드 저장 갈래(백업·assets·번호 붙이기·zip)');

  // 사용법: 한눈에 보는 작업 순서 (시놉시스 → 목차·씬·컷 → 프롬프트 → 그림 → 웹툰뷰어 → 나도컷)
  const gd = await open('guide.html');
  const wf = gd.$$('#flow .wf-flow a');
  ok(wf.length === 6 && wf.every(a => a.dataset.tip && gd.$(a.getAttribute('href')) && a.querySelector('img[src^="assets/nadori/"]')), '작업 순서 6칸: 말풍선·나도리 그림·자세한 단계로 가는 링크');
  ok(gd.$('#save a[href="faq.html#save"]'), '가이드 저장 설명에서 자주 묻는 질문 저장 갈래로');
  gd.w.close();

  // 업데이트 소식 (news.json)
  const newsJson = JSON.parse(fs.readFileSync(path.join(SITE, 'news.json'), 'utf8'));
  const n = await open('news.html');
  ok(n.$$('.nitem').length === newsJson.items.length && n.$('.nday time').getAttribute('datetime') === newsJson.items.map(i => i.date).sort().reverse()[0], `소식: ${newsJson.items.length}개, 새것이 위`);
  n.w.close();

  // 다운로드: 받을 수 있는 파일은 실제로 있고, 아직 없는 것은 버튼 대신 소식 링크
  const dl = await open('download.html');
  const files = dl.$$('a[download]').map(a => a.getAttribute('href'));
  ok(dl.$('#dl-now #pc a[download]') && dl.$('#pc a[download] ~ .wininst') && dl.$$('#pc .wininst li').length === 3 && dl.$('#pc .wininst').textContent.includes('[추가 정보]') && dl.$('#pc .wininst').textContent.includes('[실행]') && dl.$('#pc .wininst').textContent.includes('[계속]') && dl.$('#pc .wininst').textContent.includes('스마트 앱 컨트롤') && dl.$('#pc .wininst a[href="support.html"]').dataset.tip && dl.$('#pc .wininst a[href="faq.html#install"]').dataset.tip && dl.$('#pc .meta').textContent.includes('0.1.11') && dl.$$('#dl-soon .dlc').map(c => c.id).join() === 'tablet,memo,ipad,mac' && dl.$$('#dl-soon .dlc a').every(a => a.getAttribute('href') === 'news.html' && !a.hasAttribute('download')) && !dl.$('#dl-soon').hidden && dl.$('#dl-soon h2').textContent === '개발 중',
    '다운로드: 윈도우 설치판은 지금 받기(0.1.11·PC 보호 창 안내), 태블릿·나도메모·아이패드·맥은 개발 중 칸(소식 링크)');
  ok(files.join(',') === ['pc', 'board-html', 'board-zip', 'skill'].map(k => 'https://nado-api.atr2023korea.workers.dev/v1/dl/' + k).join(',') && ['nadoboard.html', 'nadoboard-0.2.0.zip', 'nadoconti-skill.zip'].every(x => fs.existsSync(path.join(SITE, 'download', x))), '다운로드: 나도 서버 주소(/v1/dl/*) → site/download/의 실제 파일');
  // SHA-256: 자리표시(빈 값)면 숨김, 64글자 값을 넣으면 버튼 아래에 값·확인법(PowerShell Get-FileHash) 한 줄
  const dlSrc = fs.readFileSync(path.join(SITE, 'data/downloads.js'), 'utf8');
  // 릴리스 때 넣은 값(64글자)은 버튼 아래에 소문자로 보이고, 값을 비우면 줄을 숨긴다
  const shaVal = (dlSrc.match(/NADO_DL_SHA256 = \{ pc: '([0-9A-Fa-f]*)' \}/) || [])[1];
  ok(shaVal !== undefined && (shaVal === '' ? dl.$('#pc .sha').hidden : (shaVal.length === 64 && !dl.$('#pc .sha').hidden && dl.$('#pc .sha .hash').textContent === shaVal.toLowerCase())) && dl.$('#pc .sha').textContent.includes('Get-FileHash NadoBoard-Setup.exe -Algorithm SHA256'), 'SHA-256: 넣은 값이면 보이고(소문자), 빈 값이면 숨김');
  const fakeSha = 'ab'.repeat(32);
  dl.w.eval('{' + dlSrc.replace(/pc: '[0-9A-Fa-f]*' \}/, "pc: '" + fakeSha.toUpperCase() + "' }") + '}');
  ok(!dl.$('#pc .sha').hidden && dl.$('#pc .sha .hash').textContent === fakeSha && dl.$('#pc .sha .hash').dataset.tip && /바뀌지 않았는지/.test(dl.$('#pc .sha').textContent), 'SHA-256 값을 넣으면 버튼 아래에 보임 (소문자, 말풍선)');
  // 이용약관: 토스페이먼츠 심사 문구(그대로), 양도 금지, 7일 환불, 충전 경로
  const termsSrc = fs.readFileSync(path.join(SITE, 'terms.html'), 'utf8');
  ok(termsSrc.includes('충전된 포인트의 이용기간과 환불가능기간은 결제시점으로부터 1년 이내로 제한됩니다') && /id="points"/.test(termsSrc) && /양도/.test(termsSrc) && termsSrc.includes('https://nadocut.com/points.html') && /id="refund"[^\n]*#points/.test(termsSrc), '이용약관: 독자 포인트 장(1년 문구 그대로·양도 금지·충전 경로, 환불 조항에서 이어짐)');
  // 핵심 대사 (12-05): 가이드 2·3단계와 FAQ가 편집기 문구(칸 이름·추천 안내·목차 뒤 알림)와 같다
  const gk = await open("guide.html");
  const faqJ = JSON.parse(fs.readFileSync(path.join(SITE, 'faq.json'), 'utf8'));
  ok(gk.$('#s2').textContent.includes('[핵심 대사]') && gk.$('#s2').textContent.includes('추천: 꼭 나오게 하고 싶은 핵심 대사를 적어 두면 AI가 그 대사가 터질 화를 잡아 목차를 짜요.') && gk.$('#s2').textContent.includes('[핵심 대사 적기]') && gk.$('#s3').textContent.includes("'- 핵심 대사:'")
    && faqJ.items.some(i => i.ko.q === '꼭 넣고 싶은 대사가 있는데 목차에 반영되나요?' && i.ko.a.includes('예) 그건 네 그림이 아니야. (중반, 서연이 민수에게)') && i.en.a.includes('Key line')), '핵심 대사: 가이드 2·3단계·FAQ가 편집기 문구와 같음');
  gk.w.close();
  const st = await open('start.html');
  ok(st.$$('a[download]').length === 3 && st.$$('a[download]').every(a => a.getAttribute('href').startsWith('https://nado-api.atr2023korea.workers.dev/v1/dl/')), '설치 쪽 내려받기 3곳도 나도 서버 주소');
  st.w.close();
  ok(['tablet', 'memo', 'ipad', 'mac'].every(id => dl.$('#' + id) && !dl.$('#' + id + ' a[download]')), '태블릿·나도메모·아이패드·맥: 개발 중 (눌러도 안 되는 받기 버튼 없음)');
  dl.w.close();

  // 요금: 숫자는 server/pricing.js에서 만든 data/plans.js 그대로, 헤비 업로더 표에 크레딧(채워지는 양·30일 합계)
  ok(fs.readFileSync(path.join(SITE, 'data', 'plans.js'), 'utf8').replace(/\r\n/g, '\n') === require('../tools/build-site-plans').text(), '요금 숫자(site/data/plans.js)가 server/pricing.js와 같음 (다르면 node tools/build-site-plans.js)');
  const PR = require('../server/pricing');
  for (const lang of ['ko', 'en']) {
    const pr = await open('pricing.html', '', lang);
    const rows = k => pr.$$(`tbody[data-heavy="${k}"] tr`).map(tr => [...tr.children].map(td => td.textContent));
    const wt = rows('webtoon'), vd = rows('video');
    const d1 = wt.find(r => r[2].includes('780') && !r[3].includes(lang === 'ko' ? '약' : 'about'));
    ok(wt.length === 4 && vd.length === 4 && wt.every(r => r.length === 5) && pr.$$('.price-tbl thead th').length === 10, `요금(${lang}): 웹툰·영상 표 4줄씩, 칸 5개(크레딧·30일 합계 포함)`);
    ok(d1 && d1[3] === (PR.EPISODE.webtoon * 30).toLocaleString('en') && wt[0][2].includes(String(PR.EPISODE.webtoon)) && vd[0][2].includes(String(PR.EPISODE.video)), `요금(${lang}): 웹툰 하루 1편 30일 ${(PR.EPISODE.webtoon * 30).toLocaleString('en')}, 주 1편 ${PR.EPISODE.webtoon}, 영상 주 1편 ${PR.EPISODE.video}`);
    ok(!/\{\w+\}/.test(pr.$('main').textContent) && pr.$('main').textContent.includes(String(PR.PLANS.basic.monthlyCredits)), `요금(${lang}): 자리표시 {..} 남지 않고 기본 ${PR.PLANS.basic.monthlyCredits}크레딧`);
    ok(pr.$$('.price-tbl th[tabindex]').every(th => th.dataset.tip), `요금(${lang}): 크레딧 머리 칸 말풍선`);
    pr.w.close();
  }

  // 서버 값(관리자가 바꾼 요금)이 오면 그걸로 다시 그림
  const PRS = JSON.parse(JSON.stringify({ plans: PR.PLANS, episode: PR.EPISODE, packs: PR.PACKS, imageTiers: PR.IMAGE_TIERS }));
  PRS.plans.basic.monthlyCredits = 333; PRS.plans.webtoon_d1.allowance = 1000;
  global.MOCK_PRICING = PRS;
  const prs = await open('pricing.html'); await wait(150);
  ok(prs.$('main').textContent.includes('매달 333크레딧') && prs.$$('tbody[data-heavy="webtoon"] tr').some(tr => tr.children[3].textContent === '30,000'), '요금: 서버(/v1/pricing) 값이 바뀌면 홈페이지에 바로 반영');
  prs.w.close(); global.MOCK_PRICING = null;

  // 나도리
  const nr = await open('nadori.html');
  ok(nr.$$('img').every(i => fs.existsSync(path.join(SITE, i.getAttribute('src'))) && i.alt) && nr.$$('.faces figure').length === 6, '나도리: 그림 파일·대체 글, 표정 6가지');
  nr.w.close();

  // 이모지 금지 (단색 선 아이콘이나 글자만), 만든 사람 이름 없음(철칙 5)
  const texts = fs.readdirSync(SITE).filter(x => /\.(html|js|json|css)$/.test(x)).concat(fs.readdirSync(path.join(SITE, 'data')).map(x => 'data/' + x));
  const emoji = texts.filter(x => /\p{Emoji_Presentation}/u.test(fs.readFileSync(path.join(SITE, x), 'utf8')));
  ok(emoji.length === 0, '이모지 없음 ' + emoji.join(','));
})();
