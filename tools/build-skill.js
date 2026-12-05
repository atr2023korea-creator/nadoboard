// 나도콘티 스킬 만들기
// - 장르·구조 지식의 원본은 nadoboard.html 안의 STRUCTURES, GENRES, SCROLL_GUIDE 하나뿐이다.
//   이 스크립트가 그것을 읽어 skills/nadoconti/references/genres.md(목차·구조·독자층)와
//   references/genres/{장르 열쇠}.md(장르마다 하나)를 만든다 (지식이 두 군데서 어긋나지 않게).
//   장르를 파일로 나눈 까닭: claude.ai 스킬은 파일을 통째로 읽으므로, 고른 장르 파일만 읽게 해 토큰을 줄인다 (철칙 3).
// - 연출법(DIRECTING)도 같은 방법으로 references/directing.md 로 만든다.
// - 그다음 claude.ai 에 올릴 수 있는 dist/nadoconti-skill.zip 을 만든다.
// 실행: node tools/build-skill.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'nadoboard.html'), 'utf8');

// 편집기 코드에서 지식 부분만 잘라 실행한다
const start = html.indexOf('const STRUCTURES = {');
const end = html.indexOf('let synGenres');
if (start < 0 || end < 0) throw new Error('nadoboard.html 에서 STRUCTURES ~ synGenres 구간을 찾지 못했어요');
const ctx = {};
vm.runInNewContext(html.slice(start, end) + '\nthis.S = STRUCTURES; this.G = GENRES; this.SG = SCROLL_GUIDE; this.A = AUDIENCES; this.D = DIRECTING; this.P = PACES; this.T = TIDY;', ctx);
const { S, G, SG, A, D, P, T } = ctx;

const PHASE = { open: '시작', rise: '전개', peak: '고조', end: '마무리' };
const out = [
  '# 장르·구조 지식',
  '',
  '<!-- tools/build-skill.js 가 nadoboard.html 에서 자동으로 만든 파일. 직접 고치지 말 것 -->',
  '',
  '고른 구조의 절만 읽는다. 장르는 아래 목록에서 고른 것(1~3개)의 파일 `references/genres/열쇠.md`만 읽는다 (예: 공포 → `genres/horror.md`). 위치(%)는 이야기 안의 비율. 출처는 나도보드 GENRE-GUIDE.md.',
  '',
  '## 구조',
];
for (const [key, st] of Object.entries(S)) {
  out.push('', `### ${st.name.ko} (${key})`, st.guide);
  for (const b of st.beats) out.push(`- ${Math.round(b.at * 100)}% ${b.ko} [${PHASE[b.phase]}]: ${b.p.ko}`);
}
// 장르는 파일 하나씩 (목차에는 이름과 열쇠만)
const gdir = path.join(root, 'skills', 'nadoconti', 'references', 'genres');
fs.rmSync(gdir, { recursive: true, force: true });
fs.mkdirSync(gdir, { recursive: true });
let gchars = 0;
out.push('', '## 장르 (파일: genres/열쇠.md)', Object.entries(G).map(([key, g]) => `${g.name.ko}(${key})`).join(', '));
for (const [key, g] of Object.entries(G)) {
  const gtext = [`### ${g.name.ko} (${key})`, g.guide, `단계별 요령: ${Object.entries(g.hints).map(([p, h]) => `${PHASE[p]} — ${h.ko}`).join(' / ')}`, ''].join('\n');
  fs.writeFileSync(path.join(gdir, key + '.md'), gtext);
  gchars += gtext.length;
}
out.push('', '## 독자층', '장르와 따로 하나를 고른다 (정하지 않아도 된다).');
for (const [key, a] of Object.entries(A)) out.push('', `### ${a.name.ko} (${key})`, a.guide);
out.push('', '## 전개 속도', '작품설정 `## 스타일`의 `- 전개 속도:`(없으면 빠른 전개)는 `references/pace.md`를 따른다.');
// 전개 속도: genres.md(목차, 4,000자 안)가 넘치지 않게 따로 (토큰 최소: 얼개를 짤 때만 읽음)
const pout = ['# 전개 속도', '', '<!-- tools/build-skill.js 가 nadoboard.html 의 PACES·TIDY 에서 자동으로 만든 파일. 직접 고치지 말 것 -->', '',
  '작품 전체가 얼마나 빨리 가는지 (작품설정 `## 스타일`의 `- 전개 속도:`). 고른 구조의 비율보다 먼저 따른다: 첫 갈등 위치·떡밥 회수 주기·마지막 부의 새 떡밥 여부. 없으면 빠른 전개. 컷 단위 리듬(directing.md)과는 따로다.'];
