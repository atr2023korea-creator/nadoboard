// 나도 영상편집기 (video/editor.html): 컷 영상·그림 고르기, 편집 기록(_영상편집.md) 읽기·쓰기, 순서·길이·빼기·전환·소리,
// 화면(글자 메뉴, 모든 버튼·메뉴 말풍선, 번역 짝, 작품 열기, 타임라인, 속성, 저장, 내보내기)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const A = require(path.join(ROOT, 'video', 'animatic-core.js'));
const E = require(path.join(ROOT, 'video', 'editor-core.js'));
const SAMPLE = path.join(ROOT, 'samples', '나도웹툰');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const near = (a, b) => Math.abs(a - b) < 1e-6;

/* ---------- 컷 영상 고르기 ---------- */
const pc = r => E.pickClip({ results: r });
ok(pc('- ![](assets/a.png)\n- 영상: ![](assets/a.mp4)').kind === 'video' && pc('- ![](assets/a.png)\n- 영상: ![](assets/a.mp4)').path === 'assets/a.mp4', '결과에 영상이 있으면 그림보다 영상');
ok(pc('- 영상: ![](assets/a.mp4)\n- 채택: ![](assets/b.webm)').path === 'assets/b.webm' && pc('- 채택: ![](assets/b.webm)').from === 'adopted', '채택한 영상 먼저');
ok(pc('- 채택: ![](assets/a.png)').kind === 'image' && E.pickClip({ sketch: '![](assets/c.svg)' }).from === 'sketch' && E.pickClip({}).kind === 'none', '영상 없으면 그림 → 콘티 → 장면 글');

/* ---------- 편집 기록 ---------- */
const ep1 = A.parseNdc(fs.readFileSync(path.join(SAMPLE, '나도웹툰_1화.ndc'), 'utf8'));
const base = E.buildEdit(ep1, null, {});
ok(base.ndcIds.join(',') === '1-1,1-2,1-3,2-1,2-2' && base.shown.length === 5, '편집 없으면 대본 순서 그대로 컷 5개');
const tl0 = A.buildTimeline(ep1);
ok(near(base.total, tl0.total) && base.clips.every((c, i) => near(c.dur, tl0.cuts[i].dur)), '편집 없으면 애니매틱과 같은 길이');

