// 나도컷 게시 서버 시험 (pub/): 독자용 줄이기 → 그림 올리기(해시) → 작품·화 올리기 → 검수 → 공개 목록 → 예약 → 내리기 → 정책·19세·개인 정보
'use strict';
const crypto = require('crypto');
const { createPub, sniff } = require('../pub/server');
const { createPubStore } = require('../pub/store');
const { slimNdc, media } = require('../pub/slim');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

let clock = 1_800_000_000_000;
const DAY = 86400000;
const store = createPubStore();
const pub = createPub({ store, now: () => clock });
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const users = { a: { email: 'writer.kim@example.com' }, b: { email: 'other@example.com' } };
function call(method, path, { as, body, raw, adult } = {}) {
  const init = { method };
  if (raw) init.body = raw; else if (body !== undefined) init.body = JSON.stringify(body);
  const req = new Request('http://localhost' + path, init);
  const ctx = { json, adult, can: () => true, auth: () => { if (!as) { const e = new Error('login'); e.login = true; throw e; } return users[as]; } };
  return pub.handle(req, new URL(req.url), ctx);
}
const J = async r => ({ status: r.status, body: await r.json() });
// 가짜 WebP (머리 12바이트 + 내용)
const webp = s => Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.from(s)]);
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

const ORIGINAL = `---
format: ndc
version: 0.4
title: 나도 웹툰 작가
episode: 1
author: 민수
setting: 작품설정.md
lang: ko
---
# 나도 웹툰 작가 1화
<!-- 나도콘티: AI용 안내 -->

## 씬 1 · 원룸 · 새벽 2시

### #1-1
#### 콘티
![](assets/1화_1-1_콘티.svg)
#### 장면
책상 앞에 앉은 민수.
#### 연출 의도
피곤함이 느껴지게.
#### 대사
민수(속마음): 오늘은 끝까지 그린다.
#### 레퍼런스
- 구도: ![](assets/ref.png)
#### 프롬프트
webtoon panel, tired young man
#### 결과
- ![](assets/1화_1-1_결과1.png)
- 채택: ![](assets/1화_1-1_결과2.png)
#### 칸
- 높이: 1.2
- 말풍선 1: 구름 @0.3,0.2

### #1-2
#### 장면
창밖이 밝아 온다.
#### 대사
효과음: 짹짹
`;