for (const [key, p] of Object.entries(P)) pout.push('', `### ${p.name.ko} (${key})`, p.guide);
pout.push('', '### 깔끔한 마무리 (tidy)', '`- 전개 속도: 이름 · 깔끔한 마무리`처럼 붙어 있으면 따른다 (편집기 기본 켜짐).', `- 완결형: ${T.done.replace(/^깔끔한 마무리: /, '')}`, `- 연재형: ${T.serial.replace(/^깔끔한 마무리: /, '')}`, '');
fs.writeFileSync(path.join(root, 'skills', 'nadoconti', 'references', 'pace.md'), pout.join('\n'));
out.push('', '## 세로 스크롤 공통', SG, '');
const target = path.join(root, 'skills', 'nadoconti', 'references', 'genres.md');
fs.writeFileSync(target, out.join('\n'));
console.log(`만들었어요: ${path.relative(root, target)} (구조 ${Object.keys(S).length}개, 독자층 ${Object.keys(A).length}개, 전개 속도 ${Object.keys(P).length}개, ${out.join('\n').length}자) + references/genres/ 장르 ${Object.keys(G).length}개 (모두 ${gchars}자)`);

// 연출법: 따로 시키지 않아도 얼개·컷을 만들 때 늘 따른다
const byText = {};
for (const [g, txt] of Object.entries(D.genre)) if (G[g]) (byText[txt] = byText[txt] || []).push(G[g].name.ko);
const dout = [
  '# 연출법 (따로 말하지 않아도 지킬 것)',
  '',
  '<!-- tools/build-skill.js 가 nadoboard.html 의 DIRECTING 에서 자동으로 만든 파일. 직접 고치지 말 것. 근거 논문은 GENRE-GUIDE.md 4절 -->',
  '',
  '얼개·컷을 만들 때 아래를 늘 따른다. 연출 의도 칸에는 느낄 감정과 쓴 장치를 함께 적는다. 사용자가 연출을 물으면 이 원리로 설명한다.',
  '',
  '## 구성(목차) 단계', ...D.outline.map(x => '- ' + x),
  '', '## 화(씬·컷) 단계', ...D.episode.map(x => '- ' + x),
  '', '## 출력 전 속으로 점검 (결과는 쓰지 않음)', ...D.check.map(x => '- ' + x),
  '', '## 그림 프롬프트', ...D.cut.map(x => '- ' + x),
  '', '## 작가가 고르는 연출 장치 (사용자가 이름으로 말하면 그 줄을 꼭 따른다)', ...D.deviceCats.map(c => `- ${c.name.ko}${c.one ? '(하나)' : ''}: ${D.devices.filter(d => d.cat === c.key).map(d => `${d.name.ko}=${d.line.replace(/^(주 장치 [^:]+|화 끝): /, '')}`).join(' / ')}`),
  '', '## 장르별 (고른 장르의 줄만 본다)', ...Object.entries(byText).map(([t, names]) => '- ' + names.join('·') + ': ' + t),
  '',
];
const dtarget = path.join(root, 'skills', 'nadoconti', 'references', 'directing.md');
fs.writeFileSync(dtarget, dout.join('\n'));
console.log(`만들었어요: ${path.relative(root, dtarget)} (${dout.join('\n').length}자)`);

// 이 프로젝트의 Claude Code 에서 바로 쓰도록 .claude/skills/nadoconti 에도 복사한다
const local = path.join(root, '.claude', 'skills', 'nadoconti');
fs.rmSync(local, { recursive: true, force: true });
fs.cpSync(path.join(root, 'skills', 'nadoconti'), local, { recursive: true });
console.log(`복사했어요: ${path.relative(root, local)}`);

// 설치용 zip: 안에 nadoconti/ 폴더가 들어가게 묶는다
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });
const zip = path.join(dist, 'nadoconti-skill.zip');
if (fs.existsSync(zip)) fs.unlinkSync(zip);
try {
  execFileSync('python', ['-m', 'zipfile', '-c', zip, 'nadoconti'], { cwd: path.join(root, 'skills') });
  console.log(`만들었어요: ${path.relative(root, zip)}`);
} catch (e) {
  console.log('zip을 만들지 못했어요 (python 이 필요해요). skills/nadoconti 폴더를 직접 압축해 주세요.');
}
