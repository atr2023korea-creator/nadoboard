/* 나도툴 첫 화면 움직임 (시안 01·02 그대로): 구도 4개·컷 4개를 누르면 위 큰 그림이 바뀜, 폰 메뉴, 연결 과정 다시 보기.
   main.js 다음에 읽는다(t·prefs·setLang·hideTip은 main.js 것). */
(() => {
  const $ = id => document.getElementById(id);
  const shots = [...document.querySelectorAll('button.node')];
  const angles = [...document.querySelectorAll('.angles button')], hero = $('hero');
  const fill = (s, n) => s.replace('{n}', n);
  let current = angles[0];
  const label = el => el.classList.contains('node') ? fill(t('h.cut'), el.dataset.cut) : (+el.dataset.n ? fill(t('h.angle'), el.dataset.n) : t('h.orig'));
  function render() {
    angles.forEach(b => {
      const n = +b.dataset.n;
      b.setAttribute('aria-label', label(b));
      b.dataset.tip = n ? fill(t('tip.h.angle'), n) : t('tip.h.orig');
    });
    shots.forEach(s => { s.textContent = label(s); });
    $('caption').textContent = label(current);
  }
  let artRatio = 1.777, angleRatio = 1.777;
  function select(el, angle) {
    current = el;
    [...angles, ...shots].forEach(s => s.setAttribute('aria-pressed', String(el === s)));
    hero.classList.toggle('angle', angle);
    hero.style.backgroundPosition = el.style.backgroundPosition;
    hero.style.setProperty('--ratio', angle ? angleRatio : artRatio);
    $('caption').textContent = label(el);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) hero.animate([{ opacity: .55 }, { opacity: 1 }], { duration: 360 });
  }
  shots.forEach(s => s.onclick = () => { select(s, false); if (innerWidth <= 760) window.scrollTo(0, 0); });
  angles.forEach(s => s.onclick = () => select(s, true));
  function menu(on) { $('nav').classList.toggle('open', on); $('menu').setAttribute('aria-expanded', String(on)); hideTip(); }
  $('menu').onclick = e => { e.stopPropagation(); menu(!$('nav').classList.contains('open')); };
  $('nav').onclick = () => menu(false);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('nav').classList.contains('open')) { menu(false); $('menu').focus(); } });
  $('replay').onclick = () => {
    const flow = document.querySelector('.flow');
    flow.scrollIntoView({ block: 'center', behavior: 'instant' });
    flow.getAnimations({ subtree: true }).forEach(a => { a.cancel(); a.play(); });
    select(angles[0], true);
  };
  // 그림 한 칸의 가로세로 비율 (그림은 2×2 묶음)
  const art = new Image(), angleImg = new Image();
  art.onload = () => { artRatio = art.naturalWidth / art.naturalHeight; if (!hero.classList.contains('angle')) hero.style.setProperty('--ratio', artRatio); };
  angleImg.onload = () => { angleRatio = angleImg.naturalWidth / angleImg.naturalHeight; if (hero.classList.contains('angle')) hero.style.setProperty('--ratio', angleRatio); };
  art.src = 'assets/home/art.webp'; angleImg.src = 'assets/home/angle.webp';
  (window.NADO_PAGE_RENDER = window.NADO_PAGE_RENDER || []).push(render);
  render();
})();
