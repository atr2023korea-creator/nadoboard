/* 나도보드 홈페이지: 번역 사전(한국어가 원본, 영어는 그 번역) + 사용법 말풍선 + 물방울 */
const I18N = {
  ko: {
    'title': '나도보드 · 누구나 작가가 될 수 있으니까',
    'brand': '나도보드',
    'nav.label': '주 메뉴',
    'nav.start': '창작의 시작', 'nav.why': '나도의 약속',
    'btn.prefs': '설정',
    'prefs.h': '설정',
    'prefs.tips': '사용법 말풍선 보이기',
    'prefs.tips.desc': '버튼과 메뉴에 마우스를 올리면 이름과 사용법을 보여 줍니다. 익숙해지면 끄세요.',
    'prefs.lang': '화면 언어',

    'tip.brand': '나도보드\n맨 위로 갑니다.',
    'tip.nav.start': '창작의 시작\n글에서, 그림에서 시작하는 방법으로 갑니다.',
    'tip.nav.why': '나도의 약속\n나도보드가 꿈꾸는 것으로 갑니다.',
    'tip.lang': '언어 바꾸기\n누르면 한국어와 English가 번갈아 바뀝니다. 고른 언어는 기억합니다.',
    'tip.prefs': '설정\n사용법 말풍선을 켜고 끄거나 화면 언어를 바꿉니다.',
    'tip.prefs.tips': '사용법 말풍선 보이기\n끄면 이 말풍선이 더 이상 뜨지 않습니다. 설정에서 언제든 다시 켤 수 있습니다.',
    'tip.lang.ko': '한국어\n화면을 한국어로 봅니다. 한국어가 원본입니다.',
    'tip.lang.en': 'English\n화면을 영어로 봅니다. 영어판은 한국어의 번역입니다.',
    'tip.cta': '내가 잘하는 것부터\n글에서 시작할지, 그림에서 시작할지 고르는 곳으로 내려갑니다.',
    'tip.motion': '물방울 멈추기 / 재생하기\n움직이는 물방울을 멈추거나 다시 움직입니다. 컴퓨터의 "애니메이션 줄이기"가 켜져 있으면 멈춘 채로 시작합니다.',
    'tip.github': 'GitHub 저장소\n편집기, 형식 규격, Claude 스킬, 예시 작품이 공개되어 있습니다. 새 탭에서 열립니다.',
    'tip.spec': '나도콘티 형식 규격\n.ndc 파일을 어떻게 쓰는지 정한 규칙입니다. 새 탭에서 열립니다.',

    'hero.h': '누구나<br><em>작가</em>가 될 수<br>있으니까.',
    'hero.p': '개발자인 저는 웹툰 작가가 되고 싶습니다. 그 마음에서 ‘나도’가 시작됐습니다. 당신에게도 오래 품어 온 이야기가 있다면, 꺼내 놓을 자리를 만들고 싶습니다.',
    'hero.cta': '내가 잘하는 것부터&nbsp; ↓',
    'scene.alt': '작은 초록 물방울들이 큰 물방울로 모여 들어 합쳐지고 다시 흩어지는 장면',
    'motion.stop': '물방울 멈추기', 'motion.play': '물방울 재생하기',

    'start.write.h': '글에서 시작하는 사람',
    'start.write.p': '상황과 대사를 써 보세요. AI의 도움으로 머릿속 장면에 어울리는 구도와 분위기를 구체화할 수 있게 만들겠습니다.',
    'start.draw.h': '그림에서 시작하는 사람',
    'start.draw.p': '스케치와 레퍼런스를 모아 보세요. AI와 인물의 말투를 고민하고 컷 사이에 어떤 사건이 필요한지 살필 수 있게 만들겠습니다.',

    'cut.alt': '비에 젖은 골목에서 노란 우산을 쓴 인물이 빛나는 문으로 다가가는 웹툰 컷',
    'cut.cap': '가상 작품 · 비가 그치면',

    'flow.h': '창작자의 화면과<br>AI의 원고를 잇습니다.',
    'flow.p': '하나의 <code>.ndc</code> 프로젝트 안에 글, 그림, 대사와 레퍼런스를 모으는 편집기를 구상하고 있습니다.',
    'flow.1': 'Claude와 Markdown으로 원고를 쓰고 다듬습니다.',
    'flow.2': 'Claude가 컷마다 이미지 프롬프트를 제안합니다.',
    'flow.3': '작가가 힉스필드에 프롬프트와 레퍼런스를 옮겨 컷을 생성합니다.',

    'why.h': '웹툰 한 편으로 시작하는 꿈.',
    'why.p': '개발자가 웹툰을 그리고, 그림 작가가 이야기를 쓰고, 그 이야기가 언젠가 애니메이션이나 영화가 되는 곳. ‘나도 할 수 있다’는 말을 더 많은 사람이 자기 이야기로 만들 수 있게 나도보드를 구상하고 있습니다.',

    'foot.note': '제품 구상 · 함께 만들어 가는 중입니다',
    'foot.maker': '나도콘티(.ndc) 형식과 나도보드 편집기는 대한민국의 Jihyun Kim이 만들었습니다. 2026년 11월 29일 처음 공개.',
    'foot.spec': '형식 규격',
  },
  en: {
    'title': 'NadoBoard · Because anyone can be an author',
    'brand': 'NadoBoard',
    'nav.label': 'Main menu',
    'nav.start': 'Where to start', 'nav.why': 'Our promise',
    'btn.prefs': 'Settings',
    'prefs.h': 'Settings',
    'prefs.tips': 'Show usage tooltips',
    'prefs.tips.desc': 'Shows the name and how to use each button and menu when you hover over it. Turn it off once you are used to it.',
    'prefs.lang': 'Screen language',

    'tip.brand': 'NadoBoard\nGo to the top.',
    'tip.nav.start': 'Where to start\nSee how to start from writing or from drawing.',
    'tip.nav.why': 'Our promise\nSee what NadoBoard dreams of.',
    'tip.lang': 'Change language\nSwitches between 한국어 and English. Your choice is remembered.',
    'tip.prefs': 'Settings\nTurn usage tooltips on or off, or change the screen language.',
    'tip.prefs.tips': 'Show usage tooltips\nTurn off to stop these tooltips. You can turn them back on in Settings anytime.',
    'tip.lang.ko': '한국어\nView the page in Korean. Korean is the original.',
    'tip.lang.en': 'English\nView the page in English. The English version is a translation of the Korean.',
    'tip.cta': 'Start with what you do best\nScrolls down to choose whether to start from writing or from drawing.',
    'tip.motion': 'Pause / play droplets\nStops or restarts the moving droplets. If your computer\'s "reduce motion" setting is on, they start paused.',
    'tip.github': 'GitHub repository\nThe editor, format spec, Claude skill and sample work are open. Opens in a new tab.',
    'tip.spec': 'NadoConti format spec\nThe rules for writing .ndc files. Opens in a new tab.',

    'hero.h': 'Because<br>anyone can be<br>an <em>author</em>.',
    'hero.p': 'I am a developer who wants to become a webtoon artist. That wish is where "Nado" ("me too") began. If you have a story you have carried for a long time, I want to make a place for you to bring it out.',
    'hero.cta': 'Start with what you do best&nbsp; ↓',
    'scene.alt': 'Small green droplets gather into a large droplet, merge and scatter again',
    'motion.stop': 'Pause droplets', 'motion.play': 'Play droplets',

    'start.write.h': 'If you start from words',
    'start.write.p': 'Write the situation and the dialogue. We will make it possible to shape the composition and mood of the scene in your head with the help of AI.',
    'start.draw.h': 'If you start from pictures',
    'start.draw.p': 'Gather your sketches and references. We will make it possible to work out how characters speak with AI, and to see what events are needed between cuts.',

    'cut.alt': 'A webtoon cut of a person with a yellow umbrella walking down a rain-soaked alley toward a glowing gate',
    'cut.cap': 'Imaginary work · When the Rain Stops',

    'flow.h': 'Connecting the creator\'s screen with the AI\'s manuscript.',
    'flow.p': 'We are designing an editor that gathers writing, art, dialogue and references in a single <code>.ndc</code> project.',
    'flow.1': 'Write and refine the manuscript in Markdown with Claude.',
    'flow.2': 'Claude suggests an image prompt for every cut.',
    'flow.3': 'The author brings the prompts and references to Higgsfield to generate the cuts.',

    'why.h': 'A dream that starts with one webtoon.',
    'why.p': 'A place where a developer draws a webtoon, an artist writes a story, and that story someday becomes an animation or a film. We are designing NadoBoard so that more people can make "I can do it too" their own story.',

    'foot.note': 'Product concept · built together, in progress',
    'foot.maker': 'The NadoConti (.ndc) format and the NadoBoard editor were created by Jihyun Kim of the Republic of Korea. First published on November 29, 2026.',
    'foot.spec': 'Format spec',
  },
};

