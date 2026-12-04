// 나도보드 [나도컷에 올리기] (요구서 1203): 가짜 서버(fetch)와 가짜 웹툰뷰어(굽기)로 흐름을 본다
// 순서: 내 작품(mine) → 해시 → 없는 그림(missing) → 그림 올리기(PUT) → 작품 만들기(works) → 화 올리기(episodes)
const { JSDOM, ResourceLoader } = require('jsdom');
const fs = require('fs'), path = require('path'), nodeCrypto = require('crypto');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const POLY = 'if (!Blob.prototype.text) Blob.prototype.text = function () { return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsText(this); }); };' +
  'if (!Blob.prototype.arrayBuffer) Blob.prototype.arrayBuffer = function () { return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsArrayBuffer(this); }); };';
// 가짜 웹툰뷰어: 조각 3개(첫째와 셋째는 같은 그림 → 해시 같음)
const VIEWER = `<!doctype html><html><head><script>${POLY}
window.readDir = async () => new Map();
window.nadoViewerOpen = async (map, dir, name) => { parent.__vOpen = { keys: [...map.keys()], name }; return true; };
window.nadoViewerBake = async name => ({ slices: [{ blob: new Blob(['A1'], { type: 'image/webp' }), ext: 'webp', h: 900 }, { blob: new Blob(['B2'], { type: 'image/webp' }), ext: 'webp', h: 900 }, { blob: new Blob(['A1'], { type: 'image/webp' }), ext: 'webp', h: 900 }],
  warn: { empty: parent.__empty || 0, video: 0 }, label: '1화', text: '안녕하세요' });
</script></head><body></body></html>`;
class Loader extends ResourceLoader { fetch(url) { if (/viewer\.html/.test(url)) return Promise.resolve(Buffer.from(VIEWER)); return null; } }
const sha = s => nodeCrypto.createHash('sha256').update(s).digest('hex');
const HA = sha('A1'), HB = sha('B2');
const dom = new JSDOM(html, {
  runScripts: 'dangerously', resources: new Loader(), pretendToBeVisual: true, url: 'https://nadotool.com/app/nadoboard.html',
  beforeParse(w) {
    w.Element.prototype.scrollIntoView = () => { };
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.eval(POLY);
    const subtle = { digest: async (a, buf) => { const h = nodeCrypto.createHash('sha256').update(Buffer.from(new Uint8Array(buf))).digest(); return new Uint8Array(h).buffer; } };
    try { Object.defineProperty(w, 'crypto', { configurable: true, value: { subtle, getRandomValues: a => nodeCrypto.getRandomValues(a), randomUUID: () => nodeCrypto.randomUUID() } }); } catch { }
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
const until = async (f, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (f()) return true; } catch { } await wait(30); } return false; };
// 가짜 서버: 경로마다 차례로 줄 답 (없으면 기본)
let calls = [], plan = {};
const res = (status, j) => ({ ok: status < 400, status, json: async () => j });
w.fetch = async (url, o = {}) => {
  const p = url.replace(/^https?:\/\/[^/]+/, ''), m = o.method || 'GET';
  const body = typeof o.body === 'string' ? JSON.parse(o.body) : o.body;
  calls.push({ m, p, body, auth: o.headers?.authorization });
  const key = m + ' ' + p.replace(/[0-9a-f]{64}/, '<h>');
  const q = plan[key];
  if (q && q.length) { const x = q.shift(); if (x === 'net') throw new TypeError('Failed to fetch'); return res(x[0], x[1]); }
  if (key === 'PUT /v1/pub/blobs/<h>') return res(200, { ok: true, path: `assets/${p.split('/').pop()}.webp` });
  return res(404, { error: 'not_found', message: '없어요' });
};
const seq = () => calls.map(c => c.m + ' ' + c.p.replace(/[0-9a-f]{64}/, '<h>'));
const probClose = () => { $('#prob-close').click(); };
(async () => {
  await wait(300);
  w.__nadoRetryMs = 1;
  run(`doc.title = '거북이날다'; doc.episode = '1'; doc.scenes[0].cuts[0].scene = '바닷가'; doc.scenes[0].cuts[0].dialogue = '안녕하세요'; setting.synopsis = '거북이가 날아요'; setting.taste = { genres: ['comedy', 'fantasy', 'action'].filter(k => GENRES[k]), audience: '' }; dirty = false;`);
  const b = $('#b-pub');
  ok(b && !b.hidden && b.textContent.trim() === '나도컷에 올리기' && !/AI/.test(b.textContent) && b.dataset.tipKey === 'tip.pub' && run(`t('tip.pub')`).startsWith('나도컷에 올리기\n'), '파일 메뉴 [나도컷에 올리기]: 말풍선 있음, 크레딧이 안 들어 AI 없음');
  ok(/scopes: \['ai', 'cloud', 'pub'\]/.test(html) && !/scopes: \['ai', 'cloud'\]/.test(html), '로그인 권한에 pub (세 곳 모두)');

  // 로그인 안 함 → 로그인 안내
  run(`nado.token = ''`);
  run('pubOpen()'); await until(() => $('#prob-dlg').open);
  ok($('#prob-dlg').open && $('#prob-h').textContent === '로그인이 필요해요' && !$('#prob-retry').hidden && $('#prob-retry').textContent === 'Google로 로그인', '로그인 안 했으면 가운데 창으로 로그인 안내');
  probClose(); await wait();
  run(`nado.token = 'tk1'; nado.api = 'https://api.test'`);

  // 403: 예전 로그인(토큰에 pub 없음) → 다시 로그인
  calls = []; plan = { 'GET /v1/pub/mine': [[403, { error: 'forbidden', message: '이 작품을 고칠 권한이 없어요.' }]] };
  run('pubOpen()'); await until(() => $('#prob-dlg').open);
  ok($('#prob-dlg').open && $('#prob-h').textContent === '나도컷에 올리려면 다시 로그인해 주세요' && $('#prob-retry').textContent === '다시 로그인' && !$('#pub-dlg').open, '403 → "나도컷에 올리려면 다시 로그인해 주세요" + [다시 로그인]');
  probClose(); await wait();

  // 인터넷 끊김
  calls = []; plan = { 'GET /v1/pub/mine': ['net', 'net', 'net', 'net'] };
  run('pubOpen()'); await until(() => $('#prob-dlg').open);
  ok($('#prob-dlg').open && $('#prob-why').textContent === '인터넷 연결을 확인해 주세요.', '네트워크 오류 → "인터넷 연결을 확인해 주세요"');
  probClose(); await wait();

  // 처음 올리기: 작품이 없으면 작품 정보 창
  calls = []; plan = { 'GET /v1/pub/mine': [[200, { works: [] }]], 'POST /v1/pub/blobs/missing': [[200, { missing: [HA] }]], 'POST /v1/pub/works': [[201, { id: 'w1', status: 'live' }]], 'PUT /v1/pub/works/w1/episodes/1': [[200, { n: 1, status: 'live', rev: 1 }]] };
  w.__p = run('pubOpen()');
  ok(await until(() => $('#pub-dlg').open), '올리기 창이 뜸');
  ok($('#pub-work-row').hidden && !$('#pub-new').hidden && $('#pub-title').value === '거북이날다' && $('#pub-syn').value === '거북이가 날아요' && $('#pub-rating').value === 'all' && $('#pub-ai').checked && !$('#pub-rights').checked, '처음 올리기: 제목·소개·등급은 작품설정에서, AI 그림 표시는 켬, 권리 확인은 꺼짐');
  ok($('#pub-genres').querySelectorAll('input:checked').length <= 2 && $('#pub-days').querySelectorAll('input').length === 7, '장르는 2개까지, 연재 요일 7개');
  ok([...$('#pub-dlg').querySelectorAll('button')].every(x => x.dataset.tipKey) && [...$('#pub-dlg').querySelectorAll('label[data-tip-key],div[data-tip-key]')].length >= 10, '올리기 창의 버튼·칸마다 말풍선');
  $('#pub-pen').value = '바다작가';
  $('#pub-go').click(); await wait(50);
  ok($('#prob-dlg').open && $('#prob-h').textContent === '권리 확인이 필요해요' && calls.length === 1 && $('#pub-dlg').open, '권리 확인 체크 없이는 못 올림 (서버로 아무것도 안 보냄)');
  probClose(); await wait();
  $('#pub-pen').value = 'a@b.com'; $('#pub-rights').checked = true;
  $('#pub-go').click(); await wait(50);
  ok($('#prob-h').textContent === '필명을 확인해 주세요' && calls.length === 1, '필명에 이메일 → 못 올림');
  probClose(); await wait();
  $('#pub-pen').value = '바다작가'; $('#pub-days').querySelector('input[value="목"]').checked = true;
  $('#pub-go').click();
  await until(() => $('#prob-dlg').open);
  ok(seq().join(' | ') === 'GET /v1/pub/mine | POST /v1/pub/blobs/missing | PUT /v1/pub/blobs/<h> | POST /v1/pub/works | PUT /v1/pub/works/w1/episodes/1', '순서: mine → missing → 빠진 그림만 PUT → works → episodes');
  const miss = calls[1], put = calls[2], work = calls[3], ep = calls[4];
  ok(miss.body.hashes.length === 2 && miss.body.hashes.includes(HA) && miss.body.hashes.includes(HB), '해시: 조각마다 SHA-256 hex (같은 그림은 한 번만 물음)');
  ok(put.p === '/v1/pub/blobs/' + HA && put.auth === 'Bearer tk1', '서버에 없는 그림만 올림 (로그인 토큰과 함께)');
  ok(work.body.rights === true && work.body.title === '거북이날다' && work.body.pen === '바다작가' && work.body.medium === 'webtoon' && work.body.ai === true && work.body.days.join() === '목' && work.body.cover === `assets/${HA}.webp` && work.body.genres.length <= 2, '작품 만들기: rights·필명·요일·AI·표지(첫 조각)');
  ok(ep.body.images.join() === [HA, HB, HA].map(h => `assets/${h}.webp`).join() && ep.body.text === '안녕하세요' && ep.body.title === '' && !('publishAt' in ep.body), '화 올리기: 구운 조각 순서대로 그림 경로 + 대사 글, 화 제목은 마스터 제목만(없으면 빈 글 — "1화 · 1화" 겹침 없음)');
  ok($('#prob-dlg').open && $('#prob-h').textContent === '올렸어요: 거북이날다 1화' && $('#prob-acts button')?.textContent === '나도컷에서 보기' && run('__pubLast.url') === 'https://nadocut.com/webtoon/#w1--1' && !$('#pub-dlg').open, '끝: "올렸어요: 거북이날다 1화" + [나도컷에서 보기] (nadocut.com/webtoon/#w1--1)');
  ok(w.localStorage.getItem('nadoboard-pub-pen') === '바다작가', '필명은 다음에 쓰게 이 기기에 기억');
  probClose(); await wait();

  // 같은 제목 작품이 있으면 그 작품에, 409(그림 빠짐)이면 그 그림만 다시 올리고 한 번 더
  calls = []; plan = {
    'GET /v1/pub/mine': [[200, { works: [{ id: 'w1', title: '거북이날다', pen: '바다작가', status: 'live', episodes: [{ n: 1, status: 'live' }] }, { id: 'w2', title: '다른 작품', pen: '바다작가', status: 'live', episodes: [] }] }]],
    'POST /v1/pub/blobs/missing': [[200, { missing: [] }], [200, { missing: [HB] }]],
    'PUT /v1/pub/works/w1/episodes/1': [[409, { error: 'missing_images', message: '그림이 빠졌어요', missing: [HB] }], [200, { n: 1, status: 'scheduled', rev: 2, publishAt: Date.now() + 86400000 }]],
  };
  w.__p = run('pubOpen()');
  ok(await until(() => $('#pub-dlg').open), '두 번째 올리기 창');
  ok(!$('#pub-work-row').hidden && $('#pub-work').value === 'w1' && $('#pub-new').hidden, '같은 제목 작품이 있으면 그 작품을 고름 (작품 정보 칸은 숨김)');
  w.document.querySelector('input[name="pub-when"][value="at"]').checked = true;
  w.document.querySelector('input[name="pub-when"][value="at"]').dispatchEvent(new w.Event('change'));
  ok(!$('#pub-at').hidden, '예약을 고르면 날짜·시각 칸');
  $('#pub-go').click();
  await until(() => $('#prob-dlg').open);
  ok(seq().join(' | ') === 'GET /v1/pub/mine | POST /v1/pub/blobs/missing | PUT /v1/pub/works/w1/episodes/1 | POST /v1/pub/blobs/missing | PUT /v1/pub/blobs/<h> | PUT /v1/pub/works/w1/episodes/1', '409 missing_images → 빠진 그림만 다시 올리고 한 번 더 보냄 (작품은 새로 안 만듦)');
  ok(calls[4].p === '/v1/pub/blobs/' + HB && typeof calls[2].body.publishAt === 'string' && Date.parse(calls[2].body.publishAt) > Date.now(), '다시 올린 그림은 빠진 그림, 예약 시각(ISO)도 보냄');
  ok($('#prob-h').textContent === '올렸어요: 거북이날다 1화' && /공개돼요/.test($('#prob-why').textContent), '예약이면 "…에 공개돼요"');
  probClose(); await wait();

  // 서버가 거절하면 서버의 한국어 message 를 그대로
  calls = []; plan = { 'GET /v1/pub/mine': [[200, { works: [{ id: 'w1', title: '거북이날다', pen: '바다작가', status: 'live', episodes: [] }] }]], 'POST /v1/pub/blobs/missing': [[200, { missing: [] }]], 'PUT /v1/pub/works/w1/episodes/1': [[422, { error: 'rating_low', message: '19세 내용이 있어요. 연령 등급을 확인해 주세요.' }]] };
  w.__p = run('pubOpen()'); await until(() => $('#pub-dlg').open); $('#pub-go').click(); await until(() => $('#prob-dlg').open);
  ok($('#prob-h').textContent === '나도컷에 올리지 못했어요' && $('#prob-why').textContent === '19세 내용이 있어요. 연령 등급을 확인해 주세요.', '서버 오류는 서버 message 를 가운데 창에 그대로');
  probClose(); await wait();

  // 그림 없는 컷이 있으면 묻고, 취소면 아무것도 안 올림
  w.__empty = 2; w.__autoAsk = false;
  calls = []; plan = { 'GET /v1/pub/mine': [[200, { works: [{ id: 'w1', title: '거북이날다', pen: '바다작가', status: 'live', episodes: [] }] }]] };
  w.__p = run('pubOpen()'); await until(() => $('#pub-dlg').open); $('#pub-go').click(); await w.__p;
  ok(seq().join() === 'GET /v1/pub/mine' && !$('#prob-dlg').open && !$('#pub-dlg').open, '그림 없는 컷 N개 → 묻고, [취소]면 올리지 않음');
  ok(run(`t('pub.emptyAsk', { n: 2 })`) === '그림 없는 컷 2개는 그림 없이 빠지고 대사만 올라가요. 계속할까요?', '묻는 글');
  delete w.__empty; delete w.__autoAsk;

  // 소설 판·영상 판: 같은 폴더의 꼬리 파일 (작품_1화_소설.ndc · _영상.ndc)
  const FILES = {
    '거북이날다_1화.ndc': '---\ntitle: 거북이날다\nepisode: 1\n---\n\n## 씬 1\n\n### #1-1\n#### 장면\n바닷가\n',
    '거북이날다_1화_소설.ndc': '---\ntitle: 거북이날다\nepisode: 1\nmedium: novel\n---\n\n바다가 보였다.\n![](assets/x.webp)\n그는 걸었다.\n',
    '거북이날다_1화_영상.ndc': '---\ntitle: 거북이날다\nepisode: 1\nmedium: video\n---\n\n## 씬 1\n\n### #1-1\n#### 대사\n하루: 따라오지 마!\n효과음: 찰박\n#### 결과\n- 영상: ![](assets/v1.mp4)\n\n### #1-2\n#### 결과\n- 후보: ![](assets/p9.webp)\n- 채택: ![](assets/p2.webp)\n\n### #1-3\n#### 장면\n아무것도 없음\n',
    'assets/v1.mp4': ['VIDEO-BYTES', 'video/mp4'], 'assets/p2.webp': ['RIFFxxxxWEBPpic', 'image/webp'],
  };
  const fdir = pre => ({
    kind: 'directory', name: '거북이날다',
    getDirectoryHandle: async n => fdir(pre + n + '/'),
    getFileHandle: async n => { const v = FILES[pre + n]; if (v == null) throw new w.DOMException('x', 'NotFoundError'); return { kind: 'file', name: n, getFile: async () => Array.isArray(v) ? new w.File([v[0]], n, { type: v[1] }) : new w.File([v], n, { type: 'text/plain' }) }; },
  });
  w.__fdir = fdir('');
  run(`dir = __fdir; fileName = '거북이날다_1화.ndc'; folderFiles = ['거북이날다_1화.ndc']; viewFiles = ['거북이날다_1화_소설.ndc', '거북이날다_1화_영상.ndc']; dirty = false;`);
  const mineW = [[200, { works: [{ id: 'w1', title: '거북이날다', pen: '바다작가', status: 'live', medium: 'webtoon', episodes: [] }] }]];
  // 소설
  calls = []; plan = { 'GET /v1/pub/mine': mineW.slice(), 'POST /v1/pub/works': [[201, { id: 'w1-novel' }]], 'PUT /v1/pub/works/w1-novel/episodes/1': [[200, { n: 1, status: 'live', rev: 1 }]] };
  w.__p = run('pubOpen()'); ok(await until(() => $('#pub-dlg').open), '소설 올리기 창');
  ok([...$('#pub-med').options].map(o => o.value).join() === 'webtoon,novel,video' && $('#pub-med').value === 'webtoon', '판 고르기: 이 화에 있는 판만 (웹툰·소설·영상)');
  $('#pub-med').value = 'novel'; $('#pub-med').dispatchEvent(new w.Event('change'));
  ok($('#pub-work-row').hidden && !$('#pub-new').hidden && $('#pub-ai').closest('label').hidden, '소설: 웹툰 작품은 고르지 않음(판이 다르면 다른 작품) → 처음 올리기, AI 그림 표시는 숨김');
  $('#pub-pen').value = '바다작가'; $('#pub-rights').checked = true; $('#pub-go').click();
  await until(() => $('#prob-dlg').open);
  ok(seq().join(' | ') === 'GET /v1/pub/mine | POST /v1/pub/works | PUT /v1/pub/works/w1-novel/episodes/1', '소설 순서: mine → works → episodes (굽기·그림 없음)');
  ok(calls[1].body.medium === 'novel' && calls[1].body.ai === false && !('cover' in calls[1].body) && calls[2].body.ndc.includes('바다가 보였다.\n그는 걸었다.') && !calls[2].body.ndc.includes('assets/') && calls[2].body.title === '' && !('images' in calls[2].body), '소설: medium novel, 화 글 전체(ndc)에서 그림 줄은 뺌');
  ok($('#prob-h').textContent === '올렸어요: 거북이날다 1화', '소설 올리기 끝');
  probClose(); await wait();
  // 영상
  w.__autoAsk = true;
  calls = []; plan = { 'GET /v1/pub/mine': mineW.slice(), 'POST /v1/pub/blobs/missing': [[200, { missing: [sha('VIDEO-BYTES'), sha('RIFFxxxxWEBPpic')] }]], 'POST /v1/pub/works': [[201, { id: 'w1-video' }]], 'PUT /v1/pub/works/w1-video/episodes/1': [[200, { n: 1, status: 'live', rev: 1 }]] };
  w.__p = run('pubOpen()'); await until(() => $('#pub-dlg').open);
  $('#pub-med').value = 'video'; $('#pub-med').dispatchEvent(new w.Event('change'));
  $('#pub-pen').value = '바다작가'; $('#pub-rights').checked = true; $('#pub-go').click();
  await until(() => $('#prob-dlg').open);
  ok(seq().join(' | ') === 'GET /v1/pub/mine | POST /v1/pub/blobs/missing | PUT /v1/pub/blobs/<h> | PUT /v1/pub/blobs/<h> | POST /v1/pub/works | PUT /v1/pub/works/w1-video/episodes/1', '영상 순서: mine → missing → 영상·그림 PUT → works → episodes');
  const vEp = calls[5].body, vH = sha('VIDEO-BYTES'), pH = sha('RIFFxxxxWEBPpic');
  ok(calls[4].body.medium === 'video' && calls[4].body.cover === `assets/${pH}.webp`, '영상: medium video, 표지는 첫 그림');
  ok(vEp.ndc === `---\ntitle: 거북이날다\nepisode: 1\nmedium: video\n---\n### 1\n#### 대사\n하루: 따라오지 마!\n효과음: 찰박\n#### 결과\n- 영상: ![](assets/${vH}.mp4)\n### 2\n#### 결과\n- 채택: ![](assets/${pH}.webp)\n` && vEp.title === '', '영상 ndc: 컷 순서대로 영상(없으면 채택 그림), 경로는 assets/<sha256>.<확장자>, 빈 컷은 뺌, 대사 칸도 같이 (나도컷 영상 아래 글)');
  ok(calls[2].p.includes(pH) && calls[3].p.includes(vH), '그림을 먼저(4개씩), 영상은 그 뒤 1개씩 (서버 메모리)');
  {
    const syn = run(`pubSynopsis(${JSON.stringify('\\# 기획서\n\n\\## 1. 기본 정보\n- 장르: 드라마\n\n\\## 5. 전체 시놉시스\n\n17세 **강하루**는 집을 떠난다.\n\n- 거리에서 산다.\n\n\\## 6. 인물\n- 하루')})`);
    ok(syn === '17세 강하루는 집을 떠난다.\n\n거리에서 산다.', '소개: 기획서 통째가 아니라 시놉시스 제목 아래 글만, 마크다운 기호 뺌 (' + JSON.stringify(syn) + ')');
    ok(run(`pubSynopsis('가.'.repeat(400))`).length <= 500 && run(`pubSynopsis('')`) === '', '소개: 500자 안에서 문장 끝으로 자름, 없으면 빈 칸');
  }
  probClose(); await wait();
  // 30MB 넘는 영상
  FILES['assets/v1.mp4'] = [new Uint8Array(31 * 1048576), 'video/mp4'];
  calls = []; plan = { 'GET /v1/pub/mine': mineW.slice() };
  w.__p = run('pubOpen()'); await until(() => $('#pub-dlg').open);
  $('#pub-med').value = 'video'; $('#pub-med').dispatchEvent(new w.Event('change'));
  $('#pub-pen').value = '바다작가'; $('#pub-rights').checked = true; $('#pub-go').click();
  await until(() => $('#prob-dlg').open);
  ok($('#prob-why').textContent === '1번 컷 영상이 30MB를 넘어요. 영상을 줄인 뒤 다시 올려 주세요.' && seq().join() === 'GET /v1/pub/mine', '30MB 넘는 영상 → 가운데 창 "1번 컷 영상이 30MB를 넘어요", 아무것도 안 올림');
  probClose(); await wait();
  delete w.__autoAsk;
  run('dir = null; folderFiles = []; viewFiles = []; fileName = "";');
  // 저장 안 한 고침이 있으면 먼저 저장하라고 묻는다 (취소면 안 올림)
  run('dir = {}; dirty = true;'); w.__autoAsk = false; calls = [];
  await run('pubOpen()');
  ok(calls.length === 0 && !$('#pub-dlg').open, '저장 안 한 고침 → 먼저 저장할지 묻고, [취소]면 멈춤');
  run('dir = null; dirty = false;'); delete w.__autoAsk;
  // 올리기 중 저장: 철칙 4 스타일 창은 올리기 창 위에 겹치지 않고, 결과 창을 닫은 뒤에 뜬다 (2026-12-03 게시 세션)
  {
    run(`window.__ord = []; window.__keep = { save, askStyle, pubForm, pubRun, nadoFetch };
      save = async (as, o) => { __ord.push('save:' + !!o?.noStyle); dirty = false; };
      askStyle = async () => { __ord.push('style'); };
      nadoFetch = async () => ({ works: [] });
      pubForm = async () => { __ord.push('form'); return { med: 'webtoon' }; };
      pubRun = () => { __ord.push('run'); return new Promise(r => { window.__closeResult = () => { __ord.push('result-closed'); r(); }; }); };
      dir = {}; dirty = true;`);
    w.__autoAsk = true;
    w.__p2 = run('pubOpen()'); await wait(80);
    const before = run('__ord.join()');
    run('__closeResult()'); await w.__p2;
    ok(before === 'save:true,form,run' && run('__ord.join()') === 'save:true,form,run,result-closed,style', '올리기 중 저장은 스타일 창 없이 저장 → 올리기 → 결과 창을 닫은 뒤 스타일 창 (' + run('__ord.join()') + ')');
    run(`({ save, askStyle, pubForm, pubRun, nadoFetch } = __keep); dir = null; dirty = false;`); delete w.__autoAsk;
  }
  // 장르: 스타일 칸(taste)이 비어 있으면 작품설정 화면에서 고른 장르 칩을 쓴다 (성인 라벨은 장르가 아님)
  {
    run(`window.__keepT = setting.taste; setting.taste = { genres: [], audience: '' }; synGenres = ['modfan', 'adult', 'drama'];`);
    calls = []; plan = { 'GET /v1/pub/mine': [[200, { works: [] }]] };
    w.__p3 = run('pubOpen()'); await until(() => $('#pub-dlg').open);
    const gv = [...$('#pub-genres').querySelectorAll('input')].map(x => x.value + (x.checked ? '+' : ''));
    ok(gv.join() === '현대 판타지+,드라마·감성+', '장르: 작품설정에서 고른 칩(현대 판타지·드라마)이 올리기 창에 체크되어 나옴, 성인 라벨 제외 (' + gv.join() + ')');
    $('#pub-dlg').close(); $('#pub-dlg').dispatchEvent(new w.Event('close')); await wait(80);
    run(`setting.taste = __keepT; synGenres = [];`);
  }

  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
  w.close();
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
