// 나도 AI 요금제 (헤비 업로더): 요금제 이름(ko 먼저), 하루·주 한도 표시(/v1/me limit), '요금제 보기'(판매 중만, pass 숨김), 크레딧 모자람·영상 안내. 서버는 흉내
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const W = 450, V = 1200, NEXT = Date.UTC(2026, 11, 8, 3, 0);
const PLANS = {
  free: { monthlyCredits: 0, trialCredits: 50, krw: 0 }, basic: { monthlyCredits: 250, krw: 9900 },
  webtoon_w1: { period: 'week', allowance: W, episodes: 1, kind: 'webtoon', krw: 39000 }, webtoon_d1: { period: 'day', allowance: W, episodes: 1, kind: 'webtoon', krw: 190000 },
  webtoon_d5: { period: 'day', allowance: W * 5, episodes: 5, kind: 'webtoon', krw: 790000 }, webtoon_d10: { period: 'day', allowance: W * 10, episodes: 10, kind: 'webtoon', krw: 1490000 },
  video_w1: { period: 'week', allowance: V, episodes: 1, kind: 'video', video: true, krw: 99000 }, video_d1: { period: 'day', allowance: V, episodes: 1, kind: 'video', video: true, krw: 590000 },
  video_d5: { period: 'day', allowance: V * 5, episodes: 5, kind: 'video', video: true, krw: 2690000 }, video_d10: { period: 'day', allowance: V * 10, episodes: 10, kind: 'video', video: true, krw: 4990000 },
  pass: { monthlyCredits: 0, video: true, krw: 0, sale: false }, creator: { monthlyCredits: 800, krw: 29900, sale: false }, studio: { monthlyCredits: 2700, krw: 99000, sale: false },
};
(async () => {
  let me = { email: 'a@b.co', plan: 'webtoon_d1', credits: 300, pass: null, limit: { period: 'day', cap: W, episodes: 1, kind: 'webtoon', next: NEXT } };
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/',
    beforeParse(w) {
      w.localStorage.setItem('nadoboard-nado-ai', JSON.stringify({ api: 'http://localhost:8787', token: 'tok1', email: 'a@b.co' }));
      w.fetch = async (url, o = {}) => {
        const p = url.replace(/^https?:\/\/[^/]+/, ''), res = (status, j) => ({ ok: status < 400, status, json: async () => j });
        if (p === '/v1/me') return res(200, me);
        if (p === '/v1/pricing') return res(200, { plans: PLANS, EPISODE: { webtoon: W, video: V } });
        return res(404, { error: 'not_found' });
      };
    },
  });
  const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(200);
  await run('nadoRefresh()'); await wait();
  let st = $('#nado-status').textContent;
  ok(st.startsWith('a@b.co · 웹툰 하루 1편 요금제') && st.includes('오늘 남은 크레딧 300 · 하루 450 (자정에 다시 채움, 남은 몫은 넘어가지 않음)'), '하루 한도: "오늘 남은 크레딧 300 · 하루 450 (자정에 다시 채움…)"');
  ok(run(`aiErrMsg('no_credits')`) === '오늘 쓸 크레딧을 다 썼어요. 자정에 다시 채워져요', '크레딧 모자람 (하루): 자정');
  me = { ...me, plan: 'video_w1', limit: { period: 'week', cap: V, episodes: 1, kind: 'video', next: NEXT } };
  await run('nadoRefresh()'); await wait();
  st = $('#nado-status').textContent;
  ok(st.startsWith('a@b.co · 영상 주 1편 요금제') && /이번 주 남은 크레딧 300 · 주 1200 \(2026.*12.*에 다시 채움, 남은 몫은 넘어가지 않음\)/.test(st), '주 한도: "이번 주 남은 크레딧 · 주 1200 (날짜에 다시 채움…)"');
  ok(/^이번 주 크레딧을 다 썼어요\. 2026.*에 다시 채워져요$/.test(run(`aiErrMsg('no_credits')`)), '크레딧 모자람 (주): 다음 채움 날짜');
  me = { ...me, plan: 'studio', limit: null };
  await run('nadoRefresh()'); await wait();
  ok($('#nado-status').textContent.startsWith('a@b.co · 스튜디오 (판매 중지) 요금제 · 남은 크레딧 300') && run(`aiErrMsg('no_credits')`).includes('다음 달'), '판매 중지 요금제 이름, 한도 없으면 예전 표시');
  ok(run(`t('video.needPlan')`).startsWith('영상은 영상 헤비 업로더 요금제 또는 이용권으로'), '영상 안내: 영상 헤비 업로더 요금제 또는 이용권');
  // 요금제 보기
  ok($('#nado-plans summary').dataset.tip.startsWith('요금제 보기\n'), '[요금제 보기] (말풍선)');
  $('#nado-plans').open = true; $('#nado-plans').dispatchEvent(new w.Event('toggle')); await wait();
  const list = $('#nado-plan-list').textContent.split('\n');
  ok(list.length === 11 && list[0] === '무료 · 0원 · 처음 50 크레딧' && list[1] === '기본 · 월 9,900원 · 매달 250 크레딧', '무료·기본');
  ok(list.includes('웹툰 하루 5편 · 월 790,000원 · 하루 2250 크레딧 (웹툰 5편)') && list.includes('영상 주 1편 · 월 99,000원 · 주 1200 크레딧 (영상 1편) · 영상 가능'), '헤비 업로더: 값·기간 한도·편수');
  ok(!list.some(l => /이용권|작가|스튜디오/.test(l)) && list[10] === '1편 크레딧: 웹툰 450 · 영상 1200', '판매 중지·이용권은 목록에 없음, 1편 크레딧');
  // 영어
  run(`prefs.lang = 'en'; applyStatic(); renderNado();`); await run('renderPlans()');
  ok($('#nado-plan-list').textContent.includes('Webtoon 5 a day · ₩790,000 a month · 2250 credits a day (5 webtoon episodes)'), '영어판 요금제');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
