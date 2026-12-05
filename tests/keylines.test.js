// 핵심 대사 (2026-12-05 대표님 "핵심대사를 넣으면 반영해서 목차를 만드는 추천을 안내"):
// 시놉시스 아래 핵심 대사 칸 → [AI 목차](한 번에·10화씩 나눠 쓰기·다음 부)가 대사마다 터질 화를 잡아 '- 핵심 대사:' 줄. [AI 목차] 옆 추천 안내(닫으면 다시 안 뜸)
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const NadoMaster = require(path.join(ROOT, 'ndc-master.js'));
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost:8080/' });
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
const errs = []; w.addEventListener('error', e => errs.push(e.message));

const calls = [];
function reply(input) {
  calls.push(input);
  if (input.includes('먼저 큰 줄기만')) return '- 주제: 꿈\n- 1부 (1~12화): 시작 — 입사\n- 2부 (13~25화): 위기 — 연재 중단\n- 결말: 데뷔\n- 핵심 대사 7화: 그건 네 그림이 아니야.\n- 핵심 대사 24화: 이번엔 끝까지 그릴 거야.';
  const m = /(\d+)화부터 (\d+)화까지/.exec(input);
  const a = m ? +m[1] : 1, b = m ? +m[2] : (+(/전체 (\d+)화/.exec(input) || [0, 5])[1]);
  const out = [];
  for (let i = a; i <= b; i++) {
    if (i === 1) out.push('## 1부 시작', '입사한다', '');
    out.push(`### ${i}화 제목${i}`, `- 요약: 요약${i}`, `- 끝 훅: 훅${i}`);
    if (i === 7 && input.includes('그건 네 그림이 아니야')) out.push('- 핵심 대사: 그건 네 그림이 아니야.');
    if (i === 24 && input.includes('이번엔 끝까지')) out.push('- 핵심 대사: 이번엔 끝까지 그릴 거야.');
    if (i === 4 && !m && input.includes('이번엔 끝까지')) out.push('- 핵심 대사: 이번엔 끝까지 그릴 거야.');
    out.push('');
  }
  return out.join('\n');
}

