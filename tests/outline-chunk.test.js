// 긴 목차는 10화씩 나눠 부른다 (2026-12-04 대표님 "50화를 5번 쪼개서 값을 토하면 안되나?")
// 큰 줄기 → 1~10화 → 11~20화 …, 매번 고정 머리 + 큰 줄기 + 바로 앞 3화·안 거둔 복선만. 실패하면 거기까지 두고 [AI 목차 이어서 쓰기]
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/' });
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
const errs = []; w.addEventListener('error', e => errs.push(e.message));

// 가짜 AI: 큰 줄기 / 조각(이번에 쓸 화 a~b)
const calls = []; let failAt = 0, gate = null;
function reply(input) {
  calls.push(input);
  if (input.includes('먼저 큰 줄기만')) return input.includes('연재 첫 부') ? '- 주제: 꿈\n- 주인공 목표: 데뷔\n- 떡밥 후보: 옛 원고\n- 첫 부 (1~15화): 신인상까지' : '- 주제: 꿈\n- 1부 (1~12화): 시작 — 입사\n- 2부 (13~25화): 위기 — 연재 중단\n- 결말: 데뷔';
  const m = /(\d+)화부터 (\d+)화까지/.exec(input);
  if (!m) return '';
  const a = +m[1], b = +m[2];
  if (failAt && a === failAt) return '';
  const out = [];
  for (let i = a; i <= b; i++) {
    if (i === 1) out.push('## 1부 시작', '입사한다', '');
    if (i === 13) out.push('## 2부 위기', '연재가 멈춘다', '');
    out.push(`### ${i}화 제목${i}`, `- 요약: 요약${i}`, `- 끝 훅: 훅${i}`, '');
  }
  if (a === 1) out.push('## 복선', `- 옛 원고 (심는 곳: 2화 → 거둘 곳: 24화)`);
  return out.join('\n');
}

