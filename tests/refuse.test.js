// 거절 오류 창: 누가 막았는지(공급사·나도·Claude)·이유·크레딧·어떻게, '위 안내대로' 없음, 고쳐서 다시 거절 → 다음 길, 미리 알림, 멈춤 창
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
(async () => {
  const dom = new JSDOM(html, { runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/' });
  const w = dom.window, $ = s => w.document.querySelector(s), $$ = s => [...w.document.querySelectorAll(s)], run = s => w.eval(s);
  w.Element.prototype.scrollIntoView = () => { };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  await wait(200);
  const show = async o => { run(`showProblem('그림을 다시 만들지 못했어요', ${JSON.stringify(o)})`); await wait(); return { why: $('#prob-why').textContent, do: $('#prob-do').hidden ? '' : $('#prob-do').textContent, h: $('#prob-h').textContent, retry: !$('#prob-retry').hidden, set: !$('#prob-set').hidden }; };
  const close = () => $('#prob-close').click();
  // 1. 공급사 안전 필터 (서버 why)
  let p = await show({ code: 'refused', kind: 'image', info: { by: 'provider', provider: 'fal', reason: 'IMAGE_SAFETY', refund: 'refunded' } });
  ok(p.why.includes('그림 AI(fal)의 안전 필터가 막았어요') && p.why.includes('그림 안전 검사 (IMAGE_SAFETY)') && p.why.includes('크레딧은 돌려드렸어요') && !p.why.includes('Claude'), '공급사 필터: 누가(그림 AI fal)·이유 코드·크레딧 돌려받음, Claude 탓 아님');
  ok(p.do.includes('미성년 인물에 욕설') && p.do.includes('옷에 적힌 글자') && !p.do.includes('위 안내대로') && !p.retry && !p.set, '어떻게: 구체적으로, [다시 하기]·[설정 열기] 없음');
  close();
  // 2. 서버 why 가 없는 그림 거절도 Claude 탓으로 쓰지 않음
  p = await show({ code: 'refused', kind: 'image' }); ok(p.why.includes('그림 AI의 안전 필터가 막은 것 같아요') && !p.why.includes('Claude'), 'why 없어도 그림 거절은 그림 AI 필터로'); close();
  // 3. Claude 거절 · 나도 정책
  p = await show({ code: 'refused', kind: 'text', info: { by: 'claude', provider: 'anthropic', reason: 'REFUSAL', refund: 'refunded' } });
  ok(p.why.startsWith('Claude가 이 요청을 거절했어요.') && p.do.includes('순하게'), "by 'claude'일 때만 'Claude가 거절'"); close();
  p = await show({ code: 'rejected_policy', kind: 'image', info: { by: 'nado', reason: 'minor', refund: 'not_charged' } });
  ok(p.why.includes('나도 정책상 만들 수 없어요: 미성년 인물 + 성적 표현.') && p.why.includes('크레딧은 빠지지 않았어요'), '나도 정책: 이유를 사람 말로, 크레딧 안 빠짐'); close();
  p = await show({ code: 'refused', info: { by: 'provider', provider: 'fal', reason: 'WEIRD_CODE', refund: 'refunded' } });
  ok(p.why.includes('WEIRD_CODE'), '모르는 이유 코드는 그대로'); close();
  // 4. 멈춤: 설정 열기·다시 하기 없음, 풀리는 때
  p = await show({ code: 'suspended', info: { by: 'nado', reason: 'too_many_rejects', refund: 'not_charged', until: Date.UTC(2026, 11, 2, 11, 32), blocked: ['image', 'video'] } });
  ok(p.h === '그림·영상 만들기가 잠시 멈췄어요' && p.why.includes('3번 거절되어') && p.why.includes('에 다시 쓸 수 있어요') && p.do.includes('글 AI') && !p.set && !p.retry, '멈춤 창: 제목·왜·언제·되는 것, [설정 열기]·[다시 하기] 없음'); close();
  // 5. '위 안내대로'는 가리킬 글이 없으면 안 나옴
  p = await show({ why: '뭔가 안 됐어요' });
  ok(!p.do && $('#prob-do').hidden, "안내가 없으면 '어떻게 하면 되나요' 줄을 숨김 ('위 안내대로' 없음)"); close();
  ok(!/위 안내대로/.test(html.replace(/'prob\.do\.close': '[^']*'/, '')), "'위 안내대로' 문구를 쓰는 곳이 없음");
  // 6. 고쳐서 다시 거절 → 참고 그림 탓일 수 있음 + 다음 길 버튼
  run(`nado.token = 't'; nado.credits = 100; nado.api = 'http://x'; imgBlob = async () => new Blob([new Uint8Array([1])], { type: 'image/png' }); blobB64 = async () => 'AA=='`);
  run(`window.__calls = []; nadoFetch = async (p, o) => { window.__calls.push(o.body); throw { code: 'refused', info: { by: 'provider', provider: 'fal', reason: 'IMAGE_SAFETY', refund: 'refunded' } }; }`);
  run(`window.__ch = { ...newChar('강하루'), look: '10대 후반 여자, 가슴에 큰 영어 욕설 문구' }; setting.characters = [__ch]; __ch.sheets = [{ img: { src: 'blob:x', path: 'a.png' }, role: '', note: '' }]; renderSetting();`);
  run(`fbText.set(fbOwner({ kind: 'char', ch: __ch, arr: __ch.sheets, j: 0 }), "욕을 'FXCK OFF'로 바꾸자")`);
  let asked = ''; run(`window.__autoAsk = undefined; ask = async m => { window.__asked = m; return true; }`);
  await run(`regenImage({ kind: 'char', ch: __ch, arr: __ch.sheets, j: 0 }, true)`); await wait(60);
  asked = w.__asked || '';
  ok(asked.includes('미성년으로 보이는 인물에 욕설·노출') , '보내기 전 미리 알림: 미성년 + 욕설이면 막힐 수 있다고');
  ok($('#prob-dlg').open && $('#prob-why').textContent.includes('지금 그림을 참고로 함께 보내요') && $('#prob-why').textContent.includes('IMAGE_SAFETY'), '고쳐서 다시 거절: 참고 그림 탓일 수 있음을 한 줄로');
  const acts = $$('#prob-acts button');
  ok(acts.map(b => b.textContent).join('|') === 'AI로 참고 그림 없이 새로 만들기|외모 글 고치기' && acts.every(b => b.dataset.tip), '다음 길: [AI로 참고 그림 없이 새로 만들기] [외모 글 고치기] (말풍선)');
  acts[0].click(); await wait(80);
  const last = w.__calls[w.__calls.length - 1];
  ok(!$('#prob-dlg').open || $('#prob-acts button') ? w.__calls.length === 2 && !last.refs : false, '참고 그림 없이: refs 없이 다시 보냄');
  close();
  $$('#prob-acts button').find(b => b.textContent === '외모 글 고치기')?.click(); await wait(60);
  ok(run('curTab') === 'chars', '[외모 글 고치기] → 캐릭터 시트 탭');
  // 7. 번역 짝
  const re = /^(refuse\.|btn\.(regenNoRef|editLook|editScene)|tip\.(regenNoRef|editLook|editScene))/;
  const ko = Object.keys(run('I18N.ko')).filter(k => re.test(k)), en = Object.keys(run('I18N.en')).filter(k => re.test(k));
  ok(ko.length >= 30 && ko.join() === en.join(), `번역 짝 (${ko.length}개)`);
  setTimeout(() => process.exit(), 50);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
