/* 나도툴 소개 쪽 움직임 (시안팀 12-27 시안 그대로): 역할을 고르면 ‘누구나’ 문장을 ‘나도’ 문장으로 바꿔 읽고,
   〈일곱 갈래의 밤〉 4장면을 앞뒤로 넘겨 본다. main.js 다음에 읽는다(t는 main.js 것). 언어를 바꾸면 render가 다시 돈다. */
(() => {
  const $ = id => document.getElementById(id);
  const roles = [...document.querySelectorAll('.roles button')];
  const cut = $('cut');
  // [그림 묶음, 칸 위치, 문구 번호] — 그림은 첫 화면과 같은 assets/home의 2×2 묶음
  const frames = [['art', '0 0', 1], ['art', '100% 0', 2], ['angle', '0 0', 3], ['art', '0 100%', 4]];
  let role = roles[0], current = 0;
  const fill = (s, k, v) => s.split('{' + k + '}').join(v);
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function phrase() {
    const r = esc(t('ab.role.' + role.dataset.role + '.r'));
    $('phrase').innerHTML = esc(fill(t('ab.any'), 'r', '\u0000')).replace('\u0000', r) + '<br><span>' + esc(fill(t('ab.me'), 'r', '\u0000')).replace('\u0000', r) + '</span>';
  }
  function scene() {
    const [file, position, n] = frames[current];
    cut.classList.toggle('angle', file === 'angle');
    cut.style.backgroundPosition = position;
    cut.setAttribute('aria-label', t('ab.f.' + n + '.alt'));
    $('script').textContent = '“' + t('ab.f.' + n) + '”';
    $('pos').textContent = (current + 1) + ' / ' + frames.length;
  }
  function render() {
    roles.forEach(b => {
      const name = t('ab.role.' + b.dataset.role);
      b.textContent = name;
      b.dataset.tip = fill(t('tip.ab.role'), 'n', name);
    });
    phrase();
    scene();
  }
  roles.forEach(b => b.onclick = () => {
    role = b;
    roles.forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    phrase();
  });
  function move(step) {
    current = (current + step + frames.length) % frames.length;
    scene();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) cut.animate([{ opacity: .55 }, { opacity: 1 }], { duration: 300 });
  }
  $('prev').onclick = () => move(-1);
  $('next').onclick = () => move(1);
  (window.NADO_PAGE_RENDER = window.NADO_PAGE_RENDER || []).push(render);
  render();
})();
