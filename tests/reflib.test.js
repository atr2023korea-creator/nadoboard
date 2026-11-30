// 함께 모은 레퍼런스(아티팩트 db 'refs'): 그림체 고르기, Claude 요청에 연출법 몇 개만
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const REFS = [
  { title: '비 오는 골목', genres: ['horror', 'thriller'], style: { summary: '거친 먹선, 푸른 회색', prompt: 'rough ink, blue gray, rain' }, mood: ['축축함', '불안'], directing: [{ name: '긴 세로 여백', how: '충격 컷 앞에 빈 공간을 길게' }, { name: '눈 클로즈업', how: '공포는 눈으로 보여 준다' }] },
  { title: '여름 소녀', genres: ['romance'], style: { summary: '평면 채색, 코발트 블루', prompt: 'flat colors, cobalt blue' }, mood: ['청량함'], directing: [{ name: '로우 앵글', how: '하늘을 넓게' }] },
  { title: '<img src=x onerror=alert(1)>', genres: ['horror'], style: { summary: '<b>굵게</b>' }, directing: [{ name: '긴 세로 여백', how: '중복은 한 번만' }, { name: '정적', how: '소리 없는 컷' }, { name: '넷째', how: '넷째는 빠짐' }] },
  { title: '이상한 것', genres: 'horror' }, // style 없음 → 버림
];
function page(withDb) {
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: withDb === undefined ? 'http://localhost/' : 'https://claude.ai/',
    beforeParse(w) {
      if (withDb === undefined) return;
      const db = { collection: c => ({ limit: () => ({ get: async () => ({ docs: (c === 'refs' ? withDb : []).map(d => ({ data: () => d })) }) }) }) };
      w.claude = { use: async n => (n === 'db' ? db : null) };
    },
  });
  const w = dom.window;
  w.Element.prototype.scrollIntoView = () => { };
  w.URL.createObjectURL = () => 'blob:x';
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  return { w, $: s => w.document.querySelector(s), run: s => w.eval(s) };
}

