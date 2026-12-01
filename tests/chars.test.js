// 새 방향 2·4: 시놉시스 → 등장인물 → 캐릭터 카드(이름·역할·외모·말투), 캐릭터마다 그림체·작화 분위기
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, 'nadoboard.html'), 'utf8');
const ok = (c, m) => { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); if (!c) process.exitCode = 1; };
const wait = (ms = 40) => new Promise(r => setTimeout(r, ms));
const ANSWER = '```\n### 민수\n- 역할: 주인공\n- 외모: 20대 남성, 짧은 검은 머리, 둥근 안경\n- 말투: 소심하지만 끈기 있음\n\n### 지연\n- 역할: 조력자\n- 외모: 20대 여성, 긴 갈색 머리\n- 말투: 밝고 빠름\n```';
const calls = [];
const dom = new JSDOM(html, {
  runScripts: 'dangerously', pretendToBeVisual: true, url: 'https://claude.ai/',
  beforeParse(w) {
    const sample = async (input, opts) => { calls.push({ input, opts }); return { text: ANSWER, truncated: false }; };
    sample.limits = async () => ({ images: null });
    w.claude = { use: async n => (n === 'sample' ? sample : null) };
  },
});
const w = dom.window, $ = s => w.document.querySelector(s), run = s => w.eval(s);
w.Element.prototype.scrollIntoView = () => { };
w.URL.createObjectURL = () => 'blob:x';
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; };

(async () => {
  await wait(250);
  $('#b-syn').click();
  const b = $('#b-ai-chars');
  ok(b && b.textContent === '🧑 AI 등장인물 뽑기' && b.dataset.tip.startsWith('AI 등장인물 뽑기\n') && $('#b-chars-prompt').dataset.tip, '시놉시스 창에 [🧑 등장인물 뽑기]·[등장인물 요청 복사], 말풍선');
  b.click(); await wait();
  ok(!calls.length && $('#toast').textContent.length > 0, '시놉시스가 비면 묻지 않고 안내');
  run(`setting.synopsis = '회사원 민수가 밤마다 웹툰을 그린다. 친구 지연이 돕는다.'; setting.medium = 'anime'; synGenres = ['drama']; synAudience = 'seinen';`);
  run(`setting.characters = [Object.assign(newChar('민수'), { look: '이미 쓴 외모' })]`);
  b.click(); await wait(80);
  const req = calls[0].input;
  ok(req.includes('## 시놉시스\n회사원 민수가') && req.includes('매체: 애니메이션 / 장르: 드라마·감성 / 독자층: 청년') && req.length < 600, '요청: 시놉시스·매체·장르·독자층만 (짧게)');
  ok(run('setting.characters.map(c => c.name).join()') === '민수,지연' && run('setting.characters[0].look') === '이미 쓴 외모' && run('setting.characters[0].role') === '주인공' && run('setting.characters[1].voice') === '밝고 빠름', '카드 생성: 새 인물은 추가, 있는 인물은 빈 칸만 채움 (코드 블록 표시도 걸러냄)');
  ok($('#toast').textContent === '캐릭터 2명을 넣었어요 (새로 1명)' && !$('#setting').hidden, '알림, 작품 설정이 열림');

  // 카드: 역할, 그림체·작화 분위기
  const card = $('#s-chars .char:nth-child(2)');
  const inputs = [...card.querySelectorAll('input.txt')];
  ok(inputs.some(i => i.value === '조력자' && i.placeholder.startsWith('역할')) && inputs.some(i => i.placeholder.startsWith('이 캐릭터의 그림체')), '카드에 역할·그림체 칸');
  const art = inputs.find(i => i.placeholder.startsWith('이 캐릭터의 그림체'));
  art.value = '부드러운 수채, 따뜻한 색'; art.dispatchEvent(new w.Event('input'));
  ok(run('setting.characters[1].art') === '부드러운 수채, 따뜻한 색', '그림체 칸에 쓰면 저장');
  const pick = card.querySelector('.char-art button');
  ok(pick && !pick.classList.contains('need-refs') && pick.dataset.tip.startsWith('레퍼런스에서 고르기\n'), '그림체 칸 옆 📚 (기본 그림체 견본이 있어 늘 보임)');
  const st = run('serializeSetting()');
  ok(st.includes('### 지연\n- 역할: 조력자\n- 외모: 20대 여성, 긴 갈색 머리\n- 말투: 밝고 빠름\n- 그림체: 부드러운 수채, 따뜻한 색'), '작품설정.md: 역할·외모·말투·그림체 한 줄씩');
  ok(run(`JSON.stringify(parseSetting(serializeSetting()).setting.characters.map(c => [c.role, c.art]))`) === JSON.stringify([['주인공', ''], ['조력자', '부드러운 수채, 따뜻한 색']]), '다시 읽음');
  ok(run(`parseSetting('## Characters\\n\\n### Mina\\n- Role: hero\\n- Art: flat colors\\n').setting.characters[0].art`) === 'flat colors', '영어 Role·Art도 읽음');
  run(`doc.scenes[0].cuts[0].scene = '지연이 웃는다'`);
  ok(run('buildCutPrompt(doc.scenes[0].cuts[0], [])').includes('- 지연: 20대 여성, 긴 갈색 머리 / 그림체 부드러운 수채, 따뜻한 색'), '컷 프롬프트에 그 인물의 그림체도');

  // Claude 밖: 붙여넣은 답에서 캐릭터
  run(`setting.characters = []`);
  $('#syn-paste').value = '### 하나\n- 역할: 악역\n- 외모: 은발';
  $('#b-import').click(); await wait();
  ok(run('setting.characters.length') === 1 && run('setting.characters[0].role') === '악역' && $('#syn-paste').value === '', '붙여넣은 답이 캐릭터면 카드로 가져옴');
  const ko = Object.keys(run('I18N.ko')), en = Object.keys(run('I18N.en'));
  ok(ko.length === en.length && ko.every(k => en.includes(k)), `번역 짝 (ko ${ko.length}, en ${en.length})`);
})().catch(e => { console.log('FAIL 실행 오류 ' + (e.stack || e)); process.exitCode = 1; });