const $ = s => document.querySelector(s);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
const savedLang = store.get('nado.lang');
const prefs = {
  lang: savedLang === 'en' || savedLang === 'ko' ? savedLang : ((navigator.language || 'ko').startsWith('ko') ? 'ko' : 'en'),
  tips: store.get('nado.tips') !== '0',
};
const t = k => I18N[prefs.lang][k] ?? I18N.ko[k] ?? k;

function applyLang() {
  document.documentElement.lang = prefs.lang;
  document.title = t('title');
  document.querySelectorAll('[data-i18n]').forEach(e => { e.textContent = t(e.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach(e => { e.innerHTML = t(e.dataset.i18nHtml); });
  document.querySelectorAll('[data-i18n-aria]').forEach(e => { e.setAttribute('aria-label', t(e.dataset.i18nAria)); });
  document.querySelectorAll('[data-i18n-alt]').forEach(e => { e.alt = t(e.dataset.i18nAlt); });
  document.querySelectorAll('[data-tip-key]').forEach(e => { e.dataset.tip = t(e.dataset.tipKey); });
  const bl = $('#b-lang');
  bl.textContent = prefs.lang === 'ko' ? 'EN' : '한국어';
  bl.setAttribute('aria-label', t('tip.lang').split('\n')[0]);
  document.querySelectorAll('[data-set-lang]').forEach(b => b.classList.toggle('on', b.dataset.setLang === prefs.lang));
  motionLabel();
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
document.addEventListener('focusout', e => { if (e.target === tipTarget) hideTip(); });
document.addEventListener('mousedown', hideTip);
document.addEventListener('touchstart', hideTip, { passive: true });
document.addEventListener('scroll', hideTip, true);

/* ================= 물방울 (새벽 이슬 시안의 Canvas 구현) ================= */
const canvas = $('#droplets');
const ctx = canvas.getContext('2d');
const motion = $('#motion');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = reduced.matches;   // 모션 줄이기면 멈춘 장면으로 시작
let visible = true;             // 장면이 화면 안에 있고 페이지가 보일 때만 그린다
let frame = 0, time = 1.4, last = 0;
const pi = Math.PI, tau = 2 * pi;
const style = { back: ['#faffec', '#dfebca', '#aad0a1'], ring: '#4c805b' };

function glow(x, y, r, inner, outer) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  return g;
}
function drop(x, y, r, tt, satellites = []) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  for (let i = 0; i <= 88; i++) {
    const a = i * tau / 88;
    let radius = r * (1 + .047 * Math.sin(3 * a + tt * 1.4) + .033 * Math.cos(2 * a - tt));
    for (const s of satellites) {   // 작은 방울이 다가오는 쪽 표면이 몽실하게 부푼다
      const distance = Math.hypot(s.x - x, s.y - y);
      const angle = Math.atan2(s.y - y, s.x - x);
      const closeness = Math.max(0, 1 - Math.abs(distance - r) / (r * .62));
      radius += s.r * .84 * closeness * Math.exp((Math.cos(a - angle) - 1) * 19);
    }
    const px = Math.cos(a) * radius, py = Math.sin(a) * radius * .94;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  const glass = ctx.createRadialGradient(-r * .30, -r * .41, r * .02, 0, 0, r * 1.08);
  glass.addColorStop(0, '#ffffff60');
  glass.addColorStop(.59, '#f7ffe818');
  glass.addColorStop(.80, '#ccefab19');
  glass.addColorStop(.93, '#4e826b45');
  glass.addColorStop(1, '#ffffff8c');
  ctx.shadowColor = '#305f3b31';
  ctx.shadowBlur = r * .20;
  ctx.shadowOffsetY = r * .11;
  ctx.fillStyle = glass;
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // 얇은 테두리를 따라 천천히 도는 무지갯빛
  let rim = '#9fc9b4';   // 오래된 브라우저는 단색 테두리
  if (ctx.createConicGradient) {
    rim = ctx.createConicGradient(tt * .7, 0, 0);
    const colors = ['#cf69a8', '#e9aa62', '#fff5a2', '#73c69c', '#71bfdc', '#9c88d7', '#cf69a8'];
    for (const [i, color] of colors.entries()) rim.addColorStop(i / (colors.length - 1), color);
  }
  ctx.save();
  ctx.globalAlpha = .49 + .30 * Math.sin(tt * .89) ** 2;
  ctx.strokeStyle = rim;
  ctx.lineWidth = Math.max(.9, r * .019);
  ctx.stroke();
  ctx.restore();

  // 반사광
  ctx.clip();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = glow(r * .35, r * .48, r * .55, '#f9fff1a1', '#fff0');
  ctx.fillRect(-r * 1.35, -r * 1.35, r * 2.7, r * 2.7);
  ctx.save();
  ctx.rotate(-.67);
  ctx.scale(1, .25);
  ctx.fillStyle = glow(-r * .23, -r * 2.38, r * .46, '#ffffffef', '#fff0');
  ctx.fillRect(-r, -r * 3, r * 2, r * 1.35);
  ctx.restore();
  ctx.strokeStyle = '#ffffffae';
  ctx.lineWidth = Math.max(.65, r * .011);
  ctx.beginPath();
  ctx.ellipse(r * .025, r * .02, r * .91, r * .83, -.37, 3.96, 4.87);
  ctx.stroke();
  ctx.restore();
}
function glint(x, y, r, alpha, angle) {   // 접점에서만 짧게 반짝이는 빛
  if (alpha < .035) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = glow(0, 0, r * 2.4, '#ffffffdf', '#fff0');
  ctx.fillRect(-r * 2.4, -r * 2.4, r * 4.8, r * 4.8);
  ctx.fillStyle = '#fffefa';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * pi / 4;
    const length = i % 2 ? r * .17 : (i % 4 ? r * .67 : r);
    const px = Math.cos(a) * length, py = Math.sin(a) * length;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
function render(tt) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  const px = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * px) || canvas.height !== Math.round(h * px)) { canvas.width = Math.round(w * px); canvas.height = Math.round(h * px); }
  ctx.setTransform(px, 0, 0, px, 0, 0);
  const unit = Math.min(w, h);
  const x = w * .53 + unit * .024 * Math.sin(tt * .69);
  const y = h * .49 + unit * .022 * Math.sin(tt * 1.13);
  const r = unit * .22;
  ctx.clearRect(0, 0, w, h);
  const field = ctx.createRadialGradient(x, y, unit * .06, x, y, unit * .77);
  field.addColorStop(0, style.back[0]); field.addColorStop(.55, style.back[1]); field.addColorStop(1, style.back[2]);
  ctx.fillStyle = field; ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.strokeStyle = style.ring;
  for (let i = 0; i < 5; i++) {
    const f = (i / 5 + tt * .049) % 1;
    ctx.globalAlpha = (1 - f) * .28;
    ctx.beginPath(); ctx.ellipse(x, y + unit * .21, unit * (.13 + f * .49), unit * (.035 + f * .20), -.27, 0, tau); ctx.stroke();
  }
  ctx.restore();
  const beads = Array.from({ length: 6 }, (_, i) => {
    const phase = (tt * .155 + i / 6) % 1;
    const angle = i * 2.399 + tt * .11 + phase * .35;
    const distance = unit * (.13 + .33 * (1 - phase) ** 1.15);
    return { x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance * .88, r: unit * (.031 + .027 * (i % 3) / 2) * Math.min(1, phase * 13, (1 - phase) * 9) };
  });
  for (const b of beads) {
    const distance = Math.hypot(b.x - x, b.y - y);
    if (distance > r * .83 && b.r > .1) drop(b.x, b.y, b.r, tt + b.r * .17);
  }
  drop(x, y, r, tt, beads);
  for (const [i, b] of beads.entries()) {
    const dx = b.x - x, dy = b.y - y;
    const distance = Math.hypot(dx, dy);
    const contact = (distance - r - b.r * .45) / (unit * .022);
    const light = Math.exp(-contact * contact * .75) * Math.min(1, b.r / (unit * .02));
    const flash = light * (.70 + .30 * Math.cos(contact * 3 - i));
    const sx = x + dx / distance * r, sy = y + dy / distance * r * .94;
    glint(sx, sy, unit * .036, flash, -.35);
    glint(sx - dy / distance * unit * .028, sy + dx / distance * unit * .028, unit * .014, light * .65, .18);
  }
}
function animate(now) {
  if (last) time += Math.min((now - last) / 1000, .05);
  last = now; render(time); frame = requestAnimationFrame(animate);
}
function motionLabel() { motion.textContent = t(paused ? 'motion.play' : 'motion.stop'); motion.setAttribute('aria-pressed', String(paused)); }
function updateMotion() {
  cancelAnimationFrame(frame); frame = 0; last = 0;
  motionLabel();
  if (paused || !visible) render(time); else frame = requestAnimationFrame(animate);
}
motion.addEventListener('click', () => { paused = !paused; updateMotion(); });
reduced.addEventListener('change', e => { paused = e.matches; updateMotion(); });
new ResizeObserver(() => render(time)).observe(canvas);
let onScreen = true;
const syncVisible = () => { const v = onScreen && !document.hidden; if (v !== visible) { visible = v; updateMotion(); } };
new IntersectionObserver(es => { onScreen = es[0].isIntersecting; syncVisible(); }).observe(canvas);
document.addEventListener('visibilitychange', syncVisible);

applyLang();
updateMotion();
