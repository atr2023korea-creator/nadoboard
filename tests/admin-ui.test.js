// 관리자 화면 (admin/index.html + app.js): 실제 서버 코드(core.js + admin.js)로 끝까지 —
// 시험 서버 이메일 로그인 → OTP → 메뉴, 모든 버튼·메뉴·표 머리 말풍선, 한국어 먼저·영어 짝, 이모지·title 툴팁 없음, 검색엔진 제외,
// 이메일 가림·전체 보기, 크레딧 조정(가운데 확인 창), 오류는 가운데 창, 직원은 돈 버튼이 안 보임
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const { createApp } = require('../server/core');
const { createStore } = require('../server/store');
const { createMockPay } = require('../server/payments/mock');
const { totp, newOtpSecret } = require('../server/admin');
const mock = require('../server/providers/mock');
const ROOT = path.join(__dirname, '..', 'admin');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), js = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 30) => new Promise(r => setTimeout(r, ms));
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{1F000}-\u{1F2FF}]/u;

(async () => {
  /* 1. 파일 규칙 */
  ok(!EMOJI.test(html) && !EMOJI.test(js), '이모지 없음 (선 아이콘만)');
  ok(!/\stitle=/.test(html) && !/['"]title['"]\s*:/.test(js.replace(/title:\s*t\(|title: n\.id|\{ title, /g, '')) && !/\.title\s*=/.test(js.replace(/document\.title\s*=/, '')), '브라우저 기본 title 툴팁 안 씀');
  ok(/<meta name="robots" content="noindex, nofollow, noarchive">/.test(html) && /Disallow: \//.test(fs.readFileSync(path.join(ROOT, 'robots.txt'), 'utf8')) && /X-Robots-Tag: noindex/.test(fs.readFileSync(path.join(ROOT, '_headers'), 'utf8')), '검색엔진 제외 (메타·robots.txt·머리값)');
  ok(/script-src 'self' https:\/\/accounts\.google\.com\/gsi\/client;/.test(html) && /frame-ancestors 'none'/.test(fs.readFileSync(path.join(ROOT, '_headers'), 'utf8')), '엄격한 CSP (스크립트는 이 화면과 구글 로그인만, 다른 사이트에 끼우기 금지)');
  ok(!/\.innerHTML|insertAdjacentHTML|outerHTML\s*=/.test(js), '사용자 데이터를 HTML로 넣지 않음 (innerHTML 없음)');
  ok(!/atr2023korea@|igokim|대표자\s*:/.test(html + js), '개인 정보 없음 (철칙 5)');

  /* 2. 서버 + 화면 */
  const s1 = newOtpSecret(), s2 = newOtpSecret();
  const store = createStore(), pg = createMockPay();
  let h = createApp({ store, providers: { text: mock, image: { mock } }, dev: true, payProvider: pg, cloud: { handle: async () => new Response('{}'), used: () => 1536 * 1024 ** 2 }, adminKey: 'k', admins: `boss@example.com|owner|${s1};staff@example.com|staff|${s2}` });
  // 회원 하나 (가리기 확인용)
  const st = await (await h(new Request('http://x/v1/auth/start', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'writer.kim@example.com' }) }))).json();
  await h(new Request('http://x/v1/auth/verify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'writer.kim@example.com', code: st.devCode }) }));

  await h(new Request('http://x/v1/dl/skill', { headers: { 'cf-ipcountry': 'KR' } })); await h(new Request('http://x/v1/dl/skill', { headers: { 'cf-ipcountry': 'KR' } })); await h(new Request('http://x/v1/dl/board-html', { headers: { 'cf-ipcountry': 'US' } }));

  async function open(lang = 'ko') {
    const dom = new JSDOM(html.replace('<script src="app.js"></script>', () => '<script>' + js.replace(/<\/script>/g, () => '<\\/script>') + '</script>'), {
      runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://admin.nadotool.com/',
      beforeParse(w) {
        w.localStorage.setItem('nado-admin-api', JSON.stringify('http://localhost:8787'));
        w.localStorage.setItem('nado-admin-lang', JSON.stringify(lang));
        w.fetch = async (url, o = {}) => {
          const r = await h(new Request('http://x' + url.replace(/^https?:\/\/[^/]+/, ''), { method: o.method || 'GET', headers: o.headers, body: o.body }));
          const j = await r.json();
          return { ok: r.ok, status: r.status, json: async () => j };
        };
        w.Element.prototype.scrollIntoView = () => { };
      },
    });
    return dom.window;
  }
  async function signIn(w, email, secret) {
    const $ = q => w.document.querySelector(q);
    $('#devEmail').value = email; $('#bDevSend').click(); await wait();
    $('#bDevVerify').click(); await wait();
    $('#otp').value = totp(secret, Date.now()); $('#bOtp').click(); await wait(80);
  }
  const dlg = w => [...w.document.querySelectorAll('.dim .dlg')].pop() || null; // 맨 위 창
  const okDlg = async w => { dlg(w).querySelector('.btns button.primary').click(); await wait(60); };
  const untipped = w => [...w.document.querySelectorAll('#app:not([hidden]) a, #app:not([hidden]) button, #login:not([hidden]) button, .dim button, th, .dim input, .dim select, .dim textarea, main input, main select')].filter(el => !el.closest('[hidden]') && !(el.dataset.tip || el.closest('[data-tip]')));

  const w = await open();
  const $ = q => w.document.querySelector(q), $$ = q => [...w.document.querySelectorAll(q)];
  await wait();
  ok(!$('#login').hidden && $('#app').hidden && !$('#devLogin').hidden && $('h1').textContent === '나도 관리자', '처음엔 로그인 화면 (시험 서버면 이메일 로그인 칸)');
  ok(untipped(w).length === 0, '로그인 화면 버튼 모두 말풍선');
  // OTP 틀림 → 가운데 창
  $('#devEmail').value = 'boss@example.com'; $('#bDevSend').click(); await wait(); $('#bDevVerify').click(); await wait();
  ok(!$('#step2').hidden && $('#who2').textContent.includes('boss@example.com'), '이메일 로그인 뒤 OTP 단계');
  $('#otp').value = '12345'; $('#bOtp').click(); await wait(60);
  ok(dlg(w) && dlg(w).classList.contains('err') && /OTP 6자리가 맞지 않습니다/.test(dlg(w).textContent), 'OTP가 틀리면 화면 가운데 오류 창');
  await okDlg(w);
  $('#otp').value = totp(s1, Date.now()); $('#bOtp').click(); await wait(100);
  ok(!$('#app').hidden && $('#login').hidden && $('#meEmail').textContent === 'boss@example.com', 'OTP가 맞으면 관리자 화면');
  const navs = $$('#nav button').map(b => b.dataset.page);
  ok(navs.join() === 'dash,users,passes,pricing,orders,settle,funds,notices,apps,log', '메뉴: 켜진 기능만 (게시 서버가 안 붙어 있으면 나도컷 게시 없음)');
  ok($$('.tile').length === 10 && /회원/.test($('main').textContent) && /클라우드 쓴 양/.test($('main').textContent), '대시보드 타일 (클라우드 쓴 양 포함)');

  // 윗줄: 접속자·작가 수익·내려받기·1위 나라 (모든 화면)
  const bar = $('#statbar');
  ok(!bar.hidden && $$('#statbar .stat').length === 4 && /지금 접속/.test(bar.textContent) && /작가 수익/.test(bar.textContent) && /3회/.test(bar.textContent) && /대한민국 2회/.test(bar.textContent), '윗줄: 접속자·작가 수익·내려받기 3회·1위 나라 대한민국');
  ok(!/null|undefined/.test(bar.textContent) && $$('#statbar .stat').every(x => x.dataset.tip && x.tabIndex === 0), '윗줄 수치마다 말풍선 (키보드로도)');
  ok($$('.panel .brow').length === 4 && /대한민국/.test($('.panel .brow').textContent), '대시보드: 나라별·제품별 내려받기 막대');
  // 외부 AI 잔액 게이지
  await new Promise(r => setTimeout(r, 10));
  await h(new Request('http://x/v1/admin/funds', { method: 'POST', headers: { authorization: 'Admin k', 'content-type': 'application/json' }, body: JSON.stringify({ provider: 'anthropic', usd: 133, expiring: { usd: 118, at: Date.now() + 19 * 86400000 } }) }));
  w.NadoAdmin.go('funds'); await wait(100);
  const cards = $$('.gcard');
  ok(cards.length === 3 && cards.every(c => c.querySelector('svg.gauge')) && /\$133\.00/.test(cards[0].textContent) && /100%/.test(cards[0].textContent) && /\$118\.00/.test(cards[0].textContent), '잔액 게이지 3개 (원형), Anthropic $133·100%·사라질 $118');
  const links = $$('.gcard a.topup');
  ok(links.length === 3 && links.map(a => a.href).join() === 'https://platform.claude.com/settings/billing,https://fal.ai/dashboard/usage-billing/credits,https://wavespeed.ai/top-up' && links.every(a => a.target === '_blank' && /noopener/.test(a.rel) && a.dataset.tip), '게이지 아래 업체 결제 페이지 링크 (새 창, 말풍선)');
  ok(/잔액을 모릅니다/.test(cards[1].textContent) && cards[1].querySelector('circle.bar') === null, '모르는 잔액은 게이지를 비우고 적는 법 안내');

  // 모든 화면을 돌며 말풍선 확인
  const pages = ['dash', 'users', 'passes', 'pricing', 'orders', 'settle', 'funds', 'notices', 'apps', 'log'];
  let bad = [];
  for (const p of pages) { w.NadoAdmin.go(p); await wait(80); bad = bad.concat(untipped(w).map(el => p + ':' + (el.textContent || el.tagName))); if (dlg(w)) { bad.push(p + ':오류창 ' + dlg(w).textContent); await okDlg(w); } }
  ok(bad.length === 0, '모든 화면의 버튼·메뉴·표 머리·입력칸에 말풍선' + (bad.length ? ' — 없음: ' + bad.slice(0, 5).join(' | ') : ''));

  // 말풍선 보이기·끄기
  $('#bSettings').dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true }));
  ok(!$('#tip').hidden && $('#tip b').textContent === '설정', '마우스를 올리면 말풍선 (첫 줄 이름)');
  w.NadoAdmin.S.tips = false;
  $('#bSettings').dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true }));
  ok($('#tip').hidden, '설정에서 끄면 말풍선 안 나옴');
  w.NadoAdmin.S.tips = true;
  $('#bSettings').dispatchEvent(new w.FocusEvent('focusin', { bubbles: true }));
  ok(!$('#tip').hidden, '키보드로 이동해도 말풍선');

  // 회원: 가린 이메일 → 자세히 → 전체 보기(열람 기록) → 크레딧 조정(가운데 확인 창)
  w.NadoAdmin.go('users'); await wait(80);
  const row = $$('main tbody tr').find(tr => tr.textContent.includes('wr****@example.com'));
  ok(row && !$('main').textContent.includes('writer.kim@'), '회원 목록: 이메일은 가려서');
  ok($$('main th').some(th => th.textContent === '클라우드' && th.dataset.tip) && row.querySelector('.tag.bad') && row.textContent.includes('1.5GB / 1.0GB'), '회원 목록: 클라우드 쓴 양 / 용량 (90% 넘으면 빨강, 말풍선)');
  row.click(); await wait(80);
  ok(/회원 자세히/.test($('.detail').textContent) && !$('.detail').textContent.includes('writer.kim@'), '회원 자세히 (아직 가림)');
  $$('.detail button').find(b => b.textContent === '전체 이메일 보기').click(); await wait();
  ok(/관리자 기록에 남습니다/.test(dlg(w).textContent), '전체 보기 전에 열람 기록 안내 창');
  await okDlg(w); await wait(60);
  ok($('.detail').textContent.includes('writer.kim@example.com'), '전체 이메일 보임');
  $$('.detail button').find(b => b.textContent === '크레딧 조정').click(); await wait();
  dlg(w).querySelector('#f_amount').value = '70'; await okDlg(w);
  ok(dlg(w) && /사유.*칸을 채워 주세요/.test(dlg(w).textContent), '사유 없으면 가운데 창으로 알림');
  await okDlg(w); await wait();
  dlg(w).querySelector('#f_reason').value = '오류 보상'; await okDlg(w);
  ok(dlg(w) && /\+70/.test(dlg(w).textContent) && dlg(w).querySelector('button.danger'), '위험한 행동은 가운데 확인 창 (빨간 확인 버튼)');
  await okDlg(w); await wait(100);
  ok(store.balance('writer.kim@example.com') === 120 && store.ledgerOf('writer.kim@example.com', 1)[0].note === '오류 보상', '크레딧 조정이 서버 장부에 반영');
  // 출시 점검(실제 크롬에서 찾음): 영어 키 대신 한국어 이름, 고친 뒤 회원 목록도 새로
  const row2 = $$('main tbody tr').find(tr => tr.textContent.includes('wr****@example.com'));
  ok(row2 && row2.textContent.includes('120') && /관리자 조정/.test($('.detail').textContent) && !/\badmin_adjust\b|\bsettle\b/.test($('.detail').textContent), '크레딧 조정 뒤 회원 목록 크레딧도 새로, 장부 종류는 한국어');
  ok(!$$('main tbody tr').some(tr => /\t?\b(free|basic)\b/.test(tr.children[2] && tr.children[2].textContent)), '회원 목록 요금제는 한국어 이름 (free·basic 아님)');

  // 이용권 발행 → 코드 원문 한 번
  w.NadoAdmin.go('passes'); await wait(80);
  $$('main h2 button').find(b => b.textContent === '이용권 발행').click(); await wait();
  dlg(w).querySelector('#f_count').value = '2'; await okDlg(w); await wait(60);
  ok(dlg(w) && (dlg(w).querySelector('.codes').textContent.match(/NADO-/g) || []).length === 2 && untipped(w).length === 0, '이용권 발행: 코드 원문 창 (복사 버튼 말풍선)');
  await okDlg(w); await wait(80);
  ok($$('main tbody tr').length === 2, '이용권 목록');

  // 기한 늘리기: 안 쓴 이용권 번호가 미리 채워지고, 기본 5년(1827일)
  const xb = $$('main h2 button').find(b => b.textContent === '기한 늘리기');
  ok(xb && /발행일부터/.test(xb.dataset.tip), '[기한 늘리기] 버튼 (대표, 말풍선)');
  xb.click(); await wait();
  ok(dlg(w).querySelector('#f_ids').value.split(' ').length === 2 && dlg(w).querySelector('#f_redeemDays').value === '1827' && untipped(w).length === 0, '기한 늘리기 창: 안 쓴 번호 2개, 기본 1827일');
  await okDlg(w); await wait(80);
  ok(dlg(w) && /2개의 기한을 늘렸습니다/.test(dlg(w).textContent), '기한 늘리기 결과 창');
  await okDlg(w); await wait(80);
  ok(store.passes().every(([, p]) => p.redeemBy === p.createdAt + 1827 * 86400000), '서버에 5년으로 반영');
  // 자유이용권: [용도]에서 '베타테스터'를 고르면 칸이 채워짐 → 발행 → 목록에 '무제한 (하루 1,000)'
  $$('main h2 button').find(b => b.textContent === '이용권 발행').click(); await wait();
  const pre = dlg(w).querySelector('#f_preset');
  ok(pre && [...pre.options].some(o => /베타테스터/.test(o.textContent)) && [...dlg(w).querySelector('#f_type').options].some(o => o.textContent === '자유이용권') && untipped(w).length === 0, '발행 창: 용도·자유이용권·요금제·하루 한도 칸 (모두 말풍선)');
  pre.value = 'beta'; pre.dispatchEvent(new w.Event('change'));
  ok(dlg(w).querySelector('#f_type').value === 'free' && dlg(w).querySelector('#f_days').value === '30' && dlg(w).querySelector('#f_daily').value === '1000', '용도를 고르면 종류·날·하루 한도가 채워짐');
  dlg(w).querySelector('#f_count').value = '3'; await okDlg(w); await wait(60);
  ok(dlg(w) && (dlg(w).querySelector('.codes').textContent.match(/NADO-/g) || []).length === 3, '자유이용권 3장 코드 원문 창');
  await okDlg(w); await wait(80);
  ok(store.passes().filter(([, p]) => p.type === 'free' && p.days === 30 && p.daily === 1000 && p.plan === 'pass').length === 3, '서버에 자유이용권 30일·하루 1000으로 저장');
  ok($$('main tbody tr').filter(tr => /자유이용권/.test(tr.textContent) && tr.textContent.includes('무제한 (하루 1,000)')).length === 3, '목록에 자유이용권·무제한 (하루 1,000)');

  // 앱 새 판 (OPS.md 9장): 태블릿·PC 두 줄, 대표는 [고치기] → 저장, '꼭 받기'는 빨간 확인 창을 한 번 더
  w.NadoAdmin.go('apps'); await wait(80);
  ok($$('main tbody tr').length === 2 && /안드로이드 태블릿/.test($('main tbody').textContent) && /윈도우 PC/.test($('main tbody').textContent) && untipped(w).length === 0, '앱 새 판 화면: 태블릿·PC 두 줄 (말풍선)');
  $$('main tbody tr')[0].querySelector('button').click(); await wait();
  dlg(w).querySelector('#f_version').value = '1.0.2'; dlg(w).querySelector('#f_code').value = '102';
  dlg(w).querySelector('#f_url').value = 'https://github.com/example/nado/releases/download/v1.0.2/nado.apk';
  dlg(w).querySelector('#f_notes').value = '버그 고침'; dlg(w).querySelector('#f_notesEn').value = 'Bug fixes';
  dlg(w).querySelector('#f_force').checked = true;
  ok(untipped(w).length === 0, '앱 새 판 고치기 창 칸 모두 말풍선');
  await okDlg(w);
  ok(dlg(w) && /꼭 받아야/.test(dlg(w).textContent) && dlg(w).querySelector('button.danger'), '꼭 받기는 빨간 확인 창');
  await okDlg(w); await wait(80);
  const tab = store.getMeta('app:latest:tablet');
  ok(tab && tab.version === '1.0.2' && tab.code === 102 && tab.force === true && tab.notesEn === 'Bug fixes', '서버에 태블릿 새 판 저장 (꼭 받기)');
  ok(/1\.0\.2/.test($('main tbody').textContent) && $('main tbody .tag.bad'), '목록에 새 판·꼭 받기 표시');
  // 꼭 받기를 끄면 확인 창 없이 바로 저장
  $$('main tbody tr')[0].querySelector('button').click(); await wait();
  dlg(w).querySelector('#f_force').checked = false; await okDlg(w); await wait(80);
  ok(!dlg(w) && store.getMeta('app:latest:tablet').force === false, '꼭 받기 끄기는 바로 저장');

  // 요금제: 칸을 고치고 [바꾼 값 저장] → 바뀌는 것 비교 창(가운데, 사유) → 저장
  w.NadoAdmin.go('pricing'); await wait(80);
  ok(!/결제 서버가 아직/.test($('main').textContent) && untipped(w).length === 0, '요금제 화면: 결제 연결됨(미연결 경고 없음), 모든 칸 말풍선');
  const krwIn = $$('main input[type=number]').find(el => el.getAttribute('aria-label') === '기본 · 요금');
  ok(krwIn && krwIn.value === '9900' && /기본값 9,900/.test(krwIn.dataset.tip), '기본 요금 칸 (말풍선에 기본값)');
  krwIn.value = '12000';
  $$('main h2 button').find(b => b.textContent === '바꾼 값 저장').click(); await wait(80);
  ok(dlg(w) && /바뀌는 것 비교/.test(dlg(w).textContent) && /9,900/.test(dlg(w).textContent) && /12,000/.test(dlg(w).textContent) && /다음 결제일부터/.test(dlg(w).textContent) && dlg(w).querySelector('button.danger') && untipped(w).length === 0, '바뀌는 것 비교 창 (지금 → 바뀐 뒤, 구독자 규칙 안내)');
  dlg(w).querySelector('#f_reason').value = '시험'; await okDlg(w); await wait(100);
  ok(store.getMeta('pr').plans.basic.krw === 12000, '저장 → 서버 요금표에 반영');

  // 작가 정산: [수수료 맞추기] → 정산 자료 붙여 넣기 → 가운데 확인 → 결과
  store.addPointRow({ at: Date.now(), email: 'reader@x', kind: 'charge', lot: 'lot_u1', source: 'kr_pg', points: 100, krw: 10000, fee: 340, fx: 0, ref: 'ord_u1', until: Date.now() + 365 * 86400000 });
  w.NadoAdmin.go('settle'); await wait(80);
  const fb = $$('main h2 button').find(b => b.textContent === '수수료 맞추기');
  ok(fb && /정산 자료/.test(fb.dataset.tip), '[수수료 맞추기] 버튼 (대표, 말풍선)');
  fb.click(); await wait();
  dlg(w).querySelector('#f_items').value = 'ord_u1\t250\n"ord_x", "1,200원"\n';
  dlg(w).querySelector('#f_reason').value = '시험 정산서';
  ok(untipped(w).length === 0, '수수료 맞추기 창 말풍선');
  await okDlg(w); await wait(60);
  ok(dlg(w) && /2건/.test(dlg(w).textContent) && dlg(w).querySelector('button.danger'), '가운데 확인 창 (2건, 빨간 확인)');
  await okDlg(w); await wait(100);
  ok(dlg(w) && /고침 1건/.test(dlg(w).textContent) && /ord_x/.test(dlg(w).textContent), '결과 창: 고친 것·못 찾은 주문 번호');
  await okDlg(w); await wait(80);
  ok(store.allPointRows().some(r => r.kind === 'fee_fix' && r.lot === 'lot_u1' && r.fee === 250), '서버 장부에 수수료 맞춤 반영');

  // 기록
  w.NadoAdmin.go('log'); await wait(80);
  ok(/크레딧 조정/.test($('main').textContent) && /이메일 열람/.test($('main').textContent) && /bo\*\*\*\*@example.com/.test($('main').textContent), '기록 화면: 관리자 행동 (누가는 가려서)');

  // 영어판
  w.NadoAdmin.S.lang = 'en'; w.NadoAdmin.apply(); w.NadoAdmin.go('dash'); await wait(80);
  ok($$('#nav button')[0].textContent === 'Dashboard' && $('#bSettings').dataset.tip.startsWith('Settings'), '영어판');
  const { ko, en } = w.NadoAdmin.I18N;
  const miss = Object.keys(ko).filter(k => !(k in en)).concat(Object.keys(en).filter(k => !(k in ko)));
  ok(!miss.length && Object.keys(ko).length === Object.keys(en).length, '번역 짝 (ko/en 같은 개수: ' + Object.keys(ko).length + ')' + (miss.length ? ' 빠짐: ' + miss.join(',') : ''));
  ok(Object.keys(ko).filter(k => k.startsWith('tip.')).every(k => ko[k].includes('\n') && en[k].includes('\n')), '말풍선 문구는 이름 + 사용법 두 줄 이상');

  // 직원: 돈·크레딧·이용권 버튼이 안 보임
  const w2 = await open();
  await signIn(w2, 'staff@example.com', s2);
  w2.NadoAdmin.go('passes'); await wait(80);
  const t2 = w2.document.querySelector('main').textContent;
  ok(!/이용권 발행|계정에 붙이기|기한 늘리기|취소/.test(t2.replace(/취소됨/g, '')), '직원: 이용권 발행·붙이기·기한 늘리기·취소 버튼 없음');
  w2.NadoAdmin.go('users'); await wait(80);
  [...w2.document.querySelectorAll('main tbody tr')][0].click(); await wait(80);
  ok(![...w2.document.querySelectorAll('.detail button')].some(b => b.textContent === '크레딧 조정'), '직원: 크레딧 조정 버튼 없음');
  w2.NadoAdmin.go('apps'); await wait(80);
  ok(w2.document.querySelectorAll('main tbody tr').length === 2 && !w2.document.querySelector('main tbody button') && /보기만/.test(w2.document.querySelector('main').textContent), '직원: 앱 새 판은 보기만 ([고치기] 없음)');

  /* 3. 나도컷 게시 내리기 (12-04 실제 크롬 점검: 운영의 시험 게시물 '거북이날다' 웹툰·소설·영상을 내리는 흐름) */
  {
    const pub = require('../pub/server').createPub({ store: require('../pub/store').createPubStore() });
    const recent = pub.admin.recent;
    // 게시 서버(pub/server.js admin.recent)가 매체·막은 화 번호를 줄 때의 모양 (그 한 줄 고침은 게시 담당에 요청)
    pub.admin.recent = s => recent(s).map(r => ({ medium: 'novel', ...r, ...(r.id === 'turtle-b' ? { blocked: [2] } : {}) }));
    const st2 = createStore(), s3 = newOtpSecret();
    const h2 = createApp({ store: st2, providers: { text: mock, image: { mock } }, dev: true, pub, admins: `boss@example.com|owner|${s3}` });
    const req = async (m, p, b, tk) => (await h2(new Request('http://x' + p, { method: m, headers: { 'content-type': 'application/json', ...(tk ? { authorization: 'Bearer ' + tk } : {}) }, body: b ? JSON.stringify(b) : undefined }))).json();
    const c = await req('POST', '/v1/auth/start', { email: 'author@example.com' });
    const { token } = await req('POST', '/v1/auth/verify', { email: 'author@example.com', code: c.devCode, scopes: ['pub'] });
    for (const slug of ['turtle-a', 'turtle-b']) {
      await req('POST', '/v1/pub/works', { rights: true, slug, title: '거북이날다', pen: '나도시험', medium: 'novel' }, token);
      for (const n of [1, 2]) await req('PUT', `/v1/pub/works/${slug}/episodes/${n}`, { title: n + '화', ndc: `---\ntitle: 거북이날다\nepisode: ${n}\nmedium: novel\n---\n거북이가 날았다.\n` }, token);
    }
    const catalog = async () => (await req('GET', '/v1/pub/catalog')).works.map(x => x.id).join();
    ok(await catalog() === 'turtle-a,turtle-b', '게시물 2개 공개');

    // 화면: 같은 제목이라도 매체·작품 주소로 구분, 등급·상태는 한국어, 막은 화는 빨간 표시
    const h2fetch = h; h = h2;   // open()이 쓰는 서버를 바꿔 끼움
    const w3 = await open();
    await signIn(w3, 'boss@example.com', s3);
    ok([...w3.document.querySelectorAll('#nav button')].some(b => b.dataset.page === 'pub'), '게시 서버가 붙으면 [나도컷 게시] 메뉴');
    w3.NadoAdmin.go('pub'); await wait(80);
    const main3 = () => w3.document.querySelector('main');
    const rows3 = () => [...main3().querySelectorAll('tbody tr')];
    ok(rows3().length === 2 && /소설/.test(rows3()[0].textContent) && /전체/.test(rows3()[0].textContent) && /공개/.test(rows3()[0].textContent), '게시 목록: 매체(소설)·등급(전체)·상태(공개) 한국어');
    ok(!/\b(live|blocked|all|novel)\b/.test(main3().querySelector('tbody').textContent.replace(/turtle-[ab]/g, '')), '영어 키(live·all·novel)가 그대로 보이지 않음');
    ok(rows3()[1].querySelector('.tag.bad') && /2 막음/.test(rows3()[1].textContent), '화 하나만 막은 것은 빨간 "막음" 표시');
    ok(untipped(w3).length === 0, '게시 화면 버튼·표 머리 말풍선');
    // 작품 전체 막기: 사유 → 가운데 창(빨간 확인) → 독자 목록에서 사라짐 → 감사 기록
    [...rows3()[0].querySelectorAll('button')].find(b => b.textContent === '막기').click(); await wait();
    ok(dlg(w3) && /거북이날다 \(소설 · turtle-a\)/.test(dlg(w3).textContent) && dlg(w3).querySelector('button.danger') && untipped(w3).length === 0, '막기 창: 어느 작품인지(매체·주소) 보이고 빨간 확인 버튼');
    dlg(w3).querySelector('#f_reason').value = '출시 전 시험 게시물'; await okDlg(w3); await wait(100);
    ok(await catalog() === 'turtle-b' && /막음/.test(rows3()[0].textContent), '작품 전체 막기 → 독자 목록에서 빠지고 상태 "막음"');
    // 화 하나 막기
    [...rows3()[1].querySelectorAll('button')].find(b => b.textContent === '막기').click(); await wait();
    dlg(w3).querySelector('#f_n').value = '1'; dlg(w3).querySelector('#f_reason').value = '시험 화'; await okDlg(w3); await wait(100);
    const eps = (await req('GET', '/v1/pub/works/turtle-b')).episodes.map(e => e.n).join();
    ok(eps === '2', '화 하나 막기 → 그 화만 독자에게서 빠짐');
    // 풀기
    [...rows3()[0].querySelectorAll('button')].find(b => b.textContent === '풀기').click(); await wait();
    dlg(w3).querySelector('#f_reason').value = '시험 끝'; await okDlg(w3); await wait(100);
    ok(await catalog() === 'turtle-a,turtle-b', '풀기 → 다시 공개');
    w3.NadoAdmin.go('log'); await wait(80);
    ok(/게시 막기/.test(main3().textContent) && /게시 풀기/.test(main3().textContent) && /turtle-b#1/.test(main3().textContent) && /출시 전 시험 게시물/.test(main3().textContent), '기록: 게시 막기·풀기와 대상·사유');
    // 검토 대기 (12-04 서버 보안 3번): 막힌 작품이 있는 계정의 새 작품은 review → 어드민 [승인] → 공개
    w3.NadoAdmin.go('pub'); await wait(80);
    [...rows3()[0].querySelectorAll('button')].find(b => b.textContent === '막기').click(); await wait();
    dlg(w3).querySelector('#f_reason').value = '신고 처리'; await okDlg(w3); await wait(100);
    await req('POST', '/v1/pub/works', { rights: true, slug: 'turtle-c', title: '거북이 새 작품', pen: '나도시험', medium: 'novel' }, token);
    await req('PUT', '/v1/pub/works/turtle-c/episodes/1', { title: '1화', ndc: '---\ntitle: 거북이 새 작품\nepisode: 1\nmedium: novel\n---\n새 이야기.\n' }, token);
    ok(!(await catalog()).includes('turtle-c'), '막힌 작품이 있는 계정의 새 작품은 검토 전에는 안 보임');
    w3.NadoAdmin.go('pub'); await wait(80);
    const rv = rows3()[0];
    ok(/turtle-c/.test(rv.textContent) && rv.querySelector('.tag.warn') && /검토 대기/.test(rv.textContent) && /1 검토 대기/.test(rv.textContent) && /검토 대기 1개/.test(main3().textContent) && untipped(w3).length === 0, '검토 대기 작품이 맨 위에 파란 "검토 대기" 표시·안내 줄 (말풍선)');
    ok(![...rows3()].slice(1).some(r => [...r.querySelectorAll('button')].some(b => b.textContent === '승인')), '[승인]은 검토 대기 작품에만');
    [...rv.querySelectorAll('button')].find(b => b.textContent === '승인').click(); await wait();
    ok(dlg(w3) && /거북이 새 작품/.test(dlg(w3).textContent) && !dlg(w3).querySelector('button.danger'), '승인 확인 창');
    await okDlg(w3); await wait(100);
    ok((await catalog()).includes('turtle-c') && !(await catalog()).includes('turtle-a'), '승인 → 새 작품만 공개 (막은 작품은 그대로)');
    ok(!/검토 대기/.test(main3().querySelector('tbody').textContent), '승인 뒤 목록에 검토 대기 없음');
    h = h2fetch;
  }
})();
