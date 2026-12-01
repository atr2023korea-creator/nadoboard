// 레퍼런스 분류기: 분류 기준, 예전 낱말 모으기, 내보내기 형식, Claude 제안(가짜 Claude), 확인 화면(말풍선·번역 짝·키보드)
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { JSDOM } = require('jsdom');
const T = require('../tools/ref-sort/taxonomy');
const lib = require('../tools/ref-sort/lib');
const sug = require('../tools/ref-sort/suggest');
const { createServer, clean } = require('../tools/ref-sort/server');

const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const ROOT = path.join(__dirname, '..');

/* ---------- 분류 기준 ---------- */
{
  const keys = T.FACETS.map(f => f.key);
  ok(['style', 'pose', 'expression', 'camera', 'place', 'time', 'costume', 'props', 'lighting'].every(k => keys.includes(k)), '분야가 모두 있음 (시간·날씨 포함)');
  let dup = [], bad = [];
  for (const f of T.FACETS) {
    const seen = new Set();
    for (const v of T.values(f)) { if (seen.has(v[0])) dup.push(f.key + '.' + v[0]); seen.add(v[0]); if (!/^[a-z0-9]+$/.test(v[0]) || !v[1] || !v[2]) bad.push(f.key + '.' + v[0]); }
    if (!f.ko || !f.en || !f.hint || !f.hintEn || !(f.max > 0)) bad.push(f.key);
    for (const [g] of f.groups) if (g && !T.GROUP_EN[g]) bad.push('묶음 ' + g);
  }
  ok(!dup.length, '분야 안에서 값 키가 겹치지 않음 ' + dup.join(','));
  ok(!bad.length, '값마다 키·한국어·영어, 분야마다 이름·설명·최대 개수 ' + bad.join(','));
  ok(T.RATINGS.map(r => r[0]).join() === 'all,12,15,19', '등급은 편집기 RATINGS 와 같은 키');
  const html = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8');
  ok(/const RATINGS = \['all', '12', '15', '19'\]/.test(html), '편집기 RATINGS 도 그대로');
  // 같은 뜻 낱말이 다른 분야의 같은 이름과 엇갈려도 같은 분야를 먼저 고름
  ok(lib.lookup('정면', 'camera').facet === 'camera' && lib.lookup('정면', 'pose').facet === 'pose', '같은 낱말은 같은 분야 값을 먼저');
  ok(lib.lookup('약한 로우 앵글', 'camera').key === 'low' && lib.lookup('로우앵글', 'camera').key === 'low', '띄어쓰기·변형이 달라도 로우 앵글로');
  ok(lib.lookup('올려다봄', 'expression').facet === 'pose', '표정에 잘못 든 시선은 자세로 옮김');
  ok(lib.lookup('귀걸이', 'props').facet === 'costume', '소품에 잘못 든 장신구는 의상으로 옮김');
  ok(T.limitGroups(T.facetOf('camera'), ['ecu', 'cu', 'low', 'high', 'center', 'diagonal']).join() === 'ecu,low,center,diagonal', '샷 크기·앵글은 하나만, 구도는 여럿');
}

/* ---------- 문서가 기준과 같은지 ---------- */
{
  const doc = fs.readFileSync(path.join(ROOT, 'REF-TAXONOMY.md'), 'utf8').replace(/\r\n/g, '\n'); // 윈도우 체크아웃(CRLF)에서도 같게
  ok(lib.updateDoc(doc) === doc, 'REF-TAXONOMY.md 값 표가 taxonomy.js 와 같음 (다르면 node tools/ref-sort/sort.js doc)');
  ok(['REF-TAXONOMY.md', 'tools/ref-sort/review.html', 'tools/ref-sort/lib.js', 'tools/ref-sort/taxonomy.js'].every(f => !/[\w.-]+@[\w-]+\.[a-z]{2,}/i.test(fs.readFileSync(path.join(ROOT, f), 'utf8'))), '개인 이름·이메일 없음 (철칙 5)');
}

{
  const f = path.join(ROOT, 'tools/ref-sort/aliases.json'), txt = fs.readFileSync(f, 'utf8'), al = JSON.parse(txt);
  ok(JSON.stringify(al) === JSON.stringify(lib.aliasTable()), 'aliases.json 이 taxonomy.js 와 같음 (다르면 sort.js doc)');
  ok(Buffer.byteLength(txt) < 12 * 1024 && al['로우 앵글'].includes('앙각') && !al['로우 앵글'].includes('약한 로우 앵글') && al['노을·저녁'].includes('석양'), `같은 뜻 낱말 표는 작게 (${Buffer.byteLength(txt)}바이트), 이름을 품은 말은 뺌`);
}

