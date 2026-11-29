/* 나도 홈페이지: 번역 사전(한국어가 원본, 영어는 그 번역) + 사용법 말풍선 */
const I18N = {
  ko: {
    'title': '나도 · 누구나 할 수 있다',
    'logo.sub': '누구나 할 수 있다',
    'nav.why': '철학', 'nav.tools': '첫 도구', 'nav.ai': 'AI와 함께', 'nav.start': '시작하기',
    'btn.prefs': '설정',
    'prefs.h': '설정',
    'prefs.tips': '사용법 말풍선 보이기',
    'prefs.tips.desc': '버튼과 메뉴에 마우스를 올리면 이름과 사용법을 보여 줍니다. 익숙해지면 끄세요.',
    'prefs.lang': '화면 언어',

    'tip.logo': '나도\n맨 위로 갑니다.',
    'tip.nav.why': '철학\n"나도"가 지향하는 것을 봅니다.',
    'tip.nav.tools': '첫 도구\n나도보드와 나도콘티(.ndc)를 소개합니다.',
    'tip.nav.ai': 'AI와 함께\nClaude가 무엇을 도와주는지 봅니다.',
    'tip.nav.start': '시작하기\n써 보는 방법과 GitHub·규격 링크로 갑니다.',
    'tip.lang': '언어 바꾸기\n누르면 한국어와 English가 번갈아 바뀝니다. 고른 언어는 기억합니다.',
    'tip.prefs': '설정\n사용법 말풍선을 켜고 끄거나 화면 언어를 바꿉니다.',
    'tip.prefs.tips': '사용법 말풍선 보이기\n끄면 이 말풍선이 더 이상 뜨지 않습니다. 설정에서 언제든 다시 켤 수 있습니다.',
    'tip.lang.ko': '한국어\n화면을 한국어로 봅니다. 한국어가 원본입니다.',
    'tip.lang.en': 'English\n화면을 영어로 봅니다. 영어판은 한국어의 번역입니다.',
    'tip.hero.cta1': '첫 도구 보기\n아래의 나도보드·나도콘티 소개로 내려갑니다.',
    'tip.github': 'GitHub 저장소\n편집기, 형식 규격, Claude 스킬, 예시 작품이 모두 공개되어 있습니다. 새 탭에서 열립니다.',
    'tip.spec': '나도콘티 형식 규격\n.ndc 파일을 어떻게 쓰는지 정한 규칙입니다. 새 탭에서 열립니다.',
    'tip.editor': '나도보드 편집기\n파일 하나짜리 편집기입니다. 내려받아 크롬(또는 엣지)으로 엽니다. 새 탭에서 열립니다.',
    'tip.skill': '나도콘티 스킬\n설치하면 사용자 자신의 Claude가 나도콘티를 읽고 씁니다. 새 탭에서 열립니다.',

    'hero.kicker': '"나도" 프로젝트',
    'hero.h': '나도 할 수 있다.<br><em>누구나 할 수 있다.</em>',
    'hero.lead': '디자인이든 코딩이든, 누구나 만들 수 있는 세상을 지향합니다. 그 첫 번째 도구로 웹툰부터 시작합니다.',
    'hero.cta1': '첫 도구 보기',
    'hero.cta2': 'GitHub에서 보기',

    'why.h': '사람은 화면에서, AI는 텍스트에서',
    'why.1.h': '사람에게는 직관적인 화면',
    'why.1.p': '사람은 화이트보드처럼 생긴 표에서 씁니다. 과정과 결과가 예측 가능하기만 하면 됩니다.',
    'why.2.h': 'AI에게는 순수 텍스트',
    'why.2.p': '저장되는 파일은 AI가 그대로 읽는 순수 텍스트(마크다운)입니다. 나도는 그 둘 사이의 간격을 없앱니다.',
    'why.3.h': '칸을 나누면 추측하지 않는다',
    'why.3.p': '머릿속 그림은 한 덩어리 말로 나오기 쉽습니다. 장면·연출 의도·대사·레퍼런스로 칸을 나누면 AI가 추측하지 않고 정확한 프롬프트를 만듭니다.',

    'tools.kicker': '첫 번째 도구',
    'tools.h': '나도보드 · 나도콘티',
    'tools.lead': '글작가에게는 그림을, 그림작가에게는 글을 AI가 도와주는 웹툰 제작 도구입니다.',
    'board.h': '나도보드',
    'board.p': '나도콘티를 화이트보드 표처럼 편집하는 웹 편집기. 글작가는 글을, 그림작가는 콘티 그림을 넣고, AI(Claude)가 그림 프롬프트와 얼개를 돕습니다.',
    'board.li1': '파일 하나, 설치 없이 크롬에서 열기',
    'board.li2': '표의 칸과 파일의 제목이 1:1. "파일 내용 보기"로 저장될 텍스트를 언제든 확인',
    'board.li3': '모든 버튼에 사용법 말풍선, 한국어 기반 + 영어판',
    'conti.h': '나도콘티 (.ndc)',
    'conti.p': '웹툰 대본·콘티를 위한 공개 텍스트 형식. 사람에게는 표처럼 읽히고, AI에게는 칸이 정확히 나뉜 대본으로 읽힙니다.',
    'conti.li1': '순수 마크다운. 메모장으로도 쓸 수 있고 어떤 AI에 붙여넣어도 바로 이해',
    'conti.li2': '그림은 파일 안에 넣지 않고 assets/ 폴더에 진짜 그림 파일로',
    'conti.li3': '목표: 영화 시나리오의 Fountain처럼, 웹툰 대본의 공개 표준',
    'sample.cap': '나도콘티 파일은 이렇게 생겼습니다 (씬 · 컷 · 칸)',

    'ai.kicker': 'AI(Claude)와 함께',
    'ai.h': '내 Claude가 옆에서 돕는다',
    'ai.lead': '시놉시스와 캐릭터 시트는 일반 AI로도 충분히 잘 만들 수 있습니다. 나도보드는 그 다음 단계인 컷 단위 대본부터 다룹니다.',
    'ai.1.h': '시놉시스로 얼개 만들기',
    'ai.1.p': '시놉시스만 넣어도 장르·구조 지식으로 나도콘티의 뼈대(목차·씬·컷)를 만듭니다. 나도의 가장 큰 기능 중 하나입니다.',
    'ai.2.h': '트리 방식: 목차부터 쪼개기',
    'ai.2.p': '큰 흐름(부)에서 화, 씬, 컷으로 쪼개 내려갑니다. 화를 펼칠 때 앞뒤 화의 요약과 관련 복선을 함께 넘겨 가지끼리 어긋나지 않게 합니다.',
    'ai.3.h': '토큰은 최소로',
    'ai.3.p': '같은 정보를 두 번 쓰지 않고, 빈 칸은 제목째 생략합니다. AI에게는 필요한 맥락만 보냅니다.',
    'ai.4.h': '사용자 자신의 Claude로',
    'ai.4.p': '개발자의 API 토큰이 아니라 내 Claude(구독)로 연동합니다. 스킬을 설치하면 내 Claude가 나도콘티 전문가가 됩니다.',
    'tree.0': '시놉시스',
    'tree.1': '1부 · 시작', 'tree.2': '2부 · …',
    'tree.3': '1화 · 빈 원고', 'tree.4': '씬 1 · 원룸', 'tree.5': '컷 #1-1',

    'road.h': '앞으로의 길',
    'road.1.h': '편집기', 'road.1.p': '화이트보드 표 편집, 레퍼런스·콘티 넣기, .ndc 저장·열기 (진행 중)',
    'road.2.h': 'AI 글 도우미', 'road.2.p': '시놉시스로 얼개 만들기, 트리 방식, 대사 다듬기 (진행 중)',
    'road.3.h': 'AI 그림 도우미', 'road.3.p': '컷을 그림 AI용 프롬프트와 레퍼런스 묶음으로, 그리고 이미지 생성',
    'road.4.h': '웹툰 출력', 'road.4.p': '세로 스크롤 웹툰 이미지로 내보내기',
    'road.5.h': '영상 확장', 'road.5.p': '같은 원고에서 애니매틱, 애니메이션, 영화까지',

    'start.h': '시작하기',
    'start.1': 'GitHub에서 <code>nadoboard.html</code>을 내려받아 크롬(또는 엣지)으로 엽니다.',
    'start.2': '[열기]에서 예시 작품 <code>samples/나도웹툰</code> 폴더를 고릅니다.',
    'start.3': '버튼에 마우스를 올리면 사용법이 보입니다.',
    'link.github': '편집기 · 규격 · 스킬 · 예시 작품',
    'link.spec': '나도콘티 형식 규격 v0.2',
    'link.editor': '나도보드 편집기 (파일 하나)',
    'link.skill': '내 Claude에 설치하는 나도콘티 스킬',

    'foot.maker': '나도콘티(.ndc) 형식과 나도보드 편집기는 대한민국의 Jihyun Kim이 만들었습니다. 2026년 11월 29일 처음 공개.',
    'foot.lic': '형식 규격과 문서: <a href="https://creativecommons.org/licenses/by/4.0/deed.ko" target="_blank" rel="noopener">CC BY 4.0</a> · 편집기와 도구 코드: MIT',
    'foot.motto': '나도 할 수 있다. 누구나 할 수 있다.',
  },
  en: {
    'title': 'Nado · Anyone Can',
    'logo.sub': 'Anyone can',
    'nav.why': 'Philosophy', 'nav.tools': 'First tool', 'nav.ai': 'With AI', 'nav.start': 'Get started',
    'btn.prefs': 'Settings',
    'prefs.h': 'Settings',
    'prefs.tips': 'Show usage tooltips',
    'prefs.tips.desc': 'Shows the name and how to use each button and menu when you hover over it. Turn it off once you are used to it.',
    'prefs.lang': 'Screen language',

    'tip.logo': 'Nado\nGo to the top.',
    'tip.nav.why': 'Philosophy\nSee what "Nado" aims for.',
    'tip.nav.tools': 'First tool\nIntroduces NadoBoard and NadoConti (.ndc).',
    'tip.nav.ai': 'With AI\nSee how Claude helps.',
    'tip.nav.start': 'Get started\nHow to try it, plus GitHub and spec links.',
    'tip.lang': 'Change language\nSwitches between 한국어 and English. Your choice is remembered.',
    'tip.prefs': 'Settings\nTurn usage tooltips on or off, or change the screen language.',
    'tip.prefs.tips': 'Show usage tooltips\nTurn off to stop these tooltips. You can turn them back on in Settings anytime.',
    'tip.lang.ko': '한국어\nView the page in Korean. Korean is the original.',
    'tip.lang.en': 'English\nView the page in English. The English version is a translation of the Korean.',
    'tip.hero.cta1': 'See the first tool\nScrolls down to NadoBoard and NadoConti.',
    'tip.github': 'GitHub repository\nThe editor, format spec, Claude skill and sample work are all open. Opens in a new tab.',
    'tip.spec': 'NadoConti format spec\nThe rules for writing .ndc files. Opens in a new tab.',
    'tip.editor': 'NadoBoard editor\nA single-file editor. Download it and open it in Chrome (or Edge). Opens in a new tab.',
    'tip.skill': 'NadoConti skill\nInstall it so your own Claude can read and write NadoConti. Opens in a new tab.',

    'hero.kicker': 'The "Nado" project',
    'hero.h': 'I can do it too.<br><em>Anyone can.</em>',
    'hero.lead': '"Nado" means "me too" in Korean. We aim for a world where anyone can make things, whether design or code. Our first tool starts with webtoons.',
    'hero.cta1': 'See the first tool',
    'hero.cta2': 'View on GitHub',

    'why.h': 'People on screens, AI in text',
    'why.1.h': 'An intuitive screen for people',
    'why.1.p': 'People write in a table that looks like a whiteboard. All it needs is a predictable process and result.',
    'why.2.h': 'Plain text for AI',
    'why.2.p': 'The saved file is plain text (Markdown) that AI reads as is. Nado closes the gap between the two.',
    'why.3.h': 'Separate sections, no guessing',
    'why.3.p': 'The picture in your head tends to come out as one lump of words. Split it into scene, intent, dialogue and references, and AI writes precise prompts without guessing.',

    'tools.kicker': 'The first tool',
    'tools.h': 'NadoBoard · NadoConti',
    'tools.lead': 'A webtoon tool where AI helps writers with art and artists with writing.',
    'board.h': 'NadoBoard',
    'board.p': 'A web editor that edits NadoConti like a whiteboard table. Writers add text, artists add rough conti sketches, and AI (Claude) helps with image prompts and outlines.',
    'board.li1': 'A single file. Open it in Chrome, nothing to install',
    'board.li2': 'Table cells map 1:1 to headings in the file. "View file text" always shows exactly what will be saved',
    'board.li3': 'Usage tooltips on every button, Korean first with an English version',
    'conti.h': 'NadoConti (.ndc)',
    'conti.p': 'An open text format for webtoon scripts and storyboards. People read it like a table; AI reads it as a script with clearly separated sections.',
    'conti.li1': 'Plain Markdown. Write it in Notepad, paste it into any AI and it just understands',
    'conti.li2': 'Images are not embedded; they are real image files in the assets/ folder',
    'conti.li3': 'Goal: an open standard for webtoon scripts, like Fountain for screenplays',
    'sample.cap': 'This is what a NadoConti file looks like (scene · cut · section)',

    'ai.kicker': 'With AI (Claude)',
    'ai.h': 'Your own Claude, right beside you',
    'ai.lead': 'General AI is already good at synopses and character sheets. NadoBoard starts at the next step: the cut-by-cut script.',
    'ai.1.h': 'Outline from a synopsis',
    'ai.1.p': 'Give it just a synopsis, and genre and structure knowledge builds a NadoConti skeleton (contents, scenes, cuts). One of Nado\'s biggest features.',
    'ai.2.h': 'Tree method: split from the contents down',
    'ai.2.p': 'Break the big flow (parts) down into episodes, scenes and cuts. When expanding an episode, the neighbouring summaries and related foreshadowing go along so branches never drift apart.',
    'ai.3.h': 'Minimal tokens',
    'ai.3.p': 'Never write the same information twice, and omit empty sections entirely. Send AI only the context it needs.',
    'ai.4.h': 'With your own Claude',
    'ai.4.p': 'It connects to your own Claude (subscription), not a developer\'s API token. Install the skill and your Claude becomes a NadoConti expert.',
    'tree.0': 'Synopsis',
    'tree.1': 'Part 1 · Start', 'tree.2': 'Part 2 · …',
    'tree.3': 'Ep. 1 · Blank page', 'tree.4': 'Scene 1 · Studio flat', 'tree.5': 'Cut #1-1',

    'road.h': 'The road ahead',
    'road.1.h': 'Editor', 'road.1.p': 'Whiteboard table editing, references and conti, saving and opening .ndc (in progress)',
    'road.2.h': 'AI writing helper', 'road.2.p': 'Outline from a synopsis, tree method, polishing dialogue (in progress)',
    'road.3.h': 'AI art helper', 'road.3.p': 'Turn cuts into image-AI prompts and reference bundles, then generate images',
    'road.4.h': 'Webtoon export', 'road.4.p': 'Export as vertical-scroll webtoon images',
    'road.5.h': 'Video', 'road.5.p': 'From the same script to animatics, animation and film',

    'start.h': 'Get started',
    'start.1': 'Download <code>nadoboard.html</code> from GitHub and open it in Chrome (or Edge).',
    'start.2': 'Choose [Open] and pick the sample folder <code>samples/나도웹툰</code>.',
    'start.3': 'Hover over any button to see how to use it. Switch the language to English in Settings.',
    'link.github': 'Editor · spec · skill · sample work',
    'link.spec': 'NadoConti format specification v0.2',
    'link.editor': 'NadoBoard editor (single file)',
    'link.skill': 'NadoConti skill for your own Claude',

    'foot.maker': 'The NadoConti (.ndc) format and the NadoBoard editor were created by Jihyun Kim of the Republic of Korea. First published on November 29, 2026.',
    'foot.lic': 'Format spec and documents: <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> · Editor and tool code: MIT',
    'foot.motto': 'I can do it too. Anyone can.',
  },
};

