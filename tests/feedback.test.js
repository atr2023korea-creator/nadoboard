// 의견 보내기: 아티팩트 안에서는 db(feedback/<사람 id>/items)에, 밖이나 저장할 수 없으면 GitHub 이슈로
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));

// claude: 아티팩트 흉내 (없으면 일반 브라우저)
function page(claude) {
  const errors = [], opened = [];
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: claude ? 'https://claude.ai/' : 'http://localhost/',
    beforeParse(w) {
      if (claude) w.claude = claude;
      w.open = (...a) => { opened.push(a); return null; };
    },
  });
  const w = dom.window;
  w.Element.prototype.scrollIntoView = () => { };
  w.URL.createObjectURL = () => 'blob:x';
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.addEventListener('error', e => errors.push(e.message));
  return { w, errors, opened, $: s => w.document.querySelector(s), run: s => w.eval(s) };
}
// 가짜 db: 쓴 것을 기록한다. fail 이면 add가 그 코드로 거절
function fakeDb(fail) {
  const writes = [];
  const doc = p => ({
    path: p,
    get: async () => ({ exists: false, data: () => undefined }),
    set: async d => { writes.push({ op: 'set', path: p, d }); },
    collection: c => ({ add: async d => { if (fail) throw { code: fail }; writes.push({ op: 'add', path: p + '/' + c, d }); return doc(p + '/' + c + '/x'); } }),
  });
  return { writes, db: { doc } };
}
const userNs = { id: async () => 'u_123' };

(async () => {
  /* ===== 1. 일반 브라우저: GitHub 이슈 ===== */
  const A = page(null);
  await wait(200);
  ok(A.errors.length === 0, '스크립트 오류 없음 ' + A.errors.join('|'));
  const b = A.$('#b-fb');
  ok(b && b.textContent === '의견 보내기' && b.dataset.ic === '💬' && b.closest('#m-more') && b.dataset.tip.startsWith('의견 보내기\n') && b.classList.contains('hm'), '더보기 메뉴에 [💬 의견 보내기] (아이콘, 휴대폰에서는 메뉴 안), 말풍선');
  b.click();
  ok(A.$('#fb-dlg').open && A.$('#fb-kinds').children.length === 4 && A.$('#fb-kinds .chip.on').textContent === '불편한 점', '창: 종류 4개, 처음은 불편한 점');
  ok([...A.w.document.querySelectorAll('#fb-dlg button, #fb-dlg a')].every(e => e.dataset.tip), '창 안 모든 버튼·링크 말풍선');
  A.$('#fb-send').click(); await wait();
  ok(A.$('#fb-status').textContent === '의견을 먼저 적어 주세요' && !A.opened.length, '빈 글은 보내지 않음');
  A.$('#fb-kinds .chip:nth-child(2)').click();
  ok(A.$('#fb-kinds .chip.on').textContent === '바라는 기능', '종류 고르기');
  A.$('#fb-text').value = '컷을 끌어서 옮기고 싶어요\n둘째 줄';
  A.$('#fb-send').click(); await wait();
  const url = A.opened[0] && A.opened[0][0];
  ok(url && url.startsWith('https://github.com/atr2023korea-creator/nadoboard/issues/new?title=') && A.opened[0][1] === '_blank', 'db가 없으면 GitHub 이슈 쓰기 화면을 새 창으로');
  const q = new URL(url).searchParams;
  ok(q.get('title') === '[바라는 기능] 컷을 끌어서 옮기고 싶어요' && q.get('body').startsWith('[바라는 기능]\n\n컷을 끌어서 옮기고 싶어요\n둘째 줄\n\n---\nnadoboard '), '제목·본문 앞에 종류 꼬리표, 본문은 적은 글 그대로');
  ok(!A.$('#fb-gh').hidden && A.$('#fb-gh').href === url && A.$('#fb-status').textContent.includes('GitHub 계정'), '창이 막혔을 때를 위한 [GitHub에 남기기] 링크, GitHub 계정 안내');
  ok(!A.$('#fb-send').disabled, '끝나면 [보내기] 다시 누를 수 있음');
  A.$('#fb-close').click();
  ok(!A.$('#fb-dlg').open, '[닫기]');

  /* ===== 2. 아티팩트 안: db에 저장 ===== */
  const F = fakeDb();
  const B = page({ use: async n => ({ db: F.db, user: userNs })[n] ?? null });
  await wait(200);
  B.$('#b-fb').click();
  B.$('#fb-kinds .chip:nth-child(3)').click();
  B.$('#fb-text').value = '말풍선이 친절해요';
  B.$('#fb-send').click();
  ok(B.$('#fb-send').disabled, '보내는 동안 [보내기] 잠금');
  await wait();
  const add = F.writes.find(x => x.op === 'add'), set = F.writes.find(x => x.op === 'set');
  ok(add && add.path === 'feedback/u_123/items' && add.d.kind === 'good' && add.d.text === '말풍선이 친절해요' && add.d.lang === 'ko' && typeof add.d.at === 'number' && add.d.ver && add.d.ua, '의견은 feedback/<사람 id>/items 에 (종류, 글, 언어, 시각, 판)');
  ok(!('name' in add.d) && !('email' in add.d) && !/@/.test(JSON.stringify(add.d)), '이름·이메일은 저장하지 않음');
  ok(set && set.path === 'feedback/u_123' && set.d.n === 1 && typeof set.d.last === 'number', '사람 문서에 마지막 시각과 개수');
  ok(B.$('#fb-status').textContent === '고맙습니다! 전달됐어요' && B.$('#fb-text').value === '' && !B.$('#fb-send').disabled && B.$('#fb-gh').hidden, '보내면 고맙다는 말, 입력 비움');
  ok(!B.opened.length, 'db로 보냈으면 GitHub 창은 열지 않음');

  /* ===== 3. 보기 전용 공유: 쓰기 거절 → 안내 + GitHub 길 ===== */
  const G = fakeDb('invalid_argument');
  const C = page({ use: async n => ({ db: G.db, user: userNs })[n] ?? null });
  await wait(200);
  C.$('#b-fb').click();
  C.$('#fb-text').value = '버튼이 작아요';
  C.$('#fb-send').click(); await wait();
  ok(C.$('#fb-status').textContent.startsWith('이 화면은 보기 전용이라') && !C.$('#fb-gh').hidden && C.$('#fb-gh').href.includes('issues/new') && C.$('#fb-text').value === '버튼이 작아요', '보기 전용이면 안내하고 [GitHub에 남기기], 적은 글은 남김');

  /* ===== 4. 영어판 ===== */
  A.run(`prefs.lang = 'en'; applyStatic();`);
  await wait();
  ok(A.$('#b-fb').textContent === 'Send feedback', '영어판 버튼');
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