/* ---------- 선 분야와 선 견본 ---------- */
{
  const f = T.facetOf('line');
  ok(f && f.single.length === 4 && f.groups.every(([g]) => T.GROUP_EN[g]), '선 분야: 굵기·도구·성격·색은 하나씩, 묶음 이름 영어 짝');
  const dir = path.join(ROOT, 'tools/ref-sort/line-samples'), S = JSON.parse(fs.readFileSync(path.join(dir, 'samples.json'), 'utf8'));
  const keys = T.values(f).map(v => v[0]);
  ok(S.items.length === keys.length && keys.every(k => S.items.some(x => x.key === k)), `선 값마다 견본 한 장 (${S.items.length}/${keys.length})`);
  ok(S.items.every(x => [x.file, x.zoom].every(n => n && fs.existsSync(path.join(dir, n)) && fs.statSync(path.join(dir, n)).size < 40 * 1024)), '선 견본: 전체·확대 두 장, 작은 webp');
  ok(S.items.every(x => x.words && x.tool && x.prompt && x.source === '직접 만든 것(AI 생성)' && !/\b(in the style of|by [A-Z][a-z]+ [A-Z])/.test(x.prompt)), '선 견본: 그림 AI 낱말·도구·프롬프트 기록, 작가 이름 없음');
  ok(require('../tools/ref-sort/line-samples').prompts().every(p => p.prompt.includes('all-ages') && !/\d+-year-old/.test(p.prompt)), '선 견본: 전체 이용가, 나이 어린 인물 얼굴 확대 없음');
}

/* ---------- 카메라 견본 (나도리 한 명, 카메라만 바꿈) ---------- */
{
  const dir = path.join(ROOT, 'tools/ref-sort/camera-samples'), S = JSON.parse(fs.readFileSync(path.join(dir, 'samples.json'), 'utf8'));
  const C = require('../tools/ref-sort/camera-samples'), keys = T.values(T.facetOf('camera')).map(v => v[0]);
  ok(Object.keys(C.CAMERA).every(k => keys.includes(k)) && ['ecu', 'cu', 'bust', 'ms', 'full', 'long', 'eye', 'low', 'high', 'dutch', 'frontal', 'side', 'quarter', 'back'].every(k => C.CAMERA[k]), '카메라 견본: 샷 크기·앵글·방향은 모두, 값 키는 분류 기준 그대로');
  ok(S.items.length === Object.keys(C.CAMERA).length && S.items.every(x => fs.existsSync(path.join(dir, x.file)) && fs.statSync(path.join(dir, x.file)).size < 40 * 1024), `카메라 견본: 값마다 한 장, 작은 webp (${S.items.length})`);
  ok(S.items.every(x => x.tip && x.tip.ko && x.tip.en && /나도리/.test(x.tool)), '카메라 견본: 연출 뜻 한·영, 나도리 참조로 만듦');
  ok(/강/.test(C.CAMERA.low[1]) && /약/.test(C.CAMERA.high[1]) && /믿음/.test(C.CAMERA.eye[1]), '앵글 뜻: 올려다보기=강함, 내려다보기=약함, 눈높이=믿음');
  ok(C.prompts().every(p => p.prompt.includes('all-ages')) && !/full shot/.test(C.CAMERA.low[0]), '카메라 견본: 전체 이용가, 로우 앵글은 전신을 아래에서 찍지 않음');
}