const edText = `---
format: nado-video
version: 0.1
episode: 1
aspect: 9:16
---

## 컷
순서: 1-2 1-1 2-2
- 1-1: 길이 4초, 시작 0.5초, 전환 디졸브 0.5초, 소리 끔
- 2-1: 빼기

## 소리
- 음악: assets/bgm.mp3, 볼륨 40%
- 음성: assets/a.mp3, 시작 3.2초
`;
const ed = E.parseEdit(edText);
ok(ed.meta.aspect === '9:16' && ed.order.join() === '1-2,1-1,2-2', '기록 읽기: 비율과 순서');
ok(ed.cuts['1-1'].len === 4 && ed.cuts['1-1'].in === 0.5 && ed.cuts['1-1'].tr.type === 'dissolve' && ed.cuts['1-1'].tr.dur === 0.5 && ed.cuts['1-1'].mute && ed.cuts['2-1'].skip, '기록 읽기: 길이·앞 자르기·전환·소리 끔·빼기');
ok(ed.audio.length === 2 && ed.audio[0].vol === 0.4 && ed.audio[1].at === 3.2 && ed.audio[1].kind === 'voice', '기록 읽기: 음악 볼륨, 음성 시작');
ok(E.writeEdit(ed, 'ko', base.ndcIds) === edText, '기록 쓰기 (한국어): 읽은 글과 똑같이');
const en = E.writeEdit(ed, 'en', base.ndcIds);
ok(/## Cuts\nOrder: 1-2 1-1 2-2\n- 1-1: length 4s, in 0.5s, transition dissolve 0.5s, mute\n- 2-1: skip/.test(en) && /- Music: assets\/bgm.mp3, volume 40%/.test(en), '기록 쓰기 (영어)');
ok(E.writeEdit(E.parseEdit(en), 'ko', base.ndcIds) === edText, '영어 기록도 읽음 (두 언어)');
const empty = E.writeEdit(E.blankEdit(), 'ko', base.ndcIds);
ok(empty === '---\nformat: nado-video\nversion: 0.1\n---\n', '바꾼 것 없으면 머리말뿐 (토큰 최소)');
ok(E.writeEdit({ meta: {}, order: base.ndcIds.slice(), cuts: {}, audio: [] }, 'ko', base.ndcIds) === empty, '대본과 같은 순서는 쓰지 않음');
ok(E.editFileName('나도웹툰_1화.ndc', 'ko') === '나도웹툰_1화_영상편집.md' && E.editFileName('x_1화.ndc', 'en') === 'x_1화_video-edit.md', '기록 파일 이름');
ok(E.findEditFile('x_1화.ndc', ['x_1화.ndc', 'x_1화_video-edit.md']) === 'x_1화_video-edit.md' && E.findEditFile('x_1화.ndc', []) === null, '기록 파일 찾기 (두 언어)');

/* ---------- 컷 나누기 · 속도 ---------- */
const splitText = '---\nformat: nado-video\nversion: 0.1\n---\n\n## 컷\n- 1-2: 나눔 1초, 속도 2배\n- 1-2.2: 길이 3초\n';
const edS = E.parseEdit(splitText);
ok(edS.cuts['1-2'].split.join() === '1' && edS.cuts['1-2'].speed === 2 && edS.cuts['1-2.2'].len === 3, '기록 읽기: 나눔 지점·속도·조각 길이');
const tlS = E.buildEdit(ep1, edS, {});
const b12 = base.clips.find(c => c.id === '1-2');
ok(tlS.shown.map(c => c.id).join() === '1-1,1-2,1-2.2,1-3,2-1,2-2' && tlS.defIds.join() === '1-1,1-2,1-2.2,1-3,2-1,2-2', '나눈 컷은 조각 1-2, 1-2.2로 이어짐');
const p1 = tlS.shown.find(c => c.id === '1-2'), p2 = tlS.shown.find(c => c.id === '1-2.2');
ok(near(p1.dur, 1) && near(p2.dur, 3) && p1.speed === 1 && p2.base === '1-2' && p2.piece === 2 && p2.pieces === 2 && near(tlS.total, base.total - b12.dur + 4), '조각 길이 (그림 컷은 속도 무시), 전체 길이');
ok(p1.subs.length + p2.subs.length === b12.subs.length, '나눈 조각에 자막이 빠짐없이 나뉨');
ok(E.writeEdit(edS, 'ko', tlS.defIds) === splitText && /- 1-2: split 1s, speed 2x/.test(E.writeEdit(edS, 'en', tlS.defIds)), '기록 쓰기: 나눔·속도 (한국어·영어)');
const epV = JSON.parse(JSON.stringify(ep1)); epV.scenes[0].cuts[0].f.results = '- 채택: ![](assets/v.mp4)';
const tlV = E.buildEdit(epV, { meta: {}, order: null, cuts: { '1-1': { speed: 2 } }, audio: [] }, { media: { 'assets/v.mp4': 8 } });
const tlV2 = E.buildEdit(epV, { meta: {}, order: null, cuts: { '1-1': { speed: 2, split: [4] } }, audio: [] }, { media: { 'assets/v.mp4': 8 } });
ok(tlV.shown[0].dur === 4 && tlV2.shown[0].dur === 2 && tlV2.shown[1].id === '1-1.2' && tlV2.shown[1].dur === 4 && tlV2.shown[1].src === 4, '영상 컷 속도 2배: 8초 영상이 4초, 4초에서 나누면 앞 조각 2초(2배)·뒤 조각은 원본 4초부터');
const vItem = { start: 10, dur: 4, skip: false, clip: { kind: 'video' }, src: 1, speed: 2, from: 0, to: 9 };
ok(E.splitPoint(vItem, 11) === 3 && E.splitPoint(vItem, 10.1) === null && E.splitPoint(vItem, 13.9) === null && E.sourceTime(vItem, 11.5) === 4, '나눌 지점·원본 위치: 영상 속도 2배면 원본은 2배로 흐름');

/* ---------- 자막 글·위치·모양·크기 ---------- */
const subText = '---\nformat: nado-video\nversion: 0.1\nsubtitle_style: balloon\n---\n\n## 자막\n- 1-1#1: 위치 위, 크기 크게, 글 안녕, 반가워\n- 1-3#1: 숨김\n';
const edT = E.parseEdit(subText);
ok(edT.subs['1-1#1'].pos === 'top' && edT.subs['1-1#1'].size === 'large' && edT.subs['1-1#1'].text === '안녕, 반가워' && edT.subs['1-3#1'].hide, '기록 읽기: 자막 위치·크기·글(쉼표 있어도 줄 끝까지)·숨김');
const tlT = E.buildEdit(ep1, edT, {}), allSubs = tlT.shown.flatMap(c => c.subs), sub = k => allSubs.find(x => x.key === k);
ok(E.subLine(sub('1-1#1')) === '안녕, 반가워' && sub('1-1#1').style === 'balloon' && sub('1-1#2').style === 'emphasis' && sub('1-1#2').pos === 'middle' && sub('1-2#1').pos === 'top', '자막 기본값: 모든 자막 모양(말풍선), 효과음은 강조·가운데, 나레이션은 위');
ok(sub('1-3#1').hide && !/일단 해 보자/.test(E.toSrt(tlT)) && /안녕, 반가워/.test(E.toSrt(tlT)), '숨긴 자막은 자막 파일에서 빠지고, 바꾼 글이 들어감');
ok(E.writeEdit(edT, 'ko', tlT.defIds) === subText && E.writeEdit(E.parseEdit(E.writeEdit(edT, 'en', tlT.defIds)), 'ko', tlT.defIds) === subText && /## Subtitles\n- 1-1#1: position top, size large, text 안녕, 반가워/.test(E.writeEdit(edT, 'en', tlT.defIds)), '기록 쓰기: 자막 (한국어·영어 모두 읽고 쓰기)');

{
  const edC = E.parseEdit('---\nformat: nado-video\n---\n\n## 자막\n- 1-1#1: 모양 말풍선, 색 흰색\n- 1-1#2: color red, text 앗, 빨강\n');
  ok(edC.subs['1-1#1'].color === 'white' && edC.subs['1-1#2'].color === 'red' && edC.subs['1-1#2'].text === '앗, 빨강', '자막 색 읽기 (한국어 "색 흰색"·영어 "color red", 글 속 쉼표·색 이름은 글로)');
  const tlC = E.buildEdit(ep1, edC, {}), sc = k => tlC.shown.flatMap(c => c.subs).find(x => x.key === k);
  ok(sc('1-1#1').color === 'white' && sc('1-1#2').color === 'red' && sc('1-2#1').color === null && E.SUB_HEX.red, '자막 색이 타임라인에, 고르지 않은 자막은 기본(null)');
  const wC = E.writeEdit(edC, 'ko', tlC.defIds);
  ok(/- 1-1#1: 모양 말풍선, 색 흰색/.test(wC) && /- 1-1#2: 색 빨강, 글 앗, 빨강/.test(wC) && /color red/.test(E.writeEdit(edC, 'en', tlC.defIds)), '자막 색 쓰기 (한국어·영어)');
}

{ // 켄번스: 카메라 움직임·세기·초점
  const edK = E.parseEdit('---\nformat: nado-video\n---\n\n## 컷\n- 1-1: 카메라 줌인, 세기 세게, 초점 위\n- 1-2: camera pan-left, strength gentle\n');
  ok(JSON.stringify(edK.cuts) === '{"1-1":{"cam":"in","power":"strong","focus":"top"},"1-2":{"cam":"left","power":"gentle"}}', '켄번스 기록 읽기 (한국어·영어)');
  ok(/- 1-1: 카메라 줌인, 세기 세게, 초점 위/.test(E.writeEdit(edK, 'ko', [])) && /- 1-2: camera pan-left, strength gentle/.test(E.writeEdit(edK, 'en', [])), '켄번스 기록 쓰기 (보통·가운데는 안 씀)');
  const tlK = E.buildEdit(ep1, edK, {}), k1 = tlK.clips.find(c => c.id === '1-1'), k3 = tlK.clips.find(c => c.id === '1-3');
  ok(k1.move === 'in' && k1.power === 'strong' && k1.focus === 'top' && k3.move === k3.moveNdc && k3.power === 'normal', '타임라인: 고른 움직임, 안 고른 컷은 대본 카메라 칸 그대로');
  const z = E.camAt({ move: 'in', power: 'strong', focus: 'top' }, 1), zo = E.camAt({ move: 'out' }, 0), pr = E.camAt({ move: 'right' }, 1), pu = E.camAt({ move: 'up', power: 'strong' }, 0);
  ok(near(z.s, 1.24) && z.fy === -1 && near(zo.s, 1.12) && near(E.camAt({ move: 'out' }, 1).s, 1) && pr.px > 0 && pr.s > 1 + 2 * Math.abs(pr.px) - 1e-9 && pu.py > 0 && pu.s >= 1 + 2 * Math.abs(pu.py) - 1e-9 && E.camAt({ move: 'still' }, 0.5).s === 1, '확대·이동 계산 (이동해도 그림 가장자리가 안 보이게 확대)');
}

{ // 앞 자르기: 블록 왼쪽 끝 끌기
  const V = { clip: { kind: 'video' }, in: 0.5, speed: 2, dur: 4, natural: 4, edited: false }, I = { clip: { kind: 'image' }, dur: 3, natural: 2.5 };
  ok(JSON.stringify(E.trimFront(V, 1)) === '{"d":1,"in":2.5,"len":null}', '영상: 오른쪽으로 1초 → 시작이 1초×속도 2배만큼 뒤로, 길이는 영상이 정함');
  ok(JSON.stringify(E.trimFront(V, -5)) === '{"d":-0.25,"in":null,"len":null}' && E.trimFront(V, 10).d === 3.8, '영상 처음보다 앞으로는 못 가고, 0.2초는 남김');
  ok(JSON.stringify(E.trimFront(Object.assign({}, V, { edited: true }), 1)) === '{"d":1,"in":2.5,"len":3}', '길이를 적어 둔 영상 컷은 길이도 줄어 끝이 그대로');
  ok(JSON.stringify(E.trimFront(I, 1)) === '{"d":1,"len":2}' && E.trimFront(I, 0.5).len === null && E.trimFront(I, -2).len === 5, '그림: 길이만 줄고 늘어남 (원래 길이면 기록에서 뺌)');
}

/* ---------- 화 목록 ---------- */
ok(E.episodeList(['x_2화.ndc', '_마스터.ndc', 'x_1화.ndc', '_master.ndc']).map(e => e.path).join() === 'x_1화.ndc,x_2화.ndc', '마스터(_마스터.ndc·_master.ndc)는 화 목록에서 뺌');
ok(E.episodeList(['x_1화.ndc', 'x_2화.ndc', 'x_3화.ndc'], [{ file: 'x_3화.ndc', no: 1 }, { file: 'x_1화.ndc', no: 2 }]).map(e => e.path + ':' + e.no).join() === 'x_3화.ndc:1,x_1화.ndc:2,x_2화.ndc:2', '마스터 차례가 있으면 그 순서·번호, 차례에 없는 화는 뒤에');
{
  const L = E.episodeList(['x_2화.ndc', 'x_1화_영상.ndc', 'x_1화.ndc', 'x_1화_소설.ndc', 'y_ep3_video.ndc', 'x_2화_novel.ndc']);
  ok(L.map(e => e.path + ':' + e.no + (e.edition ? ':' + e.edition : '')).join() === 'x_1화_영상.ndc:1:video,x_2화.ndc:2,y_ep3_video.ndc:3:video', '판 파일은 따로 된 화로 안 띄움: 소설 판은 빼고, 영상 판이 있는 화는 그 판을 (웹툰 화 없이 판만 있으면 그 판)');
  const LM = E.episodeList(['x_1화.ndc', 'x_2화.ndc', 'x_2화_영상.ndc'], [{ file: 'x_2화.ndc', no: 1 }, { file: 'x_1화.ndc', no: 2 }]);
  ok(LM.map(e => e.path + ':' + e.no).join() === 'x_2화_영상.ndc:1,x_1화.ndc:2', '마스터 차례에서도 영상 판이 그 화 자리·번호로');
  ok(E.episodeFor(LM, 'x_2화.ndc') === 'x_2화_영상.ndc' && E.episodeFor(LM, 'x_2화_소설.ndc') === 'x_2화_영상.ndc' && E.episodeFor(LM, 'x_1화.ndc') === 'x_1화.ndc' && E.episodeFor(LM, 'z.ndc') === null, '나도보드가 웹툰 화 이름으로 열어도 그 화의 영상 판으로');
  ok(E.editionOf('x_1화_영상.ndc') === 'video' && E.editionOf('x_1화.ndc', { medium: 'video' }) === 'video' && E.editionOf('x_1화.ndc', {}) === null, '영상 판 알아보기: 파일 꼬리(_영상·_video) 또는 머리말 medium: video');
  const vp = ['assets/1화_1-1_대사1.mp3', 'assets/1화영상_1-1_대사1.mp3', 'assets/ep1video_1-1_line2.wav', 'assets/ep1_1-1_line1.mp3'];
  ok(E.autoVoices(vp, '1', '1-1').join() === 'assets/1화_1-1_대사1.mp3,assets/ep1_1-1_line1.mp3' && E.autoVoices(vp, '1', '1-1', 'video').join() === 'assets/1화영상_1-1_대사1.mp3,assets/ep1video_1-1_line2.wav', '자동 음성: 웹툰 화는 1화_·ep1_, 영상 판은 1화영상_·ep1video_ (나도보드 영상 판 이름)');
}
ok(E.findMaster(['a/_마스터.ndc', '_마스터.ndc']) === '_마스터.ndc' && E.findMaster(['x_1화.ndc']) === null, '작품 폴더 맨 위의 마스터 찾기');

/* ---------- 타임라인 ---------- */
const tl = E.buildEdit(ep1, ed, { paths: ['assets/1화_1-1_대사1.mp3', 'assets/1화_1-1_대사2.wav', 'assets/2화_1-1_대사1.mp3'] });
ok(tl.order.join() === '1-2,1-3,2-1,1-1,2-2', '기록에 없는 컷(1-3, 2-1)은 대본에서 바로 앞 컷 뒤에 끼움');
const by = id => tl.clips.find(c => c.id === id);
ok(by('2-1').skip && by('2-1').dur === 0 && tl.shown.length === 4, '뺀 컷은 시간 0, 보이는 컷 4개');
ok(by('1-1').dur === 4 && by('1-1').edited && by('1-1').in === 0.5 && by('1-1').mute, '길이 4초로 바꿈');
ok(tl.shown.every((c, i) => i === 0 || near(c.start, tl.shown[i - 1].start + tl.shown[i - 1].dur)) && near(tl.total, tl.shown.reduce((s, c) => s + c.dur, 0)), '보이는 컷이 빈틈없이 이어짐');
const c11 = by('1-1');
ok(c11.subs.length && c11.subs.every(s => s.start >= c11.start - 1e-9 && s.end <= c11.start + c11.dur + 1e-9), '자막이 바뀐 길이·자리에 맞춰 옮겨짐');
ok(c11.voices.length === 2 && tl.audio.filter(a => a.auto).length === 2 && near(tl.audio.find(a => a.auto).start, c11.subs.find(s => s.kind !== 'sfx').start), '1화_1-1_대사*.mp3는 그 컷 대사 시작에 자동으로');
ok(tl.audio[0].kind === 'music' && tl.audio[0].start === 0 && tl.audio[1].start === 3.2, '기록의 음악·음성');
{ // 소리 크기 흐름: 페이드·대사 때 음악 줄이기
  const T = { total: 20, audio: [{ kind: 'music', path: 'm.mp3', start: 0, vol: 0.5, fin: 1, fout: 2 }, { kind: 'voice', path: 'v.mp3', start: 5, vol: 1 }] }, D = { 'v.mp3': 2 }, m = T.audio[0];
  ok(E.gainAt(T, m, 0, D) === 0 && near(E.gainAt(T, m, 0.5, D), 0.25) && near(E.gainAt(T, m, 3, D), 0.5) && near(E.gainAt(T, m, 19, D), 0.25) && E.gainAt(T, m, 20, D) === 0, '페이드인 1초·페이드아웃 2초 (음악은 영상 끝에서 끝남)');
  ok(near(E.gainAt(T, m, 6, D), 0.5 * E.DUCK) && near(E.gainAt(T, m, 8, D), 0.5), '음성(5~7초)이 나오는 동안 음악을 줄였다가 돌아옴');
  ok(near(E.gainAt(T, Object.assign({}, m, { noduck: true }), 6, D), 0.5) && near(E.gainAt(T, T.audio[1], 6, D), 1), '대사 때 그대로면 안 줄임, 음성 자체는 안 줄임');
  ok(JSON.stringify(E.gainPoints(T, m, D)) === '[[0,0],[1,0.5],[4.75,0.5],[5,0.15],[7,0.15],[7.4,0.5],[18,0.5],[20,0]]', '꺾이는 점 (재생·녹화가 WebAudio로 그대로 씀)');
  ok(JSON.stringify(E.duckSpans({ total: 20, audio: [{ kind: 'voice', path: 'a', start: 1 }, { kind: 'voice', path: 'b', start: 3.3 }, { kind: 'voice', path: 'c', start: 9 }] }, {})) === '[[1,5.3],[9,11]]', '가까운 대사는 한 번에 줄임 (사이에서 음악이 출렁이지 않게)');
  const edS = E.parseEdit('---\nformat: nado-video\n---\n\n## 소리\n- 음악: assets/bgm.mp3, 볼륨 50%, 페이드인 1초, 페이드아웃 2.5초, 대사 때 그대로\n');
  ok(edS.audio[0].fin === 1 && edS.audio[0].fout === 2.5 && edS.audio[0].noduck && /- Music: assets\/bgm.mp3, volume 50%, fadein 1s, fadeout 2.5s, no duck/.test(E.writeEdit(edS, 'en', [])) && /- 음악: assets\/bgm.mp3, 볼륨 50%, 페이드인 1초, 페이드아웃 2.5초, 대사 때 그대로/.test(E.writeEdit(E.parseEdit(E.writeEdit(edS, 'en', [])), 'ko', [])), '소리 기록: 페이드인·페이드아웃·대사 때 그대로 (한국어·영어)');
}
const v = E.buildEdit(A.parseNdc('---\nepisode: 1\n---\n## 씬 1\n### #1-1\n#### 결과\n- 채택: ![](assets/v.mp4)\n### #1-2\n#### 장면\n밤\n'), E.parseEdit('## 컷\n- 1-1: 시작 1초\n- 1-2: 전환 페이드 0.4초'), { media: { 'assets/v.mp4': 5 } });
ok(v.clips[0].clip.kind === 'video' && v.clips[0].dur === 4 && !v.clips[0].auto, '길이를 안 적은 영상 컷은 영상 길이 (앞 자르기 뺀 것)');
const b1 = E.blendAt(v, v.clips[1].start + 0.1);
ok(b1.clip.id === '1-2' && near(b1.black, 0.75) && !b1.prev, '페이드: 검게 시작해 밝아짐');
const dis = E.buildEdit(ep1, E.parseEdit('## 컷\n- 1-1: 전환 디졸브 1초\n- 1-2: 전환 디졸브 1초'), {});
const b2 = E.blendAt(dis, dis.clips[1].start + 0.25);
ok(b2.prev && b2.prev.id === '1-1' && near(b2.mix, 0.75), '디졸브: 앞 컷이 서서히 사라짐');
ok(dis.clips[0].tr.type === 'fade', '첫 컷의 디졸브는 페이드로 (앞 컷이 없음)');
const dt = E.buildEdit(ep1, E.parseEdit('---\ntransition: fade 0.4\n---\n## 컷\n- 1-2: 전환 자르기'), {});
ok(dt.clips[0].tr.type === 'fade' && dt.clips[1].tr.type === 'cut' && dt.clips[2].tr.type === 'fade' && near(dt.clips[2].tr.dur, 0.4), '머리말 transition = 모든 컷 기본 전환, 컷마다 바꿀 수 있음');
ok(E.clipAt(tl, 0).id === '1-2' && E.clipAt(tl, 9999).id === '2-2', '시간 → 컷 (편집한 순서)');
ok(/^1\n00:00:00,\d{3} --> /.test(E.toSrt(tl)) && E.toSrt(tl).split(' --> ').length - 1 === tl.shown.reduce((s, c) => s + c.subs.length, 0), '자막 파일은 편집한 순서·빼기를 따름');
ok(JSON.stringify(E.frameSize('9:16')) === '{"w":720,"h":1280}' && JSON.stringify(E.frameSize('16:9', 1920)) === '{"w":1920,"h":1080}' && E.frameSize('1:1').w === 1280, '화면 크기 720p·1080p');
{ // 대본에 없이 넣은 영상·그림 (## 추가 파일): 타임라인 끝에 이어 붙음
  ok(E.mediaKind('a.MP4') === 'video' && E.mediaKind('b.mkv') === 'video' && E.mediaKind('c.avi') === 'video' && E.mediaKind('d.jpeg') === 'image' && E.mediaKind('e.mp3') === 'audio' && E.mediaKind('f.txt') === null && E.mediaKind('g', 'video/x-foo') === 'video', '파일 종류: 영상(mp4·mkv·avi …)·그림·소리, 이름 끝이 없으면 파일 형식으로');
  const ed = E.blankEdit(); ed.adds.push({ id: E.nextAddId(ed), path: 'assets/a.mp4' }); ed.adds.push({ id: E.nextAddId(ed), path: 'assets/b 1.png' });
  ok(ed.adds.map(a => a.id).join(' ') === '+1 +2', '넣은 파일 이름 +1, +2');
  const base = E.buildEdit(ep1, E.blankEdit(), {}).total, at = E.buildEdit(ep1, ed, { media: { 'assets/a.mp4': 4 } }), last = at.shown.slice(-2);
  ok(last[0].id === '+1' && last[0].clip.kind === 'video' && near(last[0].dur, 4) && last[0].added && last[1].clip.kind === 'image' && near(last[1].dur, 3) && near(at.total, base + 7), '넣은 영상(제 길이)·그림(3초)이 대본 컷 뒤에 이어 붙음');
  const tx = E.writeEdit(ed, 'ko', at.defIds);
  ok(/## 추가 파일\n- \+1: assets\/a\.mp4\n- \+2: assets\/b 1\.png/.test(tx) && !/순서/.test(tx), '기록: ## 추가 파일 (순서를 안 바꾸면 순서 줄 없음)');
  const back = E.parseEdit(tx.replace('## 추가 파일', '## Added files'));
  ok(JSON.stringify(back.adds) === JSON.stringify(ed.adds), '추가 파일 기록 읽기 (영어 제목도)');
  ed.cuts['+1'] = { split: [1.5] };
  ok(E.buildEdit(ep1, ed, { media: { 'assets/a.mp4': 4 } }).shown.filter(c => c.base === '+1').length === 2, '넣은 영상도 나누기 됨');
}
ok(E.pickMime('mp4', m => /mp4/.test(m)).ext === 'mp4' && E.pickMime('mp4', m => /webm/.test(m)).ext === 'webm' && E.pickMime('webm', () => true).ext === 'webm', '녹화 형식: mp4 안 되면 webm');

/* ---------- 화면 ---------- */
const VDIR = path.join(ROOT, 'video');
{ // 대표님 규칙: 이모지 아이콘 금지 (체크 표시도 글자 대신 선)
  const bad = ['editor.html', 'animatic.html', 'editor-core.js', 'animatic-core.js'].map(f => [f, (fs.readFileSync(path.join(VDIR, f), 'utf8').match(/[\p{Extended_Pictographic}✓✔️]/gu) || []).length]).filter(x => x[1]);
  ok(!bad.length, '영상편집기 화면에 이모지·체크 글자 없음 ' + bad.map(x => x.join(':')).join(' '));
}
const html = fs.readFileSync(path.join(VDIR, 'editor.html'), 'utf8')
  .replace('<script src="animatic-core.js"></script>', () => '<script>' + fs.readFileSync(path.join(VDIR, 'animatic-core.js'), 'utf8') + '</script>')
  .replace('<script src="editor-core.js"></script>', () => '<script>' + fs.readFileSync(path.join(VDIR, 'editor-core.js'), 'utf8') + '</script>')
  .replace('<script src="../ndc-master.js"></script>', () => fs.existsSync(path.join(ROOT, 'ndc-master.js')) ? '<script>' + fs.readFileSync(path.join(ROOT, 'ndc-master.js'), 'utf8') + '</script>' : '');
const errors = [];
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/',
  beforeParse(win) {
    win.HTMLCanvasElement.prototype.getContext = () => null;
    // 그림은 바로 불러온 것으로 (jsdom은 그림을 읽지 않음)
    Object.defineProperty(win.HTMLImageElement.prototype, 'src', { set(v) { this._s = v; setTimeout(() => this.onload && this.onload(), 0); }, get() { return this._s; } });
    win.confirm = () => true;
  },
});
const w = dom.window;
w.URL.createObjectURL = () => 'blob:x';
w.URL.revokeObjectURL = () => {};
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
w.addEventListener('error', e => errors.push(e.message));
const $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)];
const I18N = w.eval('I18N');
const saved = [];
w.HTMLAnchorElement.prototype.click = function () { saved.push(this.download); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const key = (k, o) => w.document.dispatchEvent(new w.KeyboardEvent('keydown', Object.assign({ key: k, bubbles: true }, o)));
const S = () => w.eval('nadoVideo.state');

(async () => {
  ok(errors.length === 0, '스크립트 오류 없음 ' + errors.join('|'));
  ok(!$('#start').hidden && $('#app').hidden, '처음에는 열기 화면');
  const ko = Object.keys(I18N.ko), enk = Object.keys(I18N.en);
  ok(ko.length === enk.length && ko.every(k => enk.includes(k)), `번역 짝 (ko ${ko.length} / en ${enk.length})`);
  const used = [...html.matchAll(/data-(?:i18n|tip-key)="([^"]+)"|\bt\('([\w.]+)'/g)].map(m => m[1] || m[2]).filter(k => !k.endsWith('.'));
  ok(used.every(k => k in I18N.ko), '화면에서 쓰는 문구가 사전에 모두 있음 ' + used.filter(k => !(k in I18N.ko)).join(','));
  const mbs = $$('#menubar>.m>button');
  ok(mbs.length === 4 && ['홈', '파일', '편집', '보기'].every((n, i) => mbs[i].textContent === n), '나도보드와 같은 글자 메뉴: 홈·파일·편집·보기');
  ok($$('.menu button').every(b => b.dataset.ic) && $('#b-prefs').dataset.ic === 'gear' && !$('#b-prefs').closest('.menu'), '메뉴 항목마다 아이콘, 설정은 오른쪽 위 톱니');
  ok(!/\p{Extended_Pictographic}|️|[▶⏮❚◀]/u.test(html) && $$('[data-ic]').every(b => w.eval('ICON_PATHS')[b.dataset.ic] && /url\(/.test(b.style.getPropertyValue('--ico'))), '이모지 없음: 모든 아이콘은 단색 선 아이콘(SVG)');
  ok(!/\stitle="/.test(html) && !/setAttribute\('title'/.test(html), '브라우저 기본 title 툴팁 안 씀');

  // 오류·안 됨 알림은 가운데 큰 창 (무엇이·왜·어떻게 + 버튼)
  const failKeys = [...new Set([...html.matchAll(/failBox\('([\w.]+)'/g)].map(m => m[1]))];
  ok(failKeys.length >= 6 && failKeys.every(k => ['title', 'why', 'fix'].every(p => I18N.ko[k + '.' + p] && I18N.en[k + '.' + p])), '큰 오류 창 문구: 제목·이유·해결 방법이 ko/en 모두 ' + failKeys.join(','));
  const failOpen = () => $('#fail').open && !!$('#fail-title').textContent && !!$('#fail-why').textContent && !!$('#fail-fix').textContent;
  const closeFail = () => { $('#fail-close').click(); return !$('#fail').open; };
  ok(await w.eval('folderPick')([]) === false && failOpen() && /작품 폴더를 열 수 없어요/.test($('#fail-title').textContent), '.ndc 없는 폴더: 가운데 큰 창');
  ok(!$('#fail-retry').hidden && $('#fail-retry').textContent === '다른 폴더 고르기' && /^다른 폴더 고르기\n/.test($('#fail-retry').dataset.tip) && $('#fail-close').dataset.tip, '큰 창 버튼: 다시 하기(다른 폴더 고르기)·닫기, 말풍선 있음');
  ok(w.document.activeElement === $('#fail-retry') && $('#fail').getAttribute('role') === 'alertdialog', '큰 창이 뜨면 버튼에 포커스, 알림 창 역할');
  ok(closeFail(), '닫기 누르면 닫힘');

  // 끌어 놓기: 작품 폴더·.ndc가 아니면 가운데 큰 창
  ok(await w.eval('dropFiles')([], [null], [new w.File(['x'], 'memo.txt')]) === false && failOpen() && /끌어 놓은 것을 열 수 없어요/.test($('#fail-title').textContent), '작품이 아닌 파일을 끌어 놓으면 가운데 큰 창');
  ok(closeFail(), '끌어 놓기 실패 창 닫기');
  { // 작품 없이 영상·그림 끌어 놓기 → 새 영상으로 시작 (대표님 신고 12-03: "모든 영상파일을 받아야")
    const r = await w.eval('dropFiles')([], [null, null], [new w.File(['p'], '첫장면.png', { type: 'image/png' }), new w.File(['q'], '둘째.jpg', { type: 'image/jpeg' })]);
    ok(r === true && !$('#app').hidden && S().work.blank && $$('#tr-v .blk').length === 2 && !$('#fail').open, '작품 없이 그림 2개를 끌어 놓으면 새 영상으로 이어 붙음');
    ok(/새 영상/.test($('#w-title').textContent) && $('#ep-sel').hidden && [...$$('#tree h3')].some(h => h.textContent === '넣은 파일'), '새 영상: 제목·왼쪽 목록에 넣은 파일');
    ok(S().ep.ed.adds.length === 2 && S().sel && S().sel.id === '+2', '넣은 파일 기록, 마지막 것을 고름');
    const rm = [...$$('#props button')].find(b => b.textContent === '편집에서 지우기');
    ok(rm && /^편집에서 지우기\n/.test(rm.dataset.tip), '넣은 파일 속성에 [편집에서 지우기] (말풍선 있음)');
    rm.click();
    ok(S().ep.ed.adds.length === 1 && $$('#tr-v .blk').length === 1, '편집에서 지우기');
    const r2 = await w.eval('addMediaFiles')([new w.File(['z'], '셋째.webp', { type: 'image/webp' }), new w.File(['m'], '메모.txt')]);
    ok(r2 === true && $$('#tr-v .blk').length === 2 && failOpen() && /1개는 넣지 못했어요/.test($('#fail-title').textContent) && /메모\.txt/.test($('#fail-why').textContent), '넣을 수 없는 파일만 가운데 창으로 (나머지는 넣음)');
    ok(closeFail(), '넣기 실패 창 닫기');
    ok($('#b-media2').dataset.tip && $('[data-act=addMedia]').dataset.tip.split('\n').length >= 2 && $('#media-in').multiple && /video\/\*/.test($('#media-in').accept), '[영상·그림 넣기]·[영상·그림 파일로 시작]: 여러 개 고르기, 말풍선');
    w.__autoAsk = true;
  }
  { // 데스크톱판: 나도보드 안(iframe)에서는 나도보드 연결 코드의 폴더 고르기를 빌려 씀
    let borrowed = false;
    try { Object.defineProperty(w, 'parent', { configurable: true, get: () => ({ nadoDesktop: {}, showDirectoryPicker: () => 'shim' }) }); borrowed = w.eval('dirPicker')()({}) === 'shim'; } catch (e) { borrowed = 'skip'; }
    try { delete w.parent; } catch (e) { }
    ok(borrowed === true || borrowed === 'skip', '데스크톱판에서는 나도보드의 폴더 고르기(shim)를 씀' + (borrowed === 'skip' ? ' (jsdom에서 parent를 못 바꿔 건너뜀)' : ''));
  }

  // 작품 폴더 열기 (폴더 고르기와 같은 모양)
  const files = [];
  const walk = (d, pre) => { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (fs.statSync(p).isDirectory()) walk(p, pre + n + '/'); else { const f = new w.File([fs.readFileSync(p)], n); Object.defineProperty(f, 'webkitRelativePath', { value: pre + n }); files.push(f); } } };
  walk(SAMPLE, '나도웹툰/');
  const loaded = await w.eval('folderPick')(files);
  ok(loaded === true && $('#start').hidden && !$('#app').hidden, '작품 폴더 열기');
  ok(/나도 웹툰 작가/.test($('#w-title').textContent) && $('#ep-sel').options.length === 2, '제목과 화 2개');
  ok($$('#tree button').length === 5 && $$('#tree h3').length === 2, '왼쪽 목록: 씬 2개, 컷 5개');
  ok($$('#tr-v .blk').length === 5 && $$('#tr-s .blk').length === 6, '타임라인: 컷 5개, 자막 6개');
  ok($$('#tr-v .blk')[0].classList.contains('image') && $$('#tr-v .blk')[1].classList.contains('none'), '콘티 있는 컷은 그림, 없는 컷은 장면 글');
  { // 윈도우 탐색기에서 작품 폴더 끌어 놓기 (읽기만 하는 항목 모양: webkitGetAsEntry)
    const fakeDir = (name, kids) => ({ name, isDirectory: true, createReader() { let done = false; return { readEntries(ok) { ok(done ? [] : kids); done = true; } }; } });
    const fakeFile = f => ({ name: f.name, isDirectory: false, file(ok) { ok(f); } });
    const tree = {}; for (const f of files) { const rel = f.webkitRelativePath.split('/').slice(1); let o = tree; for (const p of rel.slice(0, -1)) o = o[p] = o[p] || {}; o[rel[rel.length - 1]] = f; }
    const toEn = (name, o) => fakeDir(name, Object.entries(o).map(([n, v]) => v instanceof w.File ? fakeFile(v) : toEn(n, v)));
    const ok2 = await w.eval('dropFiles')([null], [toEn('나도웹툰', tree)], []);
    ok(ok2 === true && $('#ep-sel').options.length === 2 && $$('#tr-v .blk').length === 5 && !$('#fail').open, '작품 폴더를 끌어 놓으면 열림 (하위 assets 폴더까지)');
    // 작품을 연 뒤에 그림을 끌어 놓으면 그 화 끝에 붙음 (assets/에)
    const r3 = await w.eval('dropFiles')([], [null], [new w.File(['k'], '덧붙임.png', { type: 'image/png' })]);
    ok(r3 === true && $$('#tr-v .blk').length === 6 && S().ep.ed.adds[0].path === 'assets/덧붙임.png' && S().ep.tl.shown[5].id === '+1', '작품을 연 뒤 끌어 놓은 그림은 그 화 끝에 (assets/)');
    ok(await w.eval('folderPick')(files) === true && $$('#tr-v .blk').length === 5, '다시 열면 원래대로');
    delete w.__autoAsk;
  }

  const tipless = () => $$('button, select, input:not([type=file]), [role=button], .grip, [role^=menuitem]').filter(e => !e.dataset.tip || e.dataset.tip.split('\n').length < 2);
  ok(tipless().length === 0, '모든 버튼·메뉴에 말풍선(이름 + 사용법) ' + tipless().map(e => e.id || e.className || e.textContent).join(','));

  // 메뉴 열고 닫기
  const editMenu = $$('#menubar>.m')[1];
  editMenu.firstElementChild.click();
  ok(editMenu.classList.contains('open') && editMenu.firstElementChild.getAttribute('aria-expanded') === 'true', '편집 메뉴 열기');
  key('Escape');
  ok(!editMenu.classList.contains('open'), 'Esc로 메뉴 닫기');
  key('h', { altKey: true });
  ok($$('#menubar>.m')[0].classList.contains('open') && w.document.activeElement.dataset.act === 'play', 'Alt+H로 홈 메뉴 열고 첫 항목에 포커스');
  key('Escape');

  // 컷 고르기 → 속성
  $$('#tr-v .blk')[2].click();
  ok(S().sel.id === '1-3' && $('#props h4').textContent.includes('#1-3') && $$('#tree button.on').length === 1, '타임라인 블록 누르면 고르고 아래에 속성');
  ok(tipless().length === 0, '속성 칸에도 모두 말풍선');
  key('ArrowRight');
  ok(S().sel.id === '2-1', '→ 키로 다음 컷');

  // 순서 바꾸기·되돌리기
  key('ArrowLeft', { altKey: true });
  ok(S().ep.tl.order.join() === '1-1,1-2,2-1,1-3,2-2' && S().dirty && /•/.test($('#w-title').textContent), 'Alt+← 로 컷 앞으로, 저장 안 함 표시');
  key('z', { ctrlKey: true });
  ok(S().ep.tl.order.join() === '1-1,1-2,1-3,2-1,2-2' && S().ep.ed.order === null, 'Ctrl+Z 되돌리기');
  key('y', { ctrlKey: true });
  ok(S().ep.tl.order.join() === '1-1,1-2,2-1,1-3,2-2', 'Ctrl+Y 다시 하기');
  w.eval('dropCut')('2-2', '1-1', false);
  ok(S().ep.tl.order[0] === '2-2', '끌어 놓기로 순서 바꾸기');

  // 길이·빼기·전환
  const lenIn = $$('#props input[type=number]')[0];
  lenIn.value = '5'; lenIn.dispatchEvent(new w.Event('change'));
  const c21 = () => S().ep.tl.clips.find(c => c.id === '2-1');
  ok(c21().dur === 5 && S().ep.ed.cuts['2-1'].len === 5, '속성에서 길이 5초');
  key('Delete');
  ok(c21().skip && S().ep.tl.shown.length === 4 && $$('#tr-v .blk').length === 4 && $('#tree button.skip'), 'Delete로 컷 빼기 (목록에는 줄 그어 남음)');
  key('Delete');
  ok(!c21().skip, '다시 Delete로 살리기');
  $('[data-act=allDissolve]').click();
  ok(S().ep.tl.shown.slice(1).every(c => c.tr.type === 'dissolve') && S().ep.tl.shown[0].tr.type === 'fade', '편집 → 모든 컷 전환: 디졸브');
  const trSel = $('#props select'); trSel.value = 'cut'; trSel.dispatchEvent(new w.Event('change'));
  ok(c21().tr.type === 'cut', '속성에서 이 컷 전환: 자르기');

  // 보기
  $('[data-act=aspect][data-v="1:1"]').click();
  ok(S().ep.ed.meta.aspect === '1:1' && $('#cv').width === 1280 && $('#cv').height === 1280 && $('[data-act=aspect][data-v="1:1"]').getAttribute('aria-checked') === 'true', '보기 → 정사각 1:1');
  $('[data-act=subs]').click();
  ok(S().ep.ed.meta.subtitles === 'off' && $('[data-act=subs]').getAttribute('aria-checked') === 'false', '보기 → 자막 끄기');
  const z0 = w.eval('prefs.zoom'); $('[data-act=zoomIn]').click();
  ok(w.eval('prefs.zoom') > z0, '보기 → 타임라인 크게');

  // 저장: 바꾼 것만 짧게
  const blobs = [];
  const RealBlob = w.Blob;
  w.eval('download = (b, n) => { __saved.push([b, n]); }');
  w.__saved = blobs;
  await w.eval('saveEdit()');
  ok(blobs.length === 1 && blobs[0][1] === '나도웹툰_1화_영상편집.md' && !S().dirty, '파일 → 편집 저장: 나도웹툰_1화_영상편집.md');
  const savedText = await w.eval('readText')(blobs[0][0]);
  ok(/^---\nformat: nado-video\nversion: 0\.1\nepisode: 1\naspect: 1:1\ntransition: dissolve 0\.5\nsubtitles: off\n---\n\n## 컷\n순서: 2-2 1-1 1-2 2-1 1-3\n- 2-1: 길이 5초, 전환 자르기\n$/.test(savedText) && !/장면|대사/.test(savedText), '저장 글: 바꾼 것만, 대본 내용은 안 씀\n' + savedText);
  ok(RealBlob && savedText.split('\n').length < 14, '저장 글이 짧음 (' + savedText.split('\n').length + '줄)');

  // 내보내기
  await w.eval('exportSrt()');
  ok(blobs.some(b => b[1] === '나도 웹툰 작가_1화.srt'), '내보내기 → 자막 파일');
  // [내보내기 형식] 창: 형식·화질·용량
  const expGo = (fmt, q, size) => { $('[data-act=exp]').click(); if (fmt) $('#exp-fmt').value = fmt; if (q) $('#exp-q').value = q; if (size) $('#exp-size').value = size; $('#exp-fmt').dispatchEvent(new w.Event('change')); $('#exp-go').click(); };
  $('[data-act=exp]').click();
  ok($('#exp').open && [...$('#exp-fmt').options].map(o => o.value).join() === 'mp4,webm,mov,gif,mkv,avi' && $('#exp-q').options.length === 2 && $('#exp-size').options.length === 3 && /예상 크기/.test($('#exp-note').textContent), '내보내기 창: 형식 6가지(mp4·webm·mov·gif·mkv·avi)·화질·용량, 예상 크기');
  ok(['#exp-fmt', '#exp-q', '#exp-size', '#exp-go', '#exp-cancel'].every(s => $(s).dataset.tip && $(s).dataset.tip.split('\n').length > 1), '내보내기 창 모든 칸·버튼 말풍선');
  $('#exp-fmt').value = 'gif'; $('#exp-fmt').dispatchEvent(new w.Event('change'));
  ok(/나도 서버에서 바꿔요/.test($('#exp-note').textContent), 'gif 고르면 "서버에서 바꿔요" 안내');
  $('#exp-cancel').click();
  ok(!$('#exp').open, '취소로 닫기');
  ok(!$$('.menu [data-act]').some(b => /^(expMp4|expWebm|quality)$/.test(b.dataset.act)), '메뉴의 형식·화질 항목은 창 하나로 합침 (중복 버튼 없음)');
  expGo('mp4');
  ok(failOpen() && /영상을 내보낼 수 없어요/.test($('#fail-title').textContent) && /크롬|엣지/.test($('#fail-fix').textContent) && $('#fail-retry').hidden && $('#fail-close').classList.contains('primary'), '녹화를 못 하는 브라우저: 가운데 큰 창 (닫기만)');
  ok(closeFail(), '녹화 안 됨 창 닫기');
  // mp4를 못 만드는 브라우저 → [webm으로 만들기] → 비어 나온 영상은 실패 창 + [다시 하기]
  w.HTMLCanvasElement.prototype.captureStream = () => ({ addTrack() { }, getTracks: () => [] });
  w.MediaRecorder = class { static isTypeSupported(m) { return /webm/.test(m); } constructor() { this.state = 'inactive'; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; this.onstop(); } };
  expGo('mp4');
  ok(failOpen() && /mp4로 만들 수 없어요/.test($('#fail-title').textContent) && $('#fail-retry').textContent === 'webm으로 만들기', 'mp4 안 됨: 큰 창 + webm으로 만들기 버튼');
  $('#fail-retry').click();
  ok(!$('#fail').open && !$('#busy').hidden, 'webm으로 만들기 → 내보내기 시작');
  await wait(350); w.eval('finishRec(); stop()');
  ok(failOpen() && /영상을 만들지 못했어요/.test($('#fail-title').textContent) && $('#fail-retry').textContent === '다시 하기' && $('#busy').hidden, '비어 나온 영상: 실패 큰 창 + 다시 하기');
  ok(closeFail(), '실패 창 닫기');
  // 서버 변환: 로그인 안 했으면 큰 창, 로그인했으면 녹화(webm) → POST /v1/convert → 작업 → 결과 받기
  expGo('mov');
  ok(failOpen() && /로그인이 필요해요/.test($('#fail-title').textContent) && $('#fail-retry').textContent === 'webm으로 만들기', 'mov: 로그인 안 했으면 큰 창 + webm으로 만들기');
  ok(closeFail(), '로그인 필요 창 닫기');
  w.localStorage.setItem('nadoboard-nado-ai', JSON.stringify({ api: 'https://api.test', token: 'tok' }));
  const calls = [];
  w.fetch = async (u, o) => {
    calls.push([u, o && o.method || 'GET', o && o.body, o && o.headers && o.headers.authorization, o && o.headers && o.headers['content-type']]);
    const js = x => ({ ok: true, status: 200, json: async () => x });
    if (/\/v1\/convert\?/.test(u)) return js({ jobId: 'j1', status: 'running', url: '/v1/jobs/j1' });
    if (u.endsWith('/v1/jobs/j1')) return js({ jobId: 'j1', status: 'done', url: '/v1/assets/a1' });
    if (u.endsWith('/v1/assets/a1')) return { ok: true, status: 200, blob: async () => new w.Blob(['MOV'], { type: 'video/quicktime' }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  w.eval('sleep = () => Promise.resolve()');
  w.MediaRecorder = class { static isTypeSupported(m) { return /webm/.test(m); } constructor(s, o) { this.state = 'inactive'; this.o = o; w.__recOpt = o; } start() { this.state = 'recording'; this.ondataavailable({ data: new w.Blob([new Uint8Array(4096)]) }); } stop() { this.state = 'inactive'; this.onstop(); } };
  blobs.length = 0;
  expGo('mov', '1920', 'small');
  await wait(350); w.eval('finishRec(); stop()'); await wait(80);
  ok(w.__recOpt.videoBitsPerSecond === E.bitrate(1920, 'small') && /webm/.test(w.__recOpt.mimeType), '녹화는 브라우저가 되는 webm, 고른 화질·용량의 비트레이트');
  ok(calls[0] && /^https:\/\/api\.test\/v1\/convert\?format=mov&requestId=conv-/.test(calls[0][0]) && calls[0][1] === 'POST' && calls[0][2] instanceof w.Blob && calls[0][2].size >= 4096 && calls[0][4] === 'video/webm' && calls[0][3] === 'Bearer tok', 'POST /v1/convert?format=mov&requestId=… 본문은 녹화 영상 그대로(video/webm) + 로그인 토큰');
  ok(calls.some(c => c[0].endsWith('/v1/jobs/j1')) && blobs.some(b => b[1] === '나도 웹툰 작가_1화.mov') && $('#busy').hidden, '작업이 끝나면 바꾼 파일(.mov)을 내려받음');
  // 서버 실패 → 큰 창 + [바꾸지 않은 영상 받기]
  w.fetch = async () => ({ ok: false, status: 502, json: async () => ({ error: 'ai_failed', message: '서버 오류' }) });
  blobs.length = 0;
  expGo('gif');
  await wait(350); w.eval('finishRec(); stop()'); await wait(80);
  ok(failOpen() && /gif\(으\)로 바꾸지 못했어요/.test($('#fail-title').textContent) && /서버 오류/.test($('#fail-why').textContent) && $('#fail-retry').textContent === '바꾸지 않은 영상 받기', '변환 실패: 큰 창 + 바꾸지 않은 영상 받기');
  $('#fail-retry').click();
  ok(blobs.some(b => b[1] === '나도 웹툰 작가_1화.webm'), '바꾸지 않은 영상(webm) 받기');
  closeFail();
  // 서버 오류 코드마다 알맞은 큰 창 (하루 한도)
  w.fetch = async () => ({ ok: false, status: 429, json: async () => ({ error: 'daily_limit', message: 'x' }) });
  expGo('avi');
  await wait(350); w.eval('finishRec(); stop()'); await wait(80);
  ok(failOpen() && /오늘 바꾸기 횟수를 다 썼어요/.test($('#fail-title').textContent) && /20번/.test($('#fail-why').textContent), '하루 한도(daily_limit): 큰 창에 우리 문구');
  closeFail();
  const CF = w.eval('CONV_FAIL');
  ok(Object.values(CF).every(k => ['title', 'why', 'fix'].every(p => I18N.ko[k + '.' + p] && I18N.en[k + '.' + p])), '서버 오류 창 문구(로그인·너무 큼·하루 한도·잠시 뒤·준비 중) ko/en 모두');
  w.localStorage.removeItem('nadoboard-nado-ai'); delete w.fetch; delete w.__recOpt;
  ok(E.exportPlan('mp4', m => /mp4/.test(m)).convert === null && E.exportPlan('gif', m => /mp4/.test(m)).convert === 'gif' && E.exportPlan('webm', m => /webm/.test(m)).ext === 'webm' && E.exportPlan('mp4', () => false).none, '형식 계획: 되는 녹화는 그대로, 나머지는 서버 변환');
  ok(E.estimateMB(30, 1920, 'mid') === 30 && E.estimateMB(30, 1280, 'small') === 6, '예상 크기: 1080p 보통 30초 ≈ 30MB');
  delete w.MediaRecorder; delete w.HTMLCanvasElement.prototype.captureStream;
  // 컷을 안 고르고 컷 기능 → 큰 창
  w.eval('sel = null');
  $('[data-act=skip]').click();
  ok(failOpen() && /컷을 고르지 않았어요/.test($('#fail-title').textContent), '컷 안 고르고 빼기: 큰 창');
  ok(closeFail(), '컷 안 고름 창 닫기');
  // 못 연 파일 → 한 번에 모아 큰 창 + [다시 열기]
  ok(w.eval("badFiles.add('assets/깨진.png'); showBadFiles()") === true && /파일 1개를 열 수 없어요/.test($('#fail-title').textContent) && /깨진.png/.test($('#fail-why').textContent) && $('#fail-retry').textContent === '다시 열기', '못 연 파일: 이름을 보여 주는 큰 창 + 다시 열기');
  ok(closeFail() && w.eval('showBadFiles()') === false, '못 연 파일 창 닫기 (한 번만 뜸)');
  w.eval("badFiles.add('assets/깨진.png'); showBadFiles()"); const before = S().ep.ed.meta.aspect, dirtyBefore = S().dirty; $('#fail-retry').click(); await wait(80);
  ok(!$('#fail').open && /다시 읽었어요/.test($('#toast').textContent) && S().ep.ed.meta.aspect === before && S().dirty === dirtyBefore,'다시 열기: 파일만 다시 읽고 편집은 그대로');

  // 2화로 바꾸고, 저장한 기록이 있는 1화로 돌아오면 편집이 되살아남
  $('#ep-sel').value = $('#ep-sel').options[1].value; $('#ep-sel').dispatchEvent(new w.Event('change'));
  await wait(60);
  ok(/2화/.test($('#toast').textContent) && S().ep.tl.order[0] === '1-1', '2화로 바꾸기');
  $('#ep-sel').value = $('#ep-sel').options[0].value; $('#ep-sel').dispatchEvent(new w.Event('change'));
  await wait(60);
  ok(S().ep.tl.order[0] === '2-2' && S().ep.ed.meta.aspect === '1:1' && /저장한 편집/.test($('#toast').textContent), '저장한 편집을 다시 불러옴');

  // 컷 나누기 (S) · 나누기 없애기
  const c12 = S().ep.tl.shown.find(c => c.id === '1-2');
  w.eval('seek')(c12.start + 1); w.eval("sel = { type: 'clip', id: '1-2' }");
  key('s');
  ok(S().ep.ed.cuts['1-2'] && S().ep.ed.cuts['1-2'].split.length === 1 && S().ep.tl.shown.some(c => c.id === '1-2.2') && $$('#tr-v .blk').length === S().ep.tl.shown.length && $$('#tree button').some(b => b.textContent.includes('#1-2.2')), 'S 키로 재생 위치에서 컷 나누기: 타임라인·목록에 조각');
  w.eval("sel = { type: 'clip', id: '1-2.2' }; render()");
  ok(/조각 2\/2/.test($('#props').textContent) && tipless().length === 0, '조각 속성: 조각 2/2, 나누기 없애기 버튼(말풍선)');
  w.eval('seek')(S().ep.tl.shown.find(c => c.id === '1-2').start + 0.05); key('s');
  ok(failOpen() && /나눌 수 없어요/.test($('#fail-title').textContent), '컷 맨 앞에서 나누기: 큰 창');
  closeFail();
  $('[data-act=unsplit]').click();
  ok(!S().ep.tl.shown.some(c => c.id === '1-2.2') && !(S().ep.ed.cuts['1-2'] || {}).split, '나누기 없애기: 하나로');
  // 자막 고치기: 자막 블록을 누르면 글·위치·모양·크기·숨기기
  const sb0 = $$('#tr-s .blk')[0], k0 = S().ep.tl.shown[0].subs[0].key;
  sb0.click();
  ok(S().sel.type === 'sub' && S().sel.key === k0 && $('#props textarea') && $$('#props select').length === 4 && tipless().length === 0, '자막 블록 누르면 자막 속성(글·위치·모양·크기·색·숨기기), 모두 말풍선');
  const posSel = $$('#props select')[0], newPos = posSel.value === 'top' ? 'bottom' : 'top';
  posSel.value = newPos; posSel.dispatchEvent(new w.Event('change'));
  ok(S().ep.ed.subs[k0].pos === newPos && S().ep.tl.shown[0].subs[0].pos === newPos, '위치 바꾸기');
  const ta = $('#props textarea'); ta.value = '새 자막 글'; ta.dispatchEvent(new w.Event('change'));
  ok(S().ep.ed.subs[k0].text === '새 자막 글' && $$('#tr-s .blk')[0].textContent === '새 자막 글' && $$('#tr-s .blk')[0].classList.contains('ed'), '글 바꾸기: 타임라인 자막 블록에도 바로');
  $('#props input[type=checkbox]').click();
  ok(S().ep.ed.subs[k0].hide && $$('#tr-s .blk')[0].classList.contains('off'), '이 자막 숨기기 (블록은 흐리게 남음)');
  $$('#props button').find(b => b.textContent === '자막 원래대로').click();
  ok(!S().ep.ed.subs[k0], '자막 원래대로');
  // 소리 트랙: 음악 블록 누르면 볼륨·시작·페이드·대사 때 줄이기, 끌면 시작이 바뀜
  S().ep.ed.audio.push({ kind: 'music', path: 'assets/bgm.mp3', at: 0, vol: 0.5 });
  $('[data-act=subStyle][data-v=caption]').click();
  const ab = () => $$('#tr-a .blk').find(b => b.textContent.includes('bgm.mp3'));
  ab().click();
  ok(S().sel.type === 'audio' && $$('#props input[type=number]').length === 4 && $('#props input[type=checkbox]') && tipless().length === 0, '음악 블록 누르면 볼륨·시작·페이드인·페이드아웃·대사 때 줄이기 (말풍선 있음)');
  const fin = $$('#props input[type=number]')[2]; fin.value = '1.5'; fin.dispatchEvent(new w.Event('change'));
  $('#props input[type=checkbox]').click();
  const am = S().ep.ed.audio.find(a => a.path === 'assets/bgm.mp3');
  ok(am.fin === 1.5 && am.noduck === true, '페이드인 1.5초, 대사 때 줄이기 끄기');
  const pps0 = parseFloat(ab().style.width) && w.eval('prefs.zoom'), b0 = ab();
  b0.dispatchEvent(new w.MouseEvent('pointerdown', { clientX: 100, button: 0, bubbles: true }));
  w.dispatchEvent(new w.MouseEvent('pointermove', { clientX: 100 + pps0 * 2 }));
  w.dispatchEvent(new w.MouseEvent('pointerup', {}));
  ok(near(S().ep.ed.audio.find(a => a.path === 'assets/bgm.mp3').at, 2) && S().sel.type === 'audio', '음악 블록을 끌어 시작 2초로');
  { // 그림 컷을 누르면 켄번스(카메라·세기·초점) 고르기
    const ic = S().ep.tl.shown.find(c => c.clip.kind === 'image');
    if (ic) {
      $$('#tr-v .blk').find(b => b.dataset.id === ic.id).click();
      const camSel = $$('#props select').find(s => [...s.options].some(o => o.value === 'zoom-in' || o.value === 'in') && [...s.options].some(o => o.value === 'still'));
      ok(camSel && tipless().length === 0, '그림 컷 속성에 카메라(켄번스)·세기·초점 (말풍선 있음)');
      camSel.value = ic.move === 'out' ? 'in' : 'out'; camSel.dispatchEvent(new w.Event('change'));
      ok(S().ep.ed.cuts[ic.id].cam === camSel.value && S().ep.tl.clips.find(c => c.id === ic.id).move === camSel.value, '카메라 바꾸기가 기록·타임라인에');
      camSel.value = ic.moveNdc; camSel.dispatchEvent(new w.Event('change'));
      ok(!(S().ep.ed.cuts[ic.id] || {}).cam, '대본과 같은 움직임으로 돌리면 기록에서 빠짐');
      // 왼쪽 끝 끌기 = 앞 자르기 (그림은 길이가 줄어듦)
      const d0 = S().ep.tl.clips.find(c => c.id === ic.id).dur, gl = $$('#tr-v .blk').find(b => b.dataset.id === ic.id).querySelector('.grip.l'), z0 = w.eval('prefs.zoom');
      ok(gl && gl.dataset.tip.split('\n').length >= 2, '블록 왼쪽 끝 손잡이 (말풍선 있음)');
      gl.dispatchEvent(new w.MouseEvent('pointerdown', { clientX: 200, bubbles: true }));
      w.dispatchEvent(new w.MouseEvent('pointermove', { clientX: 200 + z0 * 0.5 }));
      w.dispatchEvent(new w.MouseEvent('pointerup', {}));
      ok(near(S().ep.tl.clips.find(c => c.id === ic.id).dur, Math.round((d0 - 0.5) * 10) / 10), '그림 컷 왼쪽 끝을 0.5초 끌면 0.5초 짧아짐');
      $('[data-act=undo]').click();
    } else ok(false, '견본에 그림 컷이 있어야 함');
  }
  S().ep.ed.audio.splice(S().ep.ed.audio.indexOf(S().ep.ed.audio.find(a => a.path === 'assets/bgm.mp3')), 1);
  $('[data-act=subStyle][data-v=balloon]').click();
  ok(S().ep.ed.meta.subtitle_style === 'balloon' && $('[data-act=subStyle][data-v=balloon]').getAttribute('aria-checked') === 'true' && S().ep.tl.shown.flatMap(c => c.subs).filter(x => x.kind !== 'sfx').every(x => x.style === 'balloon'), '보기 → 자막 모양: 말풍선 (모든 대사)');
  $('[data-act=subStyle][data-v=caption]').click();
  ok(!S().ep.ed.meta.subtitle_style, '자막 모양: 띠 자막으로 돌아가기 (기본값은 기록에 안 씀)');

  // 숏폼 30초 선 (9:16)
  $('[data-act=aspect][data-v="9:16"]').click();
  ok($('.mark30') && $('.mark30').dataset.tip.startsWith('숏폼 30초') && $('#stage').style.aspectRatio.replace(/\s/g, '') === '720/1280', '세로 9:16: 타임라인에 숏폼 30초 선, 미리보기 칸이 9:16');
  $('[data-act=aspect][data-v="16:9"]').click();
  ok(!$('.mark30'), '가로 16:9에서는 30초 선 없음');

  // 저장 안 한 편집이 있을 때 화 바꾸기: confirm 대신 화면 안 창
  const ep1Path = $('#ep-sel').options[0].value, ep2Path = $('#ep-sel').options[1].value;
  $('[data-act=allCut]').click();
  ok(S().dirty, '편집하면 저장 안 함 상태');
  $('#ep-sel').value = ep2Path; $('#ep-sel').dispatchEvent(new w.Event('change'));
  await wait(20);
  ok($('#ask').open && /저장하지 않은 편집/.test($('#ask-msg').textContent) && ['#ask-save', '#ask-discard', '#ask-keep'].every(s => $(s).textContent && $(s).dataset.tip.split('\n').length > 1), '저장 안 한 편집: 화면 안 창 (저장하고·저장 안 하고·그대로), 말풍선');
  $('#ask-keep').click(); await wait(20);
  ok(!$('#ask').open && S().ep.path === ep1Path && $('#ep-sel').value === ep1Path && S().dirty, '그대로 있기: 화도 편집도 그대로');

  // 나도보드 가운데 탭 [영상 편집](iframe)에서 작품을 넘겨받기
  const hostFiles = files.map(f => [f.webkitRelativePath.split('/').slice(1).join('/'), f]);
  w.__autoAsk = true;
  await w.eval('nadoVideo').openFromHost({ type: 'nado-video-open', files: hostFiles, episode: ep2Path });
  ok(S().ep.path === ep2Path && !S().dirty && !$('#app').hidden, '탭에서 넘겨받은 작품의 고른 화를 열기 (저장 안 한 편집은 먼저 물어봄)');
  w.dispatchEvent(new w.MessageEvent('message', { data: { type: 'nado-video-open', files: hostFiles, episode: ep1Path } }));
  await wait(80);
  ok(S().ep.path === ep1Path, "postMessage {type:'nado-video-open'} 로도 열기");
  delete w.__autoAsk;

  // 설정: 영어, 말풍선 끄기
  $('#b-prefs').click();
  ok($('#prefs').open, '파일 → 설정');
  $('#p-lang').value = 'en'; $('#p-lang').dispatchEvent(new w.Event('change'));
  ok($$('#menubar>.m>button')[0].textContent === 'Home' && $$('#menubar>.m>button')[1].textContent === 'File' && $('[data-act=open]').dataset.tip.startsWith('Open work folder') && $('#ep-sel').options[0].textContent === 'Ep. 1', '영어로 바꾸기');
  ok($('#props').textContent === '' || /Cut|Click/.test($('#props').textContent), '속성 칸도 영어');
  $('#p-tips').checked = false; $('#p-tips').dispatchEvent(new w.Event('change'));
  ok(w.eval('prefs.tips') === false, '설정에서 말풍선 끄기');
  ok(errors.length === 0, '끝까지 스크립트 오류 없음 ' + errors.join('|'));
})().catch(e => { console.log('FAIL 실행 오류 ' + e.stack); process.exitCode = 1; });
