// 나도컷 작가 페이지 화면 (nadocut/author.html) + 내 정보 메뉴 링크 (nadocut/author-link.js)
// 로그인 안 함·독자면 숫자를 하나도 보여 주지 않음, 작가면 작품별·화별·날짜별, 말풍선·번역 짝, 이모지 아이콘 없음
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'nadocut', 'author.html'), 'utf8');
const linkJs = fs.readFileSync(path.join(ROOT, 'nadocut', 'author-link.js'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 30) => new Promise(r => setTimeout(r, ms));

const STATS = { from: '2026-11-03', to: '2026-12-02', views: 120, paidViews: 7, settle: null, works: [
  { id: 'my-toon', title: '내 웹툰', status: 'live', views: 100, paidViews: 7, episodes: [{ n: 1, title: '빈 원고', status: 'live', views: 80, paidViews: 0 }, { n: 2, title: '두 번째', status: 'scheduled', views: 20, paidViews: 7 }], daily: [{ d: '2026-12-01', views: 40, paidViews: 2 }, { d: '2026-12-02', views: 60, paidViews: 5 }] },
  { id: 'second', title: '둘째 작품', status: 'live', views: 20, paidViews: 0, episodes: [{ n: 1, title: '', status: 'live', views: 20, paidViews: 0 }], daily: [{ d: '2026-12-02', views: 20, paidViews: 0 }] }] };

function open({ token, reply }) {
  const calls = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://nadocut.com/author.html',
    beforeParse(w) {
      if (token) w.localStorage.setItem('nadocut-reader', JSON.stringify({ token, email: 'writer@example.com' }));
      w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
      w.HTMLDialogElement.prototype.close = function () { this.open = false; };
      w.fetch = async (url, init) => { calls.push({ url, auth: init?.headers?.authorization }); const [status, body] = reply(url); return { ok: status < 300, status, json: async () => body }; };
    } });
  return { w: dom.window, $: s => dom.window.document.querySelector(s), $$: s => [...dom.window.document.querySelectorAll(s)], calls };
}