const $ = s => document.querySelector(s);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
const guessLang = () => (store.get('nado.lang') || ((navigator.language || 'ko').startsWith('ko') ? 'ko' : 'en'));
const prefs = { lang: guessLang() === 'en' ? 'en' : 'ko', tips: store.get('nado.tips') !== '0' };
const t = k => I18N[prefs.lang][k] ?? I18N.ko[k] ?? k;

function applyLang() {
  document.documentElement.lang = prefs.lang;
  document.title = t('title');
  document.querySelectorAll('[data-i18n]').forEach(e => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach(e => { e.innerHTML = t(e.dataset.i18nHtml); });
  document.querySelectorAll('[data-tip-key]').forEach(e => {
    e.dataset.tip = t(e.dataset.tipKey);
    if (!e.textContent.trim() || e.id === 'b-lang') e.setAttribute('aria-label', t(e.dataset.tipKey).split('\n')[0]);
  });
  $('#b-lang').textContent = prefs.lang === 'ko' ? 'English' : '한국어';
  document.querySelectorAll('[data-set-lang]').forEach(b => b.classList.toggle('on', b.dataset.setLang === prefs.lang));
}
function setLang(l) { prefs.lang = l; store.set('nado.lang', l); applyLang(); }

/* 설정 */
const panel = $('#prefs'), bPrefs = $('#b-prefs');
function togglePrefs(open = panel.hidden) { panel.hidden = !open; bPrefs.setAttribute('aria-expanded', String(open)); hideTip(); }
bPrefs.onclick = e => { e.stopPropagation(); togglePrefs(); };
document.addEventListener('click', e => { if (!panel.hidden && !panel.contains(e.target)) togglePrefs(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { hideTip(); if (!panel.hidden) { togglePrefs(false); bPrefs.focus(); } } });
$('#b-lang').onclick = () => setLang(prefs.lang === 'ko' ? 'en' : 'ko');
document.querySelectorAll('[data-set-lang]').forEach(b => { b.onclick = () => setLang(b.dataset.setLang); });
const pTips = $('#p-tips');
pTips.checked = prefs.tips;
pTips.onchange = () => { prefs.tips = pTips.checked; store.set('nado.tips', prefs.tips ? '1' : '0'); if (!prefs.tips) hideTip(); };

/* 말풍선 (철칙 1): 마우스를 올리거나 키보드로 이동하면 이름과 사용법 */
const tipEl = $('#tip');
let tipTarget = null, tipTimer = 0;
function showTip(target) {
  const text = target.dataset.tip;
  if (!prefs.tips || !text) return;
  const [head, ...rest] = text.split('\n');
  const b = document.createElement('b'); b.textContent = head;
  tipEl.replaceChildren(b, rest.join('\n'));
  tipEl.classList.add('show');
  const r = target.getBoundingClientRect(), tw = tipEl.offsetWidth, th = tipEl.offsetHeight;
  const x = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), innerWidth - tw - 8);
  let y = r.bottom + 8;
  if (y + th > innerHeight - 8) y = r.top - th - 8;
  tipEl.style.left = x + 'px'; tipEl.style.top = Math.max(8, y) + 'px';
}
function hideTip() { clearTimeout(tipTimer); tipTarget = null; tipEl.classList.remove('show'); }
function queueTip(target) { if (target === tipTarget) return; hideTip(); tipTarget = target; tipTimer = setTimeout(() => showTip(target), 350); }
document.addEventListener('mouseover', e => { const tg = e.target.closest?.('[data-tip]'); tg ? queueTip(tg) : hideTip(); });
document.addEventListener('focusin', e => { const tg = e.target.closest?.('[data-tip]'); tg ? queueTip(tg) : hideTip(); });
document.addEventListener('mousedown', hideTip);
document.addEventListener('touchstart', hideTip, { passive: true });
document.addEventListener('scroll', hideTip, true);

applyLang();
