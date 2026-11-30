// 연령 등급: 작품설정 머리말 rating(작품), 작품에 하나뿐, 나도 AI 요청에 등급
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const calls = [];
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'http://localhost/',
  beforeParse(w) {
    w.Blob = globalThis.Blob;
    w.fetch = async (url, o = {}) => {
      const p = url.replace(/^https?:\/\/[^/]+/, ''), body = o.body ? JSON.parse(o.body) : null;
      calls.push({ p, body });
      const res = (st, j) => ({ ok: st < 400, status: st, json: async () => j, blob: async () => new Blob(['img'], { type: 'image/png' }) });
      if (p === '/v1/ai/image') return body.prompt.includes('거절') ? res(422, { error: 'rejected_policy' }) : res(200, { assetId: 'a9', cost: 7, credits: 93 });
      return res(200, {});
    };
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.URL.createObjectURL = () => 'blob:x';
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };
(async () => {
  await wait(200);
  const ss = $('#s-rating');
  ok(ss && !$('#m-rating') && ss.dataset.tipKey === 'tip.rating' && run(`t('tip.rating')`).startsWith('작품 연령 등급\n') && run(`t('tip.rating')`).includes('작품 전체가 19세'), '작품 연령 등급 칸 하나 (회차 등급 없음), 말풍선');
  ok([...ss.options].map(o => o.textContent).join('|') === '전체 이용가|12세 이용가|15세 이용가|19세 (청소년 이용불가)', '4단계 (웹툰자율규제위원회)');
  ok(!run('serializeSetting()').includes('rating:') && !run('serialize()').includes('rating:'), '고르지 않으면 쓰지 않음 (토큰 최소)');
  ss.value = '15'; ss.dispatchEvent(new w.Event('change'));
  ok(run('serializeSetting()').includes('\nrating: 15\n') && !run('serialize()').includes('rating:') && $('#toast').textContent.includes('15세판은 별도 작품'), '작품설정 머리말에만, 작품 전체 등급 안내');
  ss.value = '19'; ss.dispatchEvent(new w.Event('change'));
  ok(!$('#rating-note').hidden && $('#toast').textContent.includes('15세 수준까지만'), '19세: 나도 AI 15세 상한 안내');
  run(`setting = parseSetting('---\\nformat: ndc-setting\\ntitle: x\\n등급: 15세\\n---\\n').setting; doc = parseNdc('---\\nformat: ndc\\ntitle: x\\nrating: 19\\n---\\n## 1\\n### #1-1\\n')`);
  ok(run('setting.rating') === '15' && run('workRating()') === '15' && !run('serialize()').includes('rating:'), '"등급: 15세"도 읽음, 화 파일의 rating 은 쓰지 않음');
  ok(run(`normRating('전체')`) === 'all' && run(`normRating('19+')`) === '19' && run(`normRating('18')`) === '', '값 정리 (없는 등급은 버림)');
  // 나도 AI 요청에 등급, 정책 거절 안내
  run(`setting.rating = '19'; setting.characters = [newChar('민수')]; nado.token = 'tok'; nado.credits = 100; ask = async () => true;`);
  await run('makeCharImage(setting.characters[0], document.createElement("div"), document.createElement("button"))'); await wait();
  ok(calls.find(c => c.p === '/v1/ai/image').body.rating === '19', '나도 AI 그림 요청에 작품 등급 (기록용)');
  ok(run(`aiErrMsg('rejected_policy')`).includes('크레딧은 빠지지 않았어요') && run(`aiErrMsg('suspended')`).includes('잠시 멈췄어요'), '정책 거절·일시 정지 안내');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