(async () => {
  /* 1. 로그인 안 함 */
  let p = open({ reply: () => [200, STATS] });
  await wait();
  ok(!p.$('#gate').hidden && p.$('#stats').hidden && /로그인/.test(p.$('#gate-p').textContent) && p.calls.length === 0, '로그인 안 했으면 서버에 묻지도 않고 안내만');

  /* 2. 독자 (서버 403) */
  p = open({ token: 'reader-token', reply: () => [403, { error: 'not_author' }] });
  await wait();
  ok(!p.$('#gate').hidden && p.$('#stats').hidden && /작가만/.test(p.$('#gate-p').textContent), '독자는 "작가만 볼 수 있어요" 안내만');
  ok(p.$('#t-views').textContent === '-' && !p.$$('#works tbody tr').length, '독자 화면에는 숫자가 하나도 없음');

  /* 3. 작가 */
  p = open({ token: 'writer-token', reply: () => [200, STATS] });
  await wait();
  ok(p.calls[0].url.includes('/v1/pub/stats?from=') && p.calls[0].auth === 'Bearer writer-token', '작가 통계를 로그인 토큰으로 부름');
  ok(p.$('#gate').hidden && !p.$('#stats').hidden && p.$('#t-views').textContent === '120' && p.$('#t-paid').textContent === '7', '합계: 조회수·유료 조회수');
  ok(/결제가 열리면/.test(p.$('#t-settle').textContent), '정산 예상은 자리만');
  ok(p.$$('#works tbody tr').length === 2 && p.$$('#eps tbody tr').length === 2 && /빈 원고/.test(p.$('#eps tbody').textContent) && /예약/.test(p.$('#eps tbody').textContent), '작품별 표 + 첫 작품의 화별 표(상태 포함)');
  ok(p.$$('#chart .d').length === 2 && p.$('#chart .d').dataset.tip.includes('2026-12-01'), '날짜별 막대 (막대마다 날짜·숫자 말풍선)');
  p.$$('#works tbody button')[1].click();
  ok(/둘째 작품/.test(p.$('#detail-h').textContent) && p.$$('#eps tbody tr').length === 1, '작품을 누르면 그 작품의 화별·날짜별');
  p.$('[data-days="7"]').click(); await wait();
  const u = new URL(p.calls[p.calls.length - 1].url);
  ok((Date.parse(u.searchParams.get('to')) - Date.parse(u.searchParams.get('from'))) / 86400000 === 6, '기간 7일 고르기');
  p.$('#from').value = '2026-10-01'; p.$('#to').value = '2026-10-31'; p.$('#b-show').click(); await wait();
  ok(p.calls[p.calls.length - 1].url.includes('from=2026-10-01&to=2026-10-31'), '날짜를 직접 골라 보기');

  /* 4. 규칙: 말풍선·번역 짝·이모지 없음·개인 이름 없음 */
  const ctrls = p.$$('button,select,input,th');
  ok(ctrls.every(e => e.dataset.tip), `모든 버튼·고르기·표 머리 칸에 말풍선 (${ctrls.length}개) ` + ctrls.filter(e => !e.dataset.tip).map(e => e.id || e.textContent).join(','));
  const I = p.w.eval('I18N'), ko = Object.keys(I.ko), en = Object.keys(I.en);
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length} / en ${en.length})`);
  ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(html + linkJs), '이모지 아이콘 없음');
  ok(!/<[^>]+\btitle=/.test(html.replace(/<title>/, '')), '브라우저 기본 title 툴팁 안 씀');
  p.$('#s-lang').value = 'en'; p.$('#s-lang').dispatchEvent(new p.w.Event('change'));
  ok(p.$('h1').textContent === 'Creator page' && /Views/.test(p.$('#works thead').textContent), '영어로 바꾸기');
  p = open({ token: 'writer-token', reply: () => [500, { error: 'server' }] }); await wait();
  ok(p.$('#prob-dlg').open && /알 수 없는/.test(p.$('#prob-why').textContent), '서버 오류는 가운데 창');

  /* 5. 내 정보 메뉴 링크 (author-link.js) */
  const lw = new JSDOM('<nav id="menu"><a href="points.html">포인트</a></nav>', { runScripts: 'outside-only', url: 'https://nadocut.com/' }).window;
  let answer = { author: true, works: 1 }, asked = 0;
  lw.fetch = async () => { asked++; return { ok: true, json: async () => answer }; };
  lw.eval(linkJs);
  const menu = lw.document.querySelector('#menu');
  ok(!(await lw.NadoAuthor.addLink(menu, { api: 'https://api', token: '' })) && !menu.querySelector('.author-link'), '로그인 안 했으면 링크 없음');
  ok(await lw.NadoAuthor.addLink(menu, { api: 'https://api', token: 'tok-writer-123456' }) && menu.querySelector('.author-link').getAttribute('href') === 'author.html' && /작가 페이지/.test(menu.textContent) && !!menu.querySelector('.author-link').dataset.tip, '작가면 [작가 페이지] 링크 하나 (말풍선 있음)');
  await lw.NadoAuthor.addLink(menu, { api: 'https://api', token: 'tok-writer-123456', lang: 'en' });
  ok(menu.querySelectorAll('.author-link').length === 1 && asked === 1 && /Creator page/.test(menu.textContent), '다시 불러도 링크는 하나, 같은 탭에서는 서버에 한 번만 물음, 영어');
  answer = { author: false, works: 0 };
  ok(!(await lw.NadoAuthor.addLink(menu, { api: 'https://api', token: 'tok-reader-654321' })) && !menu.querySelector('.author-link'), '독자 계정이면 링크 없음 (이전 링크도 지움)');
})();