(async () => {
  await wait(200);
  w.__autoAsk = true;
  w.nadoDesktop = { ...(w.nadoDesktop || {}), sample: async ({ input }) => ({ text: reply(input) }), cancelSample: () => { } };
  run(`sampleFn = deskSample; document.body.classList.add('has-claude'); localStorage.removeItem('nadoboard-ai-speed'); prefs.keyHintOff = false; setting.synopsis = '웹툰 작가를 꿈꾸는 민수의 이야기'; doc.title = '꿈';`);
  run(`openSyn(false); synMode = 'tree'`);

  // 1. 칸과 안내
  const ta = $('#syn-keylines');
  ok(ta && ta.dataset.tip.startsWith('핵심 대사\n') && ta.placeholder.includes('예)'), '시놉시스 아래 핵심 대사 칸 (말풍선·예시)');
  const hint = $('#key-hint');
  ok(!hint.hidden && $('#key-hint-t').textContent.startsWith('추천:') && hint.compareDocumentPosition($('#b-ai-outline')) & w.Node.DOCUMENT_POSITION_FOLLOWING, '[AI 목차] 바로 위에 추천 안내 (비어 있을 때)');
  ok(['#b-key-hint-go', '#b-key-hint-x'].every(s => $(s).dataset.tip), '안내 버튼 말풍선');
  $('#b-key-hint-x').click();
  ok(hint.hidden && run('prefs.keyHintOff') === true, '[닫기] 하면 다시 안 뜸 (설정에 기억)');
  ta.value = '그건 네 그림이 아니야. (중반, 서연이 민수에게)\n- 이번엔 끝까지 그릴 거야.\n\n'; ta.dispatchEvent(new w.Event('input'));
  ok(!hint.hidden && /핵심 대사 2개/.test($('#key-hint-t').textContent) && $('#b-key-hint-x').hidden, '적으면 닫았어도 "핵심 대사 2개를 넣어요" 안내');
  // 저장 글
  const txt = run('serializeSetting()');
  ok(txt.includes('## 핵심 대사\n- 그건 네 그림이 아니야. (중반, 서연이 민수에게)\n- 이번엔 끝까지 그릴 거야.'), '작품설정.md: ## 핵심 대사, 줄마다 하나');
  ok(run(`parseSetting(serializeSetting()).setting.keyLines`) === '그건 네 그림이 아니야. (중반, 서연이 민수에게)\n이번엔 끝까지 그릴 거야.', '다시 읽어도 같음');
  ok(run(`parseSetting('## Key lines\\n- Hi there\\n').setting.keyLines`) === 'Hi there', '영어 ## Key lines 도 읽음');

  // 2. 10화 이하 한 번에
  w.document.querySelectorAll('#syn-kind .chip')[1].click(); // 완결형
  $('#syn-eps').value = '5'; $('#syn-eps').dispatchEvent(new w.Event('input'));
  run(`outlineText = ''`);
  $('#b-ai-outline').click(); await wait(300);
  const q1 = calls[0];
  ok(q1.includes('## 핵심 대사') && q1.includes('- 이번엔 끝까지 그릴 거야.') && q1.includes("'- 핵심 대사: (대사 그대로)'") && q1.includes('- 핵심 대사: (핵심 대사를 넣은 화만)'), '한 번에: 규칙·형식 줄·대사 목록');
  const eps1 = run(`JSON.stringify(keyLinesPlaced())`);
  ok(eps1 === JSON.stringify([{ order: 4, line: '이번엔 끝까지 그릴 거야.' }]) && /핵심 대사 1\/2개를 넣었어요 \(4화\)/.test($('#syn-ai').textContent), '목차에 \'- 핵심 대사:\' 줄, 끝 알림에 몇 화 (' + $('#syn-ai').textContent + ')');

  // 3. 10화씩 나눠 쓰기 (25화 완결)
  calls.length = 0; $('#syn-eps').value = '25'; $('#syn-eps').dispatchEvent(new w.Event('input'));
  run(`outlineText = ''`);
  $('#b-ai-outline').click(); await wait(500);
  ok(calls[0].includes('먼저 큰 줄기만') && calls[0].includes('핵심 대사 N화') && calls[0].includes('## 핵심 대사'), '큰 줄기: 대사마다 몇 화쯤 한 줄');
  ok(calls[1].includes('## 핵심 대사 (작가가 꼭 넣고 싶은 대사)') && calls[1].includes('핵심 대사 24화'), '조각: 고정 머리에 대사, 큰 줄기에 배치');
  ok(calls[2].includes('## 이미 넣은 핵심 대사') && calls[2].includes('- 7화: 그건 네 그림이 아니야.'), '다음 조각: 이미 넣은 대사는 다시 넣지 않게');
  ok(calls[3].includes('아직 안 넣은 핵심 대사도 이번에 모두 넣는다'), '마지막 조각: 남은 대사 모두');
  ok(run(`keyLinesPlaced().map(x => x.order).join()`) === '7,24' && /핵심 대사 2\/2개를 넣었어요 \(7화·24화\)/.test($('#syn-ai').textContent), '25화 목차에 7화·24화 (' + $('#syn-ai').textContent + ')');
  const head = s => s.slice(0, s.indexOf('## 큰 줄기'));
  ok(head(calls[1]) === head(calls[2]), '고정 머리는 조각마다 같은 글 (캐시)');

  // 4. 다음 부: 아직 안 넣은 대사만
  run(`outlineText = stripFrontMatter(NadoMaster.serialize(NadoMaster.parse('## 1부\\n### 1화 a\\n- 요약: s\\n- 핵심 대사: 그건 네 그림이 아니야.\\n'), { lang: 'ko' }))`);
  run(`setting.keyLines += '\\n셋째 대사'`);
  const np = run(`buildNextPartPrompt(5, '').prompt`);
  ok(np.includes('아직 안 넣은 것') && np.includes('- 이번엔 끝까지 그릴 거야.') && np.includes('- 셋째 대사') && !/^- 그건 네 그림이 아니야/m.test(np.split('## 핵심 대사')[1] || ''), '다음 부: 이미 넣은 대사는 빼고 남은 것만');

  // 5. 화 펼치기(대본·소설 쓰기)에 그 화의 핵심 대사
  const brief = NadoMaster.episodeBrief('## 1부\n### 1화 a\n- 요약: s\n- 끝 훅: h\n- 핵심 대사: 이번엔 끝까지 그릴 거야.\n', 1);
  ok(brief.includes('- 이 화의 핵심 대사 (이 대사 그대로, 가장 크게 터지는 장면에 꼭 넣는다): 이번엔 끝까지 그릴 거야.'), '화 하나 펼칠 때 그 화의 핵심 대사');
  const en = NadoMaster.parse('## Part 1\n### 1 · a\n- Summary: s\n- Key line: Not your drawing.\n');
  ok(en.parts[0].eps[0].line === 'Not your drawing.' && NadoMaster.serialize(en, { lang: 'en' }).includes('- Hook:') === false && NadoMaster.serialize(en, { lang: 'en' }).includes('- Key line: Not your drawing.'), '영어 마스터 - Key line: 읽고 쓰기');
  ok(NadoMaster.serialize(NadoMaster.parse('### 1화 a\n- 요약: s\n- 끝 훅: h\n- 핵심 대사: 대사\n- 때: 3년 전\n')).includes('- 끝 훅: h\n- 핵심 대사: 대사\n- 때: 3년 전'), '마스터 줄 순서: 요약 → 끝 훅 → 핵심 대사 → 때');

  // 6. 소설·영상 작품도 같은 요청
  for (const med of ['novel', 'anime']) {
    run(`setting.medium = '${med}'`);
    ok(run(`buildOutlinePrompt(chosenStructure(), [], 8, false)`).includes('## 핵심 대사'), med + ' 작품 목차 요청에도 핵심 대사');
  }
  run(`setting.medium = ''`);

  ok(['syn.keyLines', 'tip.syn.keyLines', 'keyHint', 'keyHint.on', 'btn.keyHintGo', 'btn.keyHintX', 'key.placed', 'key.placedNone'].every(k => run(`!!I18N.en['${k}'] && !!I18N.ko['${k}']`)), '한국어·영어 문구 짝');
  ok(!errs.length, '스크립트 오류 없음 ' + errs.join(' | '));
  process.exit();
})();