(async () => {
  // 1. 로컬판(db 없음): 버튼 숨김, 요청에도 없음
  const A = page();
  await wait(200);
  ok(!A.w.document.body.classList.contains('has-refs') && !A.$('#b-reflib-set').classList.contains('need-refs'), 'db가 없어도 [레퍼런스에서 고르기]는 보임 (기본 그림체 견본)');
  A.run(`openRefLib($('#s-style'), [])`);
  const sm = [...A.w.document.querySelectorAll('#reflib-list .rl-sample:not(.rl-line)')];
  const ln = [...A.w.document.querySelectorAll('#reflib-list .rl-line')];
  ok(ln.length === 25 && ln.every(c => c.querySelector('img').getAttribute('src').startsWith('data:image/webp;base64,') && c.dataset.tip.startsWith('선 느낌 고르기\n') && c.querySelector('.rl-sum').textContent.startsWith('선: ')), '선 느낌 견본 25장 (확대 그림, 누르면 "선: 낱말")');
  ok(sm.length >= 20 && A.$('#reflib-list .rl-head').textContent.startsWith('기본 그림체 견본') && sm.every(c => c.querySelector('img').getAttribute('src').startsWith('data:image/webp;base64,') && c.dataset.tip.startsWith('이 그림체로 (기본 견본)\n')), '기본 그림체 견본: 작은 그림, 말풍선');
  sm[0].click();
  ok(A.run('setting.style').startsWith('SD·치비: Super-deformed chibi style') && !A.$('#reflib-dlg').open, '견본을 누르면 이름 + 그림 AI용 그림체 설명이 그림체 칸에');
  A.run(`setting.taste.genres = ['horror']`);
  ok(!A.run('buildCutPrompt(doc.scenes[0].cuts[0], [])').includes('레퍼런스 연출법'), 'db가 없으면 Claude 요청에도 안 넣음');

  // 2. 비어 있는 db: 숨김
  const E = page([]);
  await wait(200);
  ok(!E.w.document.body.classList.contains('has-refs'), 'refs가 비어 있으면 숨김');

  // 3. 아티팩트 안
  const B = page(REFS), { $, run, w } = B;
  await wait(200);
  ok(w.document.body.classList.contains('has-refs') && run('refLib.length') === 3, 'db refs를 읽음 (그림체 없는 항목은 버림)');
  const btn = $('#b-reflib-set');
  ok(btn.textContent === '📚 레퍼런스에서 고르기' && btn.dataset.tip.startsWith('레퍼런스에서 고르기\n') && $('#b-reflib-style').dataset.tip, '작품 설정·스타일 창 그림체 칸에 버튼과 말풍선');
  run(`setting.taste.genres = ['horror']; setting.style = '';`);
  btn.click();
  ok($('#reflib-dlg').open && $('#reflib-list').querySelectorAll('.rl-pick:not(.rl-sample)').length === 2 && $('#reflib-desc').textContent === '공포 장르 레퍼런스 2개', '고른 장르(공포)에 맞는 것만');
  ok(!$('#reflib-list .rl-pick:not(.rl-sample) img') && $('#reflib-list .rl-pick:nth-child(2) b').textContent === '<img src=x onerror=alert(1)>' && !$('#reflib-list .rl-sum b'), '남이 쓴 글은 글자로만 (HTML로 넣지 않음)');
  ok($('#reflib-list').classList.contains('rl-grid') && $('#reflib-list .rl-pick .rl-noimg'), '그림체 고르기: 카드 격자 (미리보기 없으면 자리 표시)');
  ok([...w.document.querySelectorAll('#reflib-dlg button')].every(b => b.dataset.tip), '창 안 모든 버튼 말풍선');
  $('#reflib-list .rl-pick').click();
  ok(run('setting.style') === '거친 먹선, 푸른 회색' && $('#toast').textContent === '그림체 칸에 넣었어요' && !$('#reflib-dlg').open, '카드를 누르면 그 그림체 설명이 그림체 칸에, 창이 닫힘');
  $('#b-reflib-set').click();
  $('#reflib-all').click();
  ok($('#reflib-list').querySelectorAll('.rl-pick:not(.rl-sample)').length === 3 && $('#reflib-all').textContent === '고른 장르만', '[모든 장르 보기]');
  $('#reflib-close').click();
  // 스타일 창에서도
  w.__styleTest = true;
  run('askStyle()'); await wait();
  run(`styleJob.d.genres = ['romance']`);
  $('#b-reflib-style').click();
  ok($('#reflib-list').querySelectorAll('.rl-pick:not(.rl-sample)').length === 1 && $('#reflib-list b').textContent === '여름 소녀', '스타일 창: 창에서 고른 장르(로맨스) 기준');
  $('#reflib-list .rl-pick').click();
  ok($('#style-art').value.endsWith('평면 채색, 코발트 블루'), '스타일 창 그림체 칸에 들어감');
  $('#style-close').click();

  // 4. Claude 요청: 고른 장르 연출법 3개까지, 중복 없이
  const cp = run('buildCutPrompt(doc.scenes[0].cuts[0], [])');
  ok(cp.includes('## 레퍼런스 연출법 (참고)\n- 긴 세로 여백: 충격 컷 앞에 빈 공간을 길게\n- 눈 클로즈업: 공포는 눈으로 보여 준다\n- 정적: 소리 없는 컷'), '컷 프롬프트 요청에 공포 연출법 3개');
  ok(!cp.includes('넷째') && !cp.includes('로우 앵글') && (cp.match(/긴 세로 여백/g) || []).length === 1, '3개까지만, 다른 장르·중복은 빼고 (토큰 최소)');
  run(`synGenres = ['romance']`);
  ok(run('refDirBlock(synGenres)').includes('- 로우 앵글: 하늘을 넓게'), '얼개 요청에는 시놉시스 창에서 고른 장르 기준');
  run(`synGenres = []`);
  ok(run('refDirBlock(synGenres)') === '', '장르를 안 골랐으면 넣지 않음');

  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
