// 마스터의 화마다 줄거리(- 줄거리:)와 연출 설정(- 연출:·- 컷 수:·- 훅 방식:·- 연출 메모:) 읽기·쓰기, 화 펼치기 맥락(episodeBrief), 나도보드 요청.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const M = require(path.join(ROOT, 'ndc-master.js'));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };

const TEXT = `---
format: ndc-master
version: 0.3
title: 나도
lang: ko
---

## 1부 · 시작
흐름 한 줄

### 1화 · 빈 원고
- 요약: 민수가 다시 그리기로 한다
- 끝 훅: 모니터에 그림자
- 줄거리:
  퇴근길, 원고 뭉치를 다시 펼친다
  밤새 콘티를 그린다
  팀장: "이게 뭐야?" 하고 묻는다
- 연출: 반응 컷, 긴 여백, longGap
- 컷 수: 40
- 훅 방식: 위험이 닥친 순간
- 연출 메모:
  밤은 푸른 빛
  마지막 컷만 따뜻하게

### 2화 · 들킨 비밀
- 요약: 팀장이 콘티를 본다
- 줄거리: 한 줄짜리 줄거리

### 3화 · 마감
- 요약: 마감 전날

## 복선
- 1화: 오래된 펜 → 거둘 곳: 3화
`;

// 1. 읽기
const m = M.parse(TEXT), [e1, e2, e3] = m.parts[0].eps;
ok(e1.plot === '퇴근길, 원고 뭉치를 다시 펼친다\n밤새 콘티를 그린다\n팀장: "이게 뭐야?" 하고 묻는다', '줄거리 여러 줄 (들여 쓴 줄, 콜론이 있는 줄도 줄거리)');
ok(e1.devices.join('|') === '반응 컷|긴 여백|longGap' && e1.cuts === 40 && e1.hookStyle === '위험이 닥친 순간', '연출 장치·컷 수·훅 방식');
ok(e1.memo === '밤은 푸른 빛\n마지막 컷만 따뜻하게' && e1.summary === '민수가 다시 그리기로 한다' && e1.hook === '모니터에 그림자' && !e1.extra.length, '연출 메모 여러 줄, 요약·훅은 그대로, 남는 줄 없음');
ok(e2.plot === '한 줄짜리 줄거리' && !e2.devices.length && !e2.cuts && !e3.plot, '한 줄 줄거리, 빈 칸은 비어 있음');
const en = M.parse('---\nformat: ndc-master\nlang: en\n---\n## Part 1\n### 1 · Start\n- Summary: s\n- Plot:\n  a\n  b\n- Directing: Reaction shot, Long gap\n- Cuts: 30\n- Hook style: right before a decision\n- Directing notes:\n  blue night\n').parts[0].eps[0];
ok(en.plot === 'a\nb' && en.devices.length === 2 && en.cuts === 30 && en.hookStyle === 'right before a decision' && en.memo === 'blue night', '영어 Plot / Directing / Cuts / Hook style / Directing notes');