/* ---------- 그림체 견본 (직접 만든 그림) ---------- */
{
  const dir = path.join(ROOT, 'tools/ref-sort/style-samples'), S = JSON.parse(fs.readFileSync(path.join(dir, 'samples.json'), 'utf8'));
  const keys = T.values(T.facetOf('style')).map(v => v[0]);
  ok(S.items.length === keys.length && keys.every(k => S.items.some(x => x.key === k)), `그림체 값마다 견본 한 장 (${S.items.length}/${keys.length})`);
  ok(S.items.every(x => fs.existsSync(path.join(dir, x.file)) && fs.statSync(path.join(dir, x.file)).size < 40 * 1024), '견본은 작은 webp 파일 (장당 40KB 아래)');
  ok(S.items.every(x => x.tool && x.prompt && x.source === '직접 만든 것(AI 생성)'), '그림마다 만든 도구·프롬프트·출처 기록');
  ok(S.items.every(x => !/\b(in the style of|by [A-Z][a-z]+ [A-Z])/.test(x.prompt)) && require('../tools/ref-sort/style-samples').prompts().every(p => p.prompt.includes('all-ages')), '작가 이름으로 흉내 내지 않음, 전체 이용가');
  const html = fs.readFileSync(path.join(ROOT, 'tools/ref-sort/styles.html'), 'utf8');
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:4318/styles', beforeParse(w) { w.fetch = async () => ({ ok: true, json: async () => S }); } });
  setTimeout(() => {
    const d = dom.window.document, I = dom.window.eval('I18N');
    ok(Object.keys(I.ko).sort().join() === Object.keys(I.en).sort().join(), '견본 화면 번역 짝');
    const btns = [...d.querySelectorAll('button')];
    ok(btns.length >= S.items.length * 2 && btns.every(b => b.getAttribute('data-tip')) && !d.querySelector('[title]'), `견본 화면 모든 버튼 말풍선 (${btns.length}개)`);
  }, 30);
}

/* ---------- 예전 낱말 모으기 ---------- */
const ITEMS = [
  { id: 'a1', url: 'https://example.com/a.jpg', kind: 'image', title: '로우앵글 검객', genres: ['sword'], audience: 'seinen', thumb: 'thumbs/a1.jpg',
    style: { summary: '굵은 선' }, tags: ['검객'], mood: [], directing: [],
    facets: { medium: ['webtoon', 'shortform'], style: ['극화체'], pose: ['칼을 듦', '정면'], expression: ['무표정', '올려다봄'], camera: ['약한 로우 앵글', '전신', '정면'], place: ['흰 배경'], costume: ['낡은 무사복', '이상한 망토장식'], props: ['카타나', '귀걸이'], lighting: ['플랫 라이트', '저채도'] } },
  { id: 'b2', url: '내 파일: 스크린샷 1.png', kind: 'file', title: '노을 지는 옥상 소녀', genres: ['drama'], style: { summary: '수채화풍 그림' }, tags: ['노을', '옥상'], mood: ['쓸쓸함'], directing: [{ name: '로우 앵글', how: '' }] },
];
{
  const p = lib.propose(ITEMS[0]);
  ok(p.facets.camera.includes('low') && p.facets.camera.includes('full') && p.facets.camera.includes('frontal'), '구도·카메라 낱말을 값으로');
  ok(p.facets.pose.includes('sword') && p.facets.pose.includes('front') && p.facets.pose.includes('lookup'), '자세 + 표정에서 옮긴 시선');
  ok(p.facets.costume.includes('martial') && p.facets.costume.includes('jewelry'), '의상 + 소품에서 옮긴 장신구');
  ok(p.free.costume && p.free.costume.includes('이상한 망토장식'), '열린 분야는 목록 밖 낱말을 남김');
  ok(p.medium.join() === 'webtoon,short', '매체 예전 키(shortform)도 편집기 키로');
  ok(p.facets.time.length === 0, '단색 배경이면 시간·날씨는 비움');
  ok(p.rating === '12' && p.conf > 0.7, `무기 장르는 12세, 확신 높음 (${p.conf})`);
  const n = lib.propose({ ...ITEMS[0], rating: '19', facets: { ...ITEMS[0].facets, place: ['골목'], time: ['밤', '비'] } });
  ok(n.rating === '19' && n.facets.time.join() === 'night,rain', '새 수집기의 등급·시간·날씨는 그대로 받음');
  const q = lib.propose(ITEMS[1]);
  ok(q.facets.time.includes('dusk') && q.facets.place.includes('roof') && q.facets.style.includes('watercolor'), '분야 없는 내 그림은 제목·태그로 추정');
  ok(q.conf < 0.4 && q.notes.some(n => n.includes('미리보기 없음')), '미리보기 없는 것은 확신 낮게 (먼저 확인)');
}

