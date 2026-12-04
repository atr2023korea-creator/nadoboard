// AI 진행 예상 = 이번 요청의 양 (2026-12-04 대표님): 화 수·컷 수·글자 수 → 나올 토큰 × 이 기기에서 잰 속도(나도 AI·내 Claude 따로) + 시작 지연
// 시작할 때 "목차 10화 · 예상 약 N분", 예상을 넘기면 "예상보다 오래 걸려요. 아직 쓰는 중이에요"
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

(async () => {
  await wait(200);
  run(`localStorage.removeItem('nadoboard-ai-speed')`);
  // 1. 속도 기본값: 나도 AI와 내 Claude가 따로
  const nd = run(`aiSpeed('nado')`), cl = run(`aiSpeed('claude')`);
  ok(nd.tps > 0 && cl.tps > 0 && nd.lag >= 0 && (nd.tps !== cl.tps || nd.lag !== cl.lag), `기본 속도: 나도 AI ${nd.tps}토큰/초+${nd.lag}ms, 내 Claude ${cl.tps}토큰/초+${cl.lag}ms`);
  // 2. 양이 많을수록 예상이 길다 (12화 > 3화), 예상 = 지연 + 토큰/속도
  const e12 = run(`aiSizeEst(300 + 12 * 350, 'nado')`), e3 = run(`aiSizeEst(300 + 3 * 350, 'nado')`);
  ok(e12 > e3 && e12 === Math.round(nd.lag + (300 + 12 * 350) / nd.tps * 1000), `요청 양으로 예상: 3화 ${Math.round(e3 / 1000)}초 < 12화 ${Math.round(e12 / 1000)}초`);
  ok(run(`fmtEst(180000)`) === '예상 약 3분' && run(`fmtEst(42000)`) === '예상 약 40초', '"예상 약 3분" / "예상 약 40초"');
  // 3. 잰 속도로 고침: 긴 답 → 속도, 짧은 답 → 시작 지연. 경로별 따로
  run(`aiSpeedRecord('nado', 4000, ${nd.lag} + 40000)`); // 100토큰/초
  const nd2 = run(`aiSpeed('nado')`);
  ok(nd2.tps > nd.tps && nd2.lag === nd.lag && run(`aiSpeed('claude').tps`) === cl.tps, `긴 답으로 나도 AI 속도만 고침 (${nd.tps} → ${nd2.tps}), 내 Claude는 그대로`);
  run(`aiSpeedRecord('claude', 50, 20000)`);
  ok(run(`aiSpeed('claude').lag`) > cl.lag && run(`aiSpeed('claude').tps`) === cl.tps, '짧은 답으로 내 Claude 시작 지연만 고침');
  ok(run(`aiSizeEst(4500, 'nado')`) < e12, '빨라진 기기는 같은 양도 예상이 짧아짐');
  ok(run(`aiTokOf('가나다라마바사아자차')`) === 8 && run(`aiTokOf('abcdefgh')`) === 2, '글 → 토큰 어림 (한글 0.8, 영문 4글자 1)');

  // 4. 실제 목차 요청: 미리보기 AI 작업 줄에 "목차 12화 · 예상 약 N분", 버튼 말풍선은 남은 시간
  run(`localStorage.removeItem('nadoboard-ai-speed')`);
  let release; const gate = new Promise(r => { release = r; });
  w.__sample = async () => { await gate; return { text: '## 1부\n### 1화 시작\n- 요약: 시작' }; };
  run(`sampleFn = (i, o) => window.__sample(i, o); document.body.classList.add('has-claude'); setting.synopsis = '민수의 이야기';`);
  $('#b-syn').click(); await wait(20);
  w.document.querySelectorAll('#syn-kind .chip')[1].click(); // 완결형
  $('#syn-eps').value = '10'; $('#syn-eps').dispatchEvent(new w.Event('input')); $('#syn-eps').dispatchEvent(new w.Event('change'));
  run(`outlineText = ''`);
  $('#b-ai-outline').click(); await wait(60); run('aiTick()');
  const want = run(`fmtEst(aiSizeEst(300 + 10 * 350, 'claude'))`);
  const t1 = $('#ai-jobs .ai-job-t')?.textContent || '';
  ok(t1.includes('목차 10화 · ' + want), `시작할 때 미리보기에 "${t1}"`);
  ok(/진행 중 · 약 \d+(초|분) 남음/.test($('#ai-jobs .ai-job-s')?.textContent || ''), '진행하면서 남은 시간: ' + ($('#ai-jobs .ai-job-s')?.textContent || ''));
  // 예상을 넘기면 90%에 멈춘 채 두지 않고 말로
  run(`for (const r of aiRuns) r.it0 -= r.est + 1000; aiTick();`);
  const s2 = $('#ai-jobs .ai-job-s')?.textContent || '';
  ok(s2.includes('예상보다 오래 걸려요. 아직 쓰는 중이에요'), '예상을 넘기면: ' + s2);
  release(); await wait(80);
  ok(run(`aiSpeeds().claude`) != null, '끝나면 이 기기의 내 Claude 속도를 기록');

  // 5. 영어
  ok(run(`I18N.en['ai.prog.over']`) && run(`I18N.en['ai.size.outline']`) && run(`I18N.en['ai.est.min']`), '영어 문구 짝');
  ok(!errs.length, '스크립트 오류 없음 ' + errs.join(' | '));
  process.exit();
})();