// 2. 쓰기: 줄 순서, 빈 칸 생략, 다시 읽으면 같음
const out = M.serialize(m);
const lines = out.split('\n'), at = s => lines.indexOf(s);
ok(at('- 요약: 민수가 다시 그리기로 한다') < at('- 끝 훅: 모니터에 그림자') && at('- 끝 훅: 모니터에 그림자') < at('- 줄거리:') && at('- 줄거리:') < at('- 연출: 반응 컷, 긴 여백, longGap') && at('- 연출: 반응 컷, 긴 여백, longGap') < at('- 컷 수: 40') && at('- 컷 수: 40') < at('- 훅 방식: 위험이 닥친 순간') && at('- 훅 방식: 위험이 닥친 순간') < at('- 연출 메모:'), '줄 순서: 요약 → 끝 훅 → 줄거리 → 연출 → 컷 수 → 훅 방식 → 연출 메모');
ok(out.includes('- 줄거리:\n  퇴근길, 원고 뭉치를 다시 펼친다\n  밤새 콘티를 그린다\n') && out.includes('- 줄거리:\n  한 줄짜리 줄거리\n'), '줄거리는 다음 줄부터 두 칸 들여 씀');
ok(M.serialize(M.parse(out)) === out && JSON.stringify(M.parse(out).parts) === JSON.stringify(m.parts), '쓴 것을 다시 읽으면 같음');
ok(!/### 3화 · 마감\n- 요약: 마감 전날\n- /.test(out), '빈 칸은 줄째 생략 (3화는 요약만)');
const enOut = M.serialize(Object.assign(M.parse(out), { lang: 'en' }));
ok(enOut.includes('- Plot:\n  퇴근길') && enOut.includes('- Directing: 반응 컷') && enOut.includes('- Cuts: 40') && enOut.includes('- Hook style:') && enOut.includes('- Directing notes:\n  밤은'), '영어로 쓰기');
// 예전 마스터(줄거리 없음)는 그대로
const sample = fs.readFileSync(path.join(ROOT, 'samples', '나도웹툰', '_마스터.ndc'), 'utf8');
ok(M.serialize(M.parse(sample)).replace(/<!--.*-->/, '') === sample.replace(/<!--.*-->/, ''), '줄거리 없는 예시 마스터는 그대로 다시 써짐');

// 3. 순서를 바꿔도 줄거리·연출은 화를 따라감, 바뀐 점에 나옴
const moved = M.moveEpisode(m, 1, 3, []);
const eps = M.episodes(moved);
ok(eps[2].title === '빈 원고' && eps[2].plot === e1.plot && eps[2].cuts === 40, '화를 옮기면 줄거리·연출도 함께');
const m2 = M.parse(TEXT.replace('밤새 콘티를 그린다', '밤새 콘티를 고친다').replace('- 컷 수: 40', '- 컷 수: 50'));
const d = M.diff(TEXT, M.serialize(m2));
ok(d.length === 1 && d[0].kind === 'edit' && d[0].text === '1화 줄거리·연출 고침', '바뀐 점: ' + d.map(x => x.text).join(', '));

// 4. 화 펼치기 맥락: 이 화 줄거리·연출, 앞뒤 화는 요약·훅만, 관련 복선만
const b1 = M.episodeBrief(TEXT, 1), b2 = M.episodeBrief(m, 2);
ok(b1.includes('- 이 화 줄거리 (이 흐름대로 씬·컷을 나눈다):\n  퇴근길') && b1.includes('- 이 화 연출 장치: 반응 컷, 긴 여백, longGap') && b1.includes('- 컷 수 목표: 40') && b1.includes('- 끝 훅 방식: 위험이 닥친 순간') && b1.includes('- 연출 메모:\n  밤은 푸른 빛'), '이 화 줄거리·연출');
ok(b1.includes('- 앞 화: 없음 (첫 화)') && b1.includes('- 다음 화: 2화 들킨 비밀 — 팀장이 콘티를 본다') && b1.includes('오래된 펜') && b1.includes('- 속한 부: 1부 · 시작 — 흐름 한 줄'), '부·앞뒤 화·복선');
ok(!b2.includes('퇴근길') && b2.includes('(끝 훅: 모니터에 그림자)') && !b2.includes('오래된 펜') && b2.includes('한 줄짜리 줄거리'), '앞 화 줄거리는 안 보냄, 관련 없는 복선도 안 보냄 (토큰 최소)');
ok(!M.episodeBrief(m, 1, { devices: false }).includes('연출 장치') && M.episodeBrief(m, 9) === '', '장치 이름 빼기 / 없는 화');

// 5. 나도보드: 목차 요청에 줄거리, 화 펼치기는 마스터의 줄거리·연출로
const html = fs.readFileSync(path.join(ROOT, 'nadoboard.html'), 'utf8');
ok(/화마다 대충의 줄거리를 3~6줄로/.test(html) && /\$\{H\.plot\}/.test(html), '목차 만들기 요청이 화마다 줄거리를 씀');
ok(/NadoMaster\.episodeBrief\(/.test(html) && /deviceKeys\(me\.devices\)/.test(html) && (html.match(/episodePrompt\(no\)/g) || []).length >= 3 && /opts\.devices \|\| synDevices/.test(html), '화 펼치기: 마스터의 줄거리·연출 장치·컷 수');
// deviceKeys: 한/영 이름·열쇠 → 열쇠
const DIRECTING = { devices: [...html.matchAll(/\{ cat: '\w+', key: '(\w+)', name: \{ ko: '([^']+)', en: '([^']+)' \}/g)].map(x => ({ key: x[1], name: { ko: x[2], en: x[3] } })) };
const dk = html.match(/function deviceKeys\(names = \[\]\) \{[\s\S]*?\n\}/)[0];
const deviceKeys = new Function('DIRECTING', dk + '\nreturn deviceKeys;')(DIRECTING);
ok(deviceKeys(['반응 컷', 'Long gap', 'silence', '없는 장치']).join() === 'reaction,longGap,silence', '장치 이름(한/영)·열쇠 → 열쇠, 모르는 이름은 버림');


// 6. 장치 이름의 '·'는 나누지 않음, 나도보드 예전 한 줄 꼴도 읽음
const one = M.parse('## 1부\n### 1화 · 가\n- 요약: s\n- 연출: 장치 호기심, 놀람·반전 / 컷 36 / 흐름 옥상 → 병원 → 교실\n').parts[0].eps[0];
ok(one.devices.join('|') === '호기심|놀람·반전' && one.cuts === 36 && one.memo === '옥상 → 병원 → 교실' && !one.extra.length, "예전 한 줄 꼴 '장치 … / 컷 36 / 흐름 …' → 연출·컷 수·연출 메모");
ok(M.parse('## 1부\n### 1화\n- 연출: 놀람·반전, 반응 컷\n').parts[0].eps[0].devices.join('|') === '놀람·반전|반응 컷' && M.parse('## P\n### 1\n- Directing: devices Curiosity, Surprise & twist / cuts 36 / flow a → b\n').parts[0].eps[0].cuts === 36, '쉼표로만 나눔, 영어 devices/cuts/flow');