/* ---------- 내보내기 형식 ---------- */
{
  const props = lib.proposeAll(ITEMS);
  const review = { a1: clean({ medium: ['anime'], facets: { pose: ['sit', 'nope'], camera: ['cu', 'low'] }, free: { place: ['  비 오는 골목  '] }, rating: '15', genres: ['sword', 'action'], audience: 'shonen', ok: true }) };
  const out = lib.exportLibrary({ about: 'x', items: ITEMS }, ITEMS, props, review);
  const a = out.items[0], b = out.items[1];
  ok(out.about === 'x' && out.items.length === 2, '보관함 모양(about·items) 그대로');
  ok(a.facets.pose.join() === '앉음' && a.facets.camera.join() === '클로즈업,로우 앵글', '사람이 고친 것이 먼저, 분야는 한국어 이름 배열');
  ok(a.facets.place.join() === '비 오는 골목' && a.facets.medium.join() === 'anime' && a.rating === '15' && a.audience === 'shonen', '목록 밖 낱말·매체 키·등급·독자층');
  ok(!('expression' in a.facets), '빈 분야는 적지 않음 (토큰 최소)');
  ok(a.url === ITEMS[0].url && a.thumb === ITEMS[0].thumb && a.style.summary === '굵은 선', '출처·미리보기·그림체 글은 그대로');
  ok(b.facets.time && b.facets.time.includes('노을·저녁'), '제안만 있는 것도 내보냄');
  const docs = lib.dbDocs(out.items);
  ok(docs[0].data.url && !docs[0].data.thumb && !('url' in docs[1].data), 'db 문서: 출처는 남기고 내 파일 이름·그림 경로는 뺌');
  // 편집기 [🔎 추천]이 내보낸 낱말로 찾는지 (편집기와 같은 방식: 컷 글에 낱말이 들어 있으면)
  const cut = '로우 앵글로 앉음 자세의 검객을 클로즈업';
  ok(Object.entries(a.facets).filter(([k]) => k !== 'medium').flatMap(([, v]) => v).filter(w => w.length >= 2 && cut.includes(w)).length >= 3, '편집기 추천에 걸리는 낱말');
}