(async () => {
  /* ===== 1. 독자용 줄이기 ===== */
  const s = slimNdc(ORIGINAL);
  ok(!/프롬프트|webtoon panel|레퍼런스|ref\.png|연출 의도|피곤함|AI용 안내|setting:|author:|format:/.test(s), '줄인 화: 프롬프트·레퍼런스·연출 의도·주석·작가 이름 머리말을 뺌');
  ok(/title: 나도 웹툰 작가/.test(s) && !/^# /m.test(s), '머리말 제목은 남기고 본문 제목(같은 말)은 뺌 (철칙 3)');
  ok(media(s).join() === 'assets/1화_1-1_결과2.png', '그림은 채택 하나만 (콘티·다른 후보 뺌)');
  ok(/#### 칸\n- 높이: 1.2\n- 말풍선 1/.test(s), '웹툰뷰어에서 다듬은 #### 칸은 남김');
  ok(!/책상 앞에/.test(s) && /창밖이 밝아 온다/.test(s), '장면 글은 그림 없는 컷에만');
  ok(s.length < ORIGINAL.length * 0.6, `줄인 크기 ${s.length} / 원본 ${ORIGINAL.length}`);
  const nov = slimNdc('---\ntitle: 소설\nmedium: novel\n---\n## 장면 1 · 방\n첫 문단.\n### 메모\n작가만 보는 메모\n## 장면 2 · 길\n둘째 문단.\n');
  ok(/첫 문단/.test(nov) && /둘째 문단/.test(nov) && !/작가만 보는/.test(nov), '소설: ### 메모만 빼고 본문은 그대로');

  /* ===== 2. 그림 올리기 ===== */
  const img1 = webp('컷 그림 하나'), img2 = webp('표지'), h1 = hash(img1), h2 = hash(img2);
  ok(sniff(img1) === 'webp' && sniff(Buffer.from('<svg></svg>')) === '', '파일 종류는 내용으로 판별 (SVG는 받지 않음)');
  let r = await J(await call('POST', '/v1/pub/blobs/missing', { as: 'a', body: { hashes: [h1, h2] } }));
  ok(r.body.missing.length === 2, '없는 그림 묻기');
  r = await J(await call('PUT', '/v1/pub/blobs/' + h1, { as: 'a', raw: img2 }));
  ok(r.status === 400 && r.body.error === 'hash_mismatch', '내용이 해시와 다르면 거절');
  r = await J(await call('PUT', '/v1/pub/blobs/' + hash(Buffer.from('<svg/>')), { as: 'a', raw: Buffer.from('<svg/>') }));
  ok(r.body.error === 'bad_image', 'SVG·그림 아닌 파일 거절');
  r = await J(await call('PUT', '/v1/pub/blobs/' + h1, { as: 'a', raw: img1 }));
  ok(r.body.ok && r.body.path === `assets/${h1}.webp`, '그림 올리기 → 게시본 경로');
  await call('PUT', '/v1/pub/blobs/' + h2, { as: 'a', raw: img2 });
  r = await J(await call('POST', '/v1/pub/blobs/missing', { as: 'a', body: { hashes: [h1, h2] } }));
  ok(r.body.missing.length === 0, '같은 그림은 다시 안 올림');

  /* ===== 3. 작품 만들기 ===== */
  let err = null; try { await call('POST', '/v1/pub/works', { body: {} }); } catch (e) { err = e; }
  ok(err && err.login, '작가 요청은 로그인 필요');
  r = await J(await call('POST', '/v1/pub/works', { as: 'a', body: { title: '나도 웹툰 작가', pen: '나도' } }));
  ok(r.body.error === 'rights_needed', '권리 확인 체크 없이는 못 올림');
  r = await J(await call('POST', '/v1/pub/works', { as: 'a', body: { title: 'x', pen: 'writer.kim', rights: true } }));
  ok(r.body.error === 'bad_pen', '필명에 계정 이메일 이름을 쓰면 거절 (철칙 5)');
  r = await J(await call('POST', '/v1/pub/works', { as: 'a', body: { slug: 'nado-webtoon', title: '나도 웹툰 작가', pen: '나도', synopsis: '낮에는 회사원.', genres: ['일상'], rating: '전체', days: '월,목', cover: `assets/${h2}.webp`, ai: true, rights: true } }));
  ok(r.status === 201 && r.body.id === 'nado-webtoon' && r.body.status === 'live', '작품 만들기 → 바로 공개 상태 (검수는 자동 검사만, 대표님 결정)');
  ok((await J(await call('GET', '/v1/pub/catalog'))).body.works.length === 0, '화가 하나도 없는 작품은 공개 목록에 없음');
  const r2 = await J(await call('POST', '/v1/pub/works', { as: 'b', body: { slug: 'nado-webtoon', title: '다른 작품', pen: '남', rights: true } }));
  ok(r2.body.id === 'nado-webtoon-2', '주소(id)가 겹치면 숫자를 붙임');
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon', { as: 'b', body: { title: '뺏기' } }));
  ok(r.status === 403, '남의 작품은 못 고침');

  /* ===== 4. 화 올리기 ===== */
  const epText = ORIGINAL.replace('assets/1화_1-1_결과2.png', `assets/${h1}.webp`);
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon/episodes/1', { as: 'a', body: { title: '빈 원고', ndc: ORIGINAL } }));
  ok(r.body.error === 'bad_path', '해시 이름이 아닌 그림 경로는 거절 (나도보드가 바꿔서 올림)');
  const h3 = hash(webp('아직 안 올린 그림'));
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon/episodes/1', { as: 'a', body: { title: '빈 원고', ndc: epText.replace(h1, h3) } }));
  ok(r.status === 409 && r.body.missing[0] === h3, '안 올라간 그림이 있으면 무엇인지 알려 줌');
  ok((await call('GET', `/v1/pub/img/${h1}.webp`)).status === 404, '아직 어느 화에도 안 쓰인 그림은 공개 안 됨');
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon/episodes/1', { as: 'a', body: { title: '빈 원고', images: ['assets/1화.png'] } }));
  ok(r.body.error === 'bad_path', '구운 그림도 해시 이름만');
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon/episodes/1', { as: 'a', body: { title: '빈 원고', images: [`assets/${h1}.webp`], text: '민수(속마음): 오늘은 끝까지 그린다.' } }));
  ok(r.body.status === 'live' && r.body.rev === 1, '말풍선까지 구운 세로 그림 조각으로 첫 화 → 자동 검사 통과하면 바로 공개');
  const ep1 = store.getEp('nado-webtoon', 1).ndc;
  ok(ep1.includes(`### 1\n#### 결과\n- 채택: ![](assets/${h1}.webp)`) && !/오늘은 끝까지/.test(ep1), '구운 그림 화: 조각마다 컷 하나(지금 웹툰관이 그대로 읽음), 대사 글은 저장 안 함(검사에만)');
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon/episodes/9', { as: 'a', body: { title: '9화', images: [`assets/${h1}.webp`], text: '여고생의 야한 장면' } }));
  ok(r.status === 409 && r.body.error === 'needs_ack' && r.body.warning.reason === 'minor', '구운 그림이어도 함께 보낸 대사 글로 정책 검사 (미성년 → 경고)');

  /* ===== 5. 공개 ===== */
  r = await J(await call('GET', '/v1/pub/catalog'));
  const w = r.body.works[0];
  ok(r.body.v === 1 && w.id === 'nado-webtoon' && w.author === '나도' && w.days.join() === 'mon,thu' && w.genre === '일상' && w.rating === 'all' && w.ai === true, '공개 목록: 지금 catalog.js와 같은 모양 + 필명·AI 활용 표시');
  ok(w.episodes.length === 1 && w.episodes[0].thumb === `assets/${h1}.webp` && w.cover === `assets/${h2}.webp`, '화 목록·썸네일·표지');
  ok(!JSON.stringify(r.body).includes('@') && !JSON.stringify(r.body).includes('writer.kim'), '공개 응답에 이메일·계정 이름 없음 (철칙 5)');
  const epRes = await call('GET', '/v1/pub/works/nado-webtoon/1');
  ok(epRes.status === 200 && (await epRes.text()).includes(h1), '화 읽기 (로그인 없이)');
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon/episodes/4', { as: 'a', body: { title: '글 방식', ndc: epText } }));
  ok(r.body.status === 'live' && !/webtoon panel/.test(store.getEp('nado-webtoon', 4).ndc), 'ndc 글로 올려도 서버가 줄여서 저장 (프롬프트가 실리지 않음)');
  await call('DELETE', '/v1/pub/works/nado-webtoon/episodes/4', { as: 'a' });
  const im = await call('GET', `/v1/pub/img/${h1}.webp`);
  ok(im.status === 200 && im.headers.get('content-type') === 'image/webp' && /immutable/.test(im.headers.get('cache-control')), '그림: 오래 캐시');

  /* ===== 6. 예약·다시 올리기·내리기 ===== */
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon/episodes/2', { as: 'a', body: { title: '두 번째 컷', ndc: epText.replace('episode: 1', 'episode: 2'), publishAt: clock + DAY } }));
  ok(r.body.status === 'scheduled', '다음 화 예약');
  ok((await J(await call('GET', '/v1/pub/works/nado-webtoon'))).body.episodes.length === 1, '예약 시각 전에는 안 보임');
  ok((await call('GET', '/v1/pub/works/nado-webtoon/2')).status === 404, '예약 화 주소로 와도 안 보임');
  clock += DAY + 1;
  ok((await J(await call('GET', '/v1/pub/works/nado-webtoon'))).body.episodes.length === 2, '예약 시각이 지나면 자동 공개 (따로 도는 작업 없음)');
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon/episodes/2', { as: 'a', body: { title: '두 번째 컷 (고침)', ndc: epText.replace('짹짹', '짹짹짹') } }));
  ok(r.body.rev === 2 && r.body.status === 'live', '다시 올리기: 판 번호 +1, 주소 그대로');
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon/episodes/3', { as: 'a', body: { title: '옛날', ndc: epText, publishAt: clock - DAY } }));
  ok(r.body.error === 'bad_time', '지난 시각 예약은 거절');
  r = await J(await call('DELETE', '/v1/pub/works/nado-webtoon/episodes/2', { as: 'a' }));
  ok(r.body.ok && (await call('GET', '/v1/pub/works/nado-webtoon/2')).status === 404, '내리기 → 바로 안 보임');
  r = await J(await call('GET', '/v1/pub/mine', { as: 'a' }));
  ok(r.body.works[0].episodes.filter(e => e.n !== 4).map(e => e.status).join() === 'live,hidden', '내 게시 상태: 공개·내림');
  clock += 31 * DAY; pub.tidy();
  ok(!store.getEp('nado-webtoon', 2) && store.getEp('nado-webtoon', 1), '내린 지 30일 지나면 지움');

  /* ===== 7. 정책·19세·유료 자리 ===== */
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon/episodes/3', { as: 'a', body: { title: '3화', ndc: epText.replace('오늘은 끝까지 그린다.', '여고생의 야한 장면') } }));
  ok(r.status === 409 && r.body.error === 'needs_ack' && r.body.warning.reason === 'minor' && /여고생/.test(r.body.warning.text) && r.body.warning.at > 0, '미성년 + 성적 표현: 거절 대신 경고 (사유·걸린 문장·몇째 문장)');
  ok(!store.getEp('nado-webtoon', 3), '경고만 하고 [그래도 올리기] 전에는 저장 안 함');
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon/episodes/3', { as: 'a', body: { title: '3화', ack: true, ndc: epText.replace('오늘은 끝까지 그린다.', '여고생의 야한 장면') } }));
  ok(r.status === 200 && r.body.status === 'live' && r.body.warning.reason === 'minor' && store.getEp('nado-webtoon', 3).flag.reason === 'minor', '[그래도 올리기](ack) → 바로 공개 + 운영자 검토 표시');
  let ad = pub.admin.recent().find(x => x.id === 'nado-webtoon');
  ok(ad.review.includes(3) && ad.flagged.some(x => x.n === 3 && x.reason === 'minor') && pub.admin.flagged().some(x => x.id === 'nado-webtoon' && x.n === 3), '어드민: 검토 필요 목록에 화·사유·문장');
  pub.admin.unblock('nado-webtoon');
  ok(!store.getEp('nado-webtoon', 3).flag && !pub.admin.flagged().length, '운영자 [승인](풀기) → 검토 표시 지움');
  pub.admin.block('nado-webtoon', 3); pub.admin.unblock('nado-webtoon', 3);
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon/episodes/3', { as: 'a', body: { title: '3화', ndc: epText.replace('오늘은 끝까지 그린다.', '실존 인물과 성관계를 가졌다는 소문') } }));
  ok(r.body.error === 'needs_ack' && r.body.warning.reason === 'real_person', '실존 인물 + 성행위: 경고');
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon/episodes/3', { as: 'a', body: { title: '3화', ack: true, ndc: epText.replace('오늘은 끝까지 그린다.', '여고생이 알몸으로 성관계를 가졌다.') } }));
  ok(r.body.error === 'rating_low', '미성년 경고가 있어도 19세 수준 묘사면 전체 등급 작품은 먼저 등급 확인');
  r = await J(await call('POST', '/v1/pub/works', { as: 'a', body: { slug: 'case-file', title: '사건 파일', pen: '나도', synopsis: '여중생 성폭행 사건을 쫓는 기자 이야기', rights: true } }));
  ok(r.body.error === 'needs_ack', '작품 소개 글도 같은 경고');
  r = await J(await call('POST', '/v1/pub/works', { as: 'a', body: { slug: 'case-file', title: '사건 파일', pen: '나도', synopsis: '여중생 성폭행 사건을 쫓는 기자 이야기', rights: true, ack: true } }));
  ok(r.status === 201 && r.body.warning && store.getWork('case-file').flag.n === undefined && pub.admin.flagged().some(x => x.id === 'case-file' && x.n === 0), '[그래도 올리기] → 작품 공개 + 검토 표시');
  r = await J(await call('PUT', '/v1/pub/works/case-file', { as: 'a', body: { done: true } }));
  ok(r.status === 200 && store.getWork('case-file').flag, '완결 표시만 바꿀 때는 다시 경고하지 않음');
  await call('DELETE', '/v1/pub/works/case-file', { as: 'a' });
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon/episodes/3', { as: 'a', body: { title: '3화', ndc: epText.replace('오늘은 끝까지 그린다.', '그들은 알몸으로 성관계를 가졌다.') } }));
  ok(r.body.error === 'rating_low', '전체 등급 작품에 19세 내용 → 등급 확인 안내');
  r = await J(await call('POST', '/v1/pub/works', { as: 'b', body: { slug: 'adult-one', title: '어른 이야기', pen: '밤', rating: 19, rights: true } }));
  await call('PUT', '/v1/pub/works/adult-one/episodes/1', { as: 'b', body: { title: '1화', ndc: epText.replace('오늘은 끝까지 그린다.', '그들은 알몸으로 성관계를 가졌다.') } });
  ok(!(await J(await call('GET', '/v1/pub/catalog'))).body.works.some(x => x.id === 'adult-one') && (await call('GET', '/v1/pub/works/adult-one/1')).status === 404, '19세 작품: 올릴 수는 있지만 공개 목록·주소 어디에도 안 나옴');
  ok((await J(await call('GET', '/v1/pub/catalog', { adult: true }))).body.works.some(x => x.id === 'adult-one'), '19세 자리: 성인 확인 독자(나중)에게만');
  await call('PUT', '/v1/pub/works/nado-webtoon/episodes/3', { as: 'a', body: { title: '유료 화', ndc: epText, price: 3 } });
  r = await J(await call('GET', '/v1/pub/works/nado-webtoon/3'));
  ok(r.status === 402 && r.body.price === 3, '유료 회차 자리: 402 + 값 (열기는 결제 세션 몫)');
  pub.admin.block('nado-webtoon', 1);
  ok((await call('GET', '/v1/pub/works/nado-webtoon/1')).status === 404 && (await J(await call('GET', '/v1/pub/mine', { as: 'a' }))).body.works[0].episodes[0].status === 'blocked', '신고로 운영자가 막은 화는 바로 안 보이고 작가에게 "막힘"');
  pub.admin.unblock('nado-webtoon', 1);
  ok((await call('GET', '/v1/pub/works/nado-webtoon/1')).status === 200, '막기 풀기');
  pub.admin.block('nado-webtoon');
  r = await J(await call('PUT', '/v1/pub/works/nado-webtoon/episodes/5', { as: 'a', body: { title: '5화', images: [`assets/${h1}.webp`] } }));
  ok((await J(await call('GET', '/v1/pub/catalog'))).body.works.every(x => x.id !== 'nado-webtoon') && r.body.status === 'blocked', '작품째 막히면 목록에서 빠지고 새 화도 공개 안 됨');
  // 2026-12-05 대표님 "다 승인하고 바로 올려": 막힌 작품이 있는 계정의 새 작품·화도 검토 대기 없이 바로 공개 (나중에 운영자가 내림)
  r = await J(await call('POST', '/v1/pub/works', { as: 'a', body: { rights: true, title: '새 작품', pen: '나도작가', slug: 'fresh-one' } }));
  ok(r.body.status === 'live', '막힌 작품이 있는 계정도 새 작품은 바로 공개 (' + r.body.status + ')');
  r = await J(await call('PUT', '/v1/pub/works/fresh-one/episodes/1', { as: 'a', body: { title: '1화', ndc: epText } }));
  ok(r.body.status === 'live' && (await call('GET', '/v1/pub/works/fresh-one/1')).status === 200, '그 화도 바로 공개');
  pub.admin.block('fresh-one', 1);
  ok((await call('GET', '/v1/pub/works/fresh-one/1')).status === 404, '운영자 내리기(막기)는 그대로');
  { // 예전 규칙으로 검토 대기에 걸린 작품·화: 서버가 새로 뜨면 바로 공개, 막은 것은 그대로
    const st2 = createPubStore(), t0 = clock;
    st2.putWork('old-wait', { email: 'writer.kim@example.com', title: '대기 작품', pen: '나도', status: 'review', rating: 'all', genres: [], days: [], medium: 'novel', createdAt: t0, updatedAt: t0, deleted: 0 });
    st2.putEp('old-wait', 1, { title: '1화', ndc: epText, publishAt: t0 - 1000, status: 'review', rev: 1, updatedAt: t0, deleted: 0, blocked: false });
    st2.putEp('old-wait', 2, { title: '2화', ndc: epText, publishAt: t0 - 1000, status: 'review', rev: 1, updatedAt: t0, deleted: 0, blocked: true });
    const pub2 = createPub({ store: st2, now: () => clock });
    const req = new Request('http://localhost/v1/pub/catalog');
    await pub2.handle(req, new URL(req.url), { json, can: () => true, auth: () => users.a });
    ok(st2.getWork('old-wait').status === 'live' && st2.getEp('old-wait', 1).status === 'ready' && st2.getEp('old-wait', 2).blocked, '검토 대기였던 작품·화는 바로 공개, 운영자가 막은 화는 그대로');
  }
})();