(async () => {
  await wait(200);
  w.__autoAsk = true;
  // 1. 내 Claude(데스크톱) 길
  w.nadoDesktop = { ...(w.nadoDesktop || {}), sample: async ({ input }) => { if (gate) await gate; return { text: reply(input) }; }, cancelSample: () => { } };
  run(`sampleFn = deskSample; document.body.classList.add('has-claude'); localStorage.removeItem('nadoboard-ai-speed'); setting.synopsis = '웹툰 작가를 꿈꾸는 민수의 이야기'; doc.title = '꿈';`);
  run(`openSyn(false); synMode = 'tree'`);
  w.document.querySelectorAll('#syn-kind .chip')[1].click(); // 완결형
  $('#syn-eps').value = '25'; $('#syn-eps').dispatchEvent(new w.Event('input'));
  run(`outlineText = ''`);
  let release; gate = new Promise(r => { release = r; });
  $('#b-ai-outline').click(); await wait(60); run('aiTick()');
  const job = $('#ai-jobs .ai-job-t')?.textContent || '';
  ok(/^목차 0\/25화$/.test(job.trim()), '진행 줄 이름: ' + job);
  ok(/진행 중 · 약 \d+(초|분) 남음/.test($('#ai-jobs .ai-job-s')?.textContent || ''), '남은 시간(전체 조각 기준): ' + ($('#ai-jobs .ai-job-s')?.textContent || ''));
  gate = null; release(); await wait(300);
  ok(calls.length === 4 && calls[0].includes('먼저 큰 줄기만') && /1화부터 10화까지/.test(calls[1]) && /11화부터 20화까지/.test(calls[2]) && /21화부터 25화까지/.test(calls[3]), '25화 = 큰 줄기 1번 + 10·10·5화 3번');
  const eps = run(`NadoMaster.episodes(NadoMaster.parse(outlineText)).map(e => e.order).join()`);
  ok(eps === Array.from({ length: 25 }, (_, i) => i + 1).join(), '목차 칸에 1~25화가 빠짐없이');
  const m = run(`JSON.stringify((m => ({ dir: m.direction, parts: m.parts.map(p => p.title + ':' + p.eps.length), fs: m.foreshadow, serial: m.serial }))(NadoMaster.parse(outlineText)))`);
  const mm = JSON.parse(m);
  ok(mm.dir.includes('결말: 데뷔') && !mm.serial && mm.parts.join() === '1부 시작:12,2부 위기:13' && mm.fs.length === 1, '큰 줄기 = ## 큰 방향, 부 머리줄 없는 화는 앞 부에 (1부 12화·2부 13화), 복선 유지');
  const c2 = calls[2];
  ok(c2.includes('## 큰 줄기') && c2.includes('결말: 데뷔') && c2.includes('10화 제목10') && c2.includes('8화') && !c2.includes('요약1\n') && !c2.includes('제목1:') && c2.includes('옛 원고'), '조각 요청: 큰 줄기 + 바로 앞 3화 + 안 거둔 복선만 (앞 목차 전체 X)');
  const head = s => s.slice(0, s.indexOf('## 큰 줄기'));
  ok(head(calls[1]) === head(calls[2]) && head(calls[2]) === head(calls[3]) && head(calls[1]).length > 200, '고정 머리(규칙·장르·캐릭터·시놉시스)는 매번 같은 글로 맨 앞 (캐시)');
  ok(calls[3].includes('마지막 조각이다(25화 완결)'), '마지막 조각은 결말까지');
  ok(run(`aiSpeeds().claude`) != null && $('#b-ai-outline-cont').hidden, '내 Claude 속도 기록, 다 쓰면 [이어서] 버튼 없음');
  ok(/25화를 4번에 나눠/.test($('#syn-ai').textContent), '끝 알림: ' + $('#syn-ai').textContent);

  // 2. 조각 하나가 실패하면 거기까지 두고 가운데 창 [AI 목차 이어서 쓰기] (나도 AI 길)
  calls.length = 0; failAt = 11;
  run(`nado.api = 'https://api.test'; nado.token = 'tk'; sampleFn = nadoServerSample;`);
  w.fetch = async (url, o) => { const b = JSON.parse(o.body || '{}'); const text = reply(b.input || ''); return { ok: true, status: 200, json: async () => ({ text, credits: 100 }) }; };
  run(`outlineText = ''`);
  $('#b-ai-outline').click(); await wait(400);
  ok(run(`NadoMaster.episodes(NadoMaster.parse(outlineText)).length`) === 10, '11화 조각이 빈 답 → 1~10화는 그대로');
  const prob = $('#prob-dlg');
  const contBtn = prob && [...prob.querySelectorAll('button')].find(b => b.textContent === 'AI 목차 이어서 쓰기');
  ok(prob?.open && /10화까지 썼어요/.test(prob.textContent) && contBtn, '가운데 창: 10화까지 썼다 + [AI 목차 이어서 쓰기]');
  ok(!$('#b-ai-outline-cont').hidden && $('#b-ai-outline-cont').dataset.tip.startsWith('AI 목차 이어서 쓰기\n'), '목차 칸 위에도 [AI 목차 이어서 쓰기] (말풍선)');
  failAt = 0; calls.length = 0;
  contBtn.click(); await wait(400);
  ok(!calls.some(c => c.includes('먼저 큰 줄기만')) && /11화부터 20화까지/.test(calls[0]) && calls.length === 2, '이어서: 큰 줄기는 다시 받지 않고 11화부터');
  ok(run(`NadoMaster.episodes(NadoMaster.parse(outlineText)).length`) === 25 && $('#b-ai-outline-cont').hidden, '이어서 다 씀 (25화), 버튼 사라짐');
  ok(run(`aiSpeeds().nado`) != null, '나도 AI 속도도 따로 기록');

  // 3. 연재형 첫 부 15화도 나눠서 (큰 방향 · 연재 중)
  calls.length = 0;
  w.document.querySelectorAll('#syn-kind .chip')[0].click();
  $('#syn-eps').value = '15'; $('#syn-eps').dispatchEvent(new w.Event('input'));
  run(`outlineText = ''`);
  $('#b-ai-outline').click(); await wait(400);
  const ms = JSON.parse(run(`JSON.stringify((m => ({ serial: m.serial, dir: m.direction, n: NadoMaster.episodes(m).length }))(NadoMaster.parse(outlineText)))`));
  ok(ms.serial && ms.dir.includes('주인공 목표') && ms.n === 15 && calls.length === 3 && calls[2].includes('첫 부(1~15화)의 끝이다'), '연재형 15화: 큰 방향 + 10·5화, 마지막은 다음 부 훅');
  // 4. 10화 이하는 지금처럼 한 번에
  calls.length = 0; $('#syn-eps').value = '8'; $('#syn-eps').dispatchEvent(new w.Event('input'));
  run(`outlineText = ''`);
  $('#b-ai-outline').click(); for (let i = 0; i < 40 && !calls.length; i++) await wait(50); await wait(100); // 여러 시험을 함께 돌려 느릴 때도 (2026-12-05 점검: 병렬에서 가끔 실패)
  ok(calls.length === 1 && !calls[0].includes('먼저 큰 줄기만') && !calls[0].includes('## 이번에 쓸 화'), '10화 이하는 한 번에 (예전 요청)');

  ok(run(`!!I18N.en['btn.aiOutlineCont'] && !!I18N.en['tree.chunk.fail'] && !!I18N.en['ai.size.outlineAt']`), '영어 문구 짝');
  ok(!errs.length, '스크립트 오류 없음 ' + errs.join(' | '));
  process.exit();
})();