/* ---------- Claude 제안 (가짜 Claude) ---------- */
(async () => {
  const sys = sug.systemPrompt();
  ok(T.FACETS.every(f => T.values(f).every(v => sys.includes(v[0] + '=' + v[1]))), '시스템 글에 모든 값 키=이름');
  const calls = [];
  const fake = answer => ({ beta: { messages: { create: async req => { calls.push(req); return { content: [{ type: 'text', text: JSON.stringify(answer) }] }; } } } });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'refsort-'));
  fs.mkdirSync(path.join(dir, 'thumbs'));
  fs.writeFileSync(path.join(dir, 'thumbs', 'a1.jpg'), Buffer.from('ffd8ffe0', 'hex'));
  fs.writeFileSync(path.join(dir, 'library.json'), JSON.stringify({ about: '시험', items: ITEMS }));
  const before = fs.readFileSync(path.join(dir, 'library.json'), 'utf8');
  const answer = { medium: ['webtoon', 'xx'], facets: { pose: ['run', 'fly'], camera: ['cu', 'low', 'center', 'fg', 'persp'] }, free: { place: ['비 오는 부둣가', '교실'] }, rating: '15', audience: 'seinen', conf: 0.9 };
  const r = await sug.suggestLow(dir, { client: fake(answer), limit: 5 });
  ok(r.done === 2, 'Claude 제안 2개');
  const req = calls[0];
  ok(req.system[0].cache_control && req.output_config.format.type === 'json_schema', '시스템 글 캐시, 답은 정해진 모양');
  ok(calls.some(c => c.messages[0].content.some(b => b.type === 'image')) && calls.some(c => !c.messages[0].content.some(b => b.type === 'image')), '미리보기 있으면 그림, 없으면 글로');
  const P = lib.paths(dir), props = lib.readJson(P.proposals);
  const a = props.a1, b = props.b2;
  ok(a.from === 'claude' && a.facets.pose.join() === 'run' && a.facets.camera.length === 4 && a.medium.join() === 'webtoon', '모르는 키는 버리고 최대 개수로');
  ok(a.free.place && a.free.place.join() === '비 오는 부둣가', '목록에 있는 낱말(교실)은 목록 밖 낱말로 두지 않음');
  ok(b.conf <= 0.5, '그림 없이 글로만 한 제안은 확신 0.5 이하');
  ok(fs.readFileSync(path.join(dir, 'library.json'), 'utf8') === before, '보관함 원본은 바꾸지 않음');

  /* ---------- 서버 ---------- */
  const srv = createServer(dir); await new Promise(o => srv.listen(0, '127.0.0.1', o));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const bad = await new Promise(o => require('http').get({ host: '127.0.0.1', port: srv.address().port, path: '/api/data', headers: { host: 'evil.example' } }, res => { res.resume(); o(res.statusCode); }));
  ok(bad === 403, '다른 주소 이름으로 온 요청은 막음');
  const data = await (await fetch(base + '/api/data')).json();
  ok(data.items.length === 2 && data.facets.length === T.FACETS.length && data.proposals.a1, '자료 API');
  ok((await fetch(base + '/thumb/a1')).status === 200 && (await fetch(base + '/thumb/..%2Flibrary')).status === 404, '미리보기는 id 로만');
  const post = await fetch(base + '/api/review', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'a1', data: { facets: { pose: ['sit'] }, rating: '99', ok: true } }) });
  const rev = lib.readJson(P.review);
  ok(post.status === 200 && rev.a1.facets.pose.join() === 'sit' && rev.a1.rating === 'all' && rev.a1.ok, '확인 저장 (이상한 값은 거름)');
  srv.close();

  /* ---------- 확인 화면 ---------- */
  const html = fs.readFileSync(path.join(ROOT, 'tools/ref-sort/review.html'), 'utf8');
  const saved = [];
  const dom = new JSDOM(html, {
    runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:4318/',
    beforeParse(w) {
      w.fetch = async (u, o) => {
        if (u === '/api/data') return { ok: true, json: async () => data };
        if (u === '/api/review') { saved.push(JSON.parse(o.body)); return { ok: true, json: async () => ({ ok: true }) }; }
        return { ok: false, json: async () => ({}) };
      };
      w.HTMLElement.prototype.scrollIntoView = () => {};
    },
  });
  await new Promise(o => setTimeout(o, 50));
  const w = dom.window, d = w.document;
  const I = w.eval('I18N');
  const ko = Object.keys(I.ko).sort().join(), en = Object.keys(I.en).sort().join();
  ok(ko === en, `번역 짝 ko ${Object.keys(I.ko).length} / en ${Object.keys(I.en).length}`);
  const btns = [...d.querySelectorAll('button')];
  ok(btns.length > 100 && btns.every(b => (b.getAttribute('data-tip') || '').trim()), `모든 버튼 말풍선 (${btns.length}개)`);
  ok(!d.querySelector('[title]'), '브라우저 기본 title 툴팁은 쓰지 않음');
  ok([...d.querySelectorAll('input')].every(i => i.getAttribute('data-tip')), '입력 칸도 말풍선');
  // 확신 낮은 것(b2, 0.5 이하)이 먼저
  ok(d.querySelector('#main h2').textContent === ITEMS[1].title, '확신 낮은 것을 먼저 보여 줌');
  const first = d.querySelector('#main .chip');
  first.dispatchEvent(new w.FocusEvent('focusin', { bubbles: true }));
  ok(d.querySelector('#tip').style.display === 'block', '키보드 포커스에도 말풍선');
  d.querySelector('#b-tips').click();
  first.dispatchEvent(new w.FocusEvent('focusin', { bubbles: true }));
  ok(d.querySelector('#tip').style.display === 'none', '설정에서 말풍선 끄기');
  // 칩 누르고 Enter 로 확인 → 저장
  const run = [...d.querySelectorAll('#main .chip')].find(c => c.textContent === '달리기');
  const wasOn = run.classList.contains('on');
  run.click();
  d.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await new Promise(o => setTimeout(o, 20));
  ok(saved.length === 1 && saved[0].id === 'b2' && saved[0].data.ok && saved[0].data.facets.pose.includes('run') !== wasOn, 'Enter 로 확인·저장');
  d.querySelector('#b-lang').click();
  ok(d.querySelector('h1').textContent === I.en.h && [...d.querySelectorAll('#main .chip')].some(c => c.textContent === 'Running'), '영어로 바꾸면 값 이름도 영어');
  fs.rmSync(dir, { recursive: true, force: true });
})().catch(e => { console.log('FAIL 실행 오류 ' + e.stack); process.exitCode = 1; });
