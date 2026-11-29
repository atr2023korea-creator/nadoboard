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
  ok(!A.w.document.body.classList.contains('has-refs') && A.$('#b-reflib-set').classList.contains('need-refs'), 'db가 없으면 [레퍼런스에서 고르기]를 숨김');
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
  ok($('#reflib-dlg').open && $('#reflib-list').children.length === 2 && $('#reflib-desc').textContent === '공포 장르 레퍼런스 2개', '고른 장르(공포)에 맞는 것만');
  ok(!$('#reflib-list img') && $('#reflib-list .rl:nth-child(2) b').textContent === '<img src=x onerror=alert(1)>' && !$('#reflib-list .rl-sum b'), '남이 쓴 글은 글자로만 (HTML로 넣지 않음)');
  ok([...w.document.querySelectorAll('#reflib-dlg button')].every(b => b.dataset.tip), '창 안 모든 버튼 말풍선');
  [...$('#reflib-list .rl').querySelectorAll('button')].find(b => b.textContent === '설명 넣기').click();
  [...$('#reflib-list .rl').querySelectorAll('button')].find(b => b.textContent === '프롬프트 넣기').click();
  ok(run('setting.style') === '거친 먹선, 푸른 회색\nrough ink, blue gray, rain' && $('#toast').textContent === '그림체 칸에 넣었어요', '설명·프롬프트를 그림체 칸에 덧붙임 (작품 설정에 저장됨)');
  $('#reflib-all').click();
  ok($('#reflib-list').children.length === 3 && $('#reflib-all').textContent === '고른 장르만', '[모든 장르 보기]');
  $('#reflib-close').click();
  // 스타일 창에서도
  w.__styleTest = true;
  run('askStyle()'); await wait();
  run(`styleJob.d.genres = ['romance']`);
  $('#b-reflib-style').click();
  ok($('#reflib-list').children.length === 1 && $('#reflib-list b').textContent === '여름 소녀', '스타일 창: 창에서 고른 장르(로맨스) 기준');
  [...$('#reflib-list').querySelectorAll('button')].find(b => b.textContent === '설명 넣기').click();
  ok($('#style-art').value.endsWith('평면 채색, 코발트 블루'), '스타일 창 그림체 칸에 들어감');
  $('#reflib-close').click(); $('#style-close').click();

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
