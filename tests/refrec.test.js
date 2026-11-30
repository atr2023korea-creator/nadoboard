// 새 방향 7: 컷의 레퍼런스 칸에 분야별(자세·표정·구도·배경…) 레퍼런스 추천, 작은 미리보기 넣기
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const REFS = [
  { title: '비 오는 골목 뒤돌아봄', genres: ['thriller'], style: { summary: '거친 먹선' }, facets: { medium: ['webtoon'], pose: ['뒤돌아봄'], place: ['비 오는 골목'], camera: ['로우 앵글'] }, thumb: PNG },
  { title: '교실 클로즈업 울음', genres: ['drama'], style: { summary: '수채' }, facets: { medium: ['anime'], expression: ['울음'], place: ['교실'], camera: ['클로즈업'] }, thumb: 'https://evil.example/x.jpg' },
  { title: '숏폼 네온', genres: ['thriller'], style: { summary: '네온' }, facets: { medium: ['shortform'], lighting: ['네온'] } },
];
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://claude.ai/',
  beforeParse(w) {
    const db = { collection: () => ({ limit: () => ({ get: async () => ({ docs: REFS.map(d => ({ data: () => d })) }) }) }) };
    w.claude = { use: async n => (n === 'db' ? db : null) };
    w.Blob = globalThis.Blob;
    w.fetch = async u => ({ blob: async () => new Blob(['png'], { type: 'image/png' }) });
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
let n = 0; w.URL.createObjectURL = () => 'blob:x' + (n++);
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };

(async () => {
  await wait(250);
  run(`setting.taste.genres = ['thriller']; doc.scenes[0].cuts[0].scene = '민수가 비 오는 골목에서 뒤돌아봄. 로우 앵글'; render();`);
  const b = [...w.document.querySelectorAll('#rows td.refs button')].find(x => x.textContent === '🔎 추천');
  ok(b && b.classList.contains('need-refs') && b.dataset.tip.startsWith('분야별 레퍼런스 추천\n'), '레퍼런스 칸에 [🔎 추천] (레퍼런스가 있을 때만 보임), 말풍선');
  b.click();
  ok($('#refrec-dlg').open && $('#refrec-desc').textContent.startsWith('#1-1 · 장면 글에서 찾은 낱말:') && $('#refrec-desc').textContent.includes('비 오는 골목'), '장면 글에서 분야 낱말을 찾음');
  const cards = [...w.document.querySelectorAll('#refrec-list .rr')];
  ok(cards.length === 1 && cards[0].querySelector('b').textContent === '비 오는 골목 뒤돌아봄' && cards[0].querySelector('.rr-hit').textContent.includes('자세: 뒤돌아봄') && cards[0].querySelector('img').getAttribute('src') === PNG, '맞는 것만, 분야·낱말과 미리보기를 보여 줌');
  ok($('#refrec-facets').children.length === 11 && [...w.document.querySelectorAll('#refrec-dlg button')].every(x => x.dataset.tip), '분야 고르기 칩(모든 분야 + 10분야, 시간·날씨·선 포함), 모든 버튼 말풍선');
  cards[0].querySelector('button').click(); await wait(80);
  ok(run('doc.scenes[0].cuts[0].refs.length') === 1 && run('doc.scenes[0].cuts[0].refs[0].role') === '자세' && run('doc.scenes[0].cuts[0].refs[0].img.blob.type') === 'image/png', '넣기: 미리보기 그림이 레퍼런스로, 용도 = 분야');
  ok($('#toast').textContent === '#1-1 레퍼런스에 넣었어요 (자세)', '알림');
  // 분야 고르기
  [...w.document.querySelectorAll('#refrec-facets .chip')].find(c => c.textContent === '배경').click();
  ok($('#refrec-list .rr .rr-hit').textContent === '배경: 비 오는 골목', '분야(배경)만 보기');
  // 낱말이 안 맞으면 장르·매체로, 다른 주소의 미리보기는 쓰지 않음
  run(`doc.scenes[0].cuts[0].scene = '아무 것도 안 맞는 글'; setting.medium = 'anime'; setting.taste.genres = ['drama']`);
  [...w.document.querySelectorAll('#refrec-facets .chip')][0].click();
  ok($('#refrec-desc').textContent.includes('장르·매체로 골랐어요') && $('#refrec-list .rr b').textContent === '교실 클로즈업 울음' && !$('#refrec-list img') && $('#refrec-list .rr-noimg'), '맞는 낱말이 없으면 장르·매체로, 외부 주소 미리보기는 안 보여 줌');
  ok(run(`recommendRefs(doc.scenes[0].cuts[0], '').list.length`) === 1, '점수 0인 것은 빼기');
  run(`setting.medium = 'short'; setting.taste.genres = []`);
  ok(run(`recommendRefs(doc.scenes[0].cuts[0], '').list.map(x => x.r.title).join()`) === '숏폼 네온', "수집기의 매체 이름 shortform 도 숏폼으로 알아봄");
  // 미리보기 없으면 글로 연출 의도에
  [...w.document.querySelectorAll('#refrec-facets .chip')][0].click();
  w.document.querySelector('#refrec-list .rr button').click(); await wait(60);
  ok(run('doc.scenes[0].cuts[0].intent').includes('네온'), '미리보기가 없으면 분야 설명을 연출 의도에 글로');
  // 시간·날씨, 띄어쓰기 무시, 작품 등급보다 높은 레퍼런스 빼기
  run(`refLib.push({ title: '밤비', genres: [], style: { summary: 'x' }, facets: { time: ['비 오는 밤'], camera: ['로우 앵글'] } }, { title: '19금', genres: [], style: { summary: 'x' }, rating: '19', facets: { camera: ['로우 앵글'] } }); doc.scenes[0].cuts[0].scene = '비오는 밤, 로우앵글로'; setting.rating = '15'`);
  const rr = run(`JSON.stringify(recommendRefs(doc.scenes[0].cuts[0], '').list.map(x => [x.r.title, x.hits.map(h => h[0] + ':' + h[1]).join()]))`);
  ok(rr.includes('"밤비","camera:로우 앵글,time:비 오는 밤"') && rr.includes('비 오는 골목 뒤돌아봄') && !rr.includes('19금'), '시간·날씨 분야, 띄어쓰기 무시("로우앵글"=로우 앵글), 15세 작품엔 19세 레퍼런스 빼기');
  run(`setting.rating = '19'`);
  ok(run(`recommendRefs(doc.scenes[0].cuts[0], '').list.some(x => x.r.title === '19금')`), '19세 작품이면 보여 줌');
  run(`doc.scenes[0].cuts[0].scene = '앙각으로 석양을'`);
  const al = run(`JSON.stringify(recommendRefs(doc.scenes[0].cuts[0], 'camera').list.map(x => x.hits.map(h => h[1]).join()))`);
  ok(run(`REF_ALIASES['로우 앵글'].includes('앙각')`) && al.includes('로우 앵글'), '같은 뜻 낱말: "앙각" → 로우 앵글');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
