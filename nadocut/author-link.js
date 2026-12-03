// 나도컷 내 정보 메뉴의 [작가 페이지] 링크 (대표님 지시 2026-12-02: 작가에게만 보이고, 독자에게는 없음)
// 쓰는 법 (머리줄·내 정보 메뉴를 만드는 쪽에서):
//   <script src="author-link.js"></script>
//   NadoAuthor.addLink(메뉴_요소, { api, token, lang })   → 작가일 때만 메뉴 끝에 <a class="author-link"> 하나를 붙인다 (Promise<boolean>)
//   NadoAuthor.check({ api, token })                      → 작가인지만 (Promise<boolean>)
// 서버 GET /v1/pub/me 가 { author, works } 만 돌려준다. 결과는 이 탭 동안만 기억(sessionStorage), 로그아웃하면 NadoAuthor.forget().
// 작가 페이지(author.html) 자체도 서버가 403을 주면 숫자를 보여 주지 않는다 — 링크를 숨기는 것만으로 막지 않는다.
(function (root) {
  'use strict';
  const KEY = 'nadocut-author';
  const TEXT = {
    ko: { label: '작가 페이지', tip: '작가 페이지\n내 작품의 조회수와 유료 조회수를 작품별·화별·날짜별로 봐요. 작가에게만 보여요.' },
    en: { label: 'Creator page', tip: 'Creator page\nSee views and paid views of your works by work, episode and day. Only creators see this.' },
  };
  async function check({ api, token } = {}) {
    if (!api || !token) return false;
    try { const c = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (c && c.t === token.slice(-12)) return c.a; } catch { }
    let a = false;
    try {
      const r = await fetch(api.replace(/\/$/, '') + '/v1/pub/me', { headers: { authorization: 'Bearer ' + token } });
      a = r.ok && (await r.json()).author === true;
    } catch { return false; }   // 연결이 안 되면 링크를 안 보일 뿐 (다음에 다시 묻는다)
    try { sessionStorage.setItem(KEY, JSON.stringify({ t: token.slice(-12), a })); } catch { }
    return a;
  }
  async function addLink(menu, opt = {}) {
    if (!menu) return false;
    menu.querySelectorAll('.author-link').forEach(e => e.remove());
    if (!(await check(opt))) return false;
    const tx = TEXT[opt.lang] || TEXT.ko;
    const a = document.createElement('a');
    a.className = 'author-link'; a.href = opt.href || 'author.html';
    a.textContent = tx.label; a.dataset.tip = tx.tip;
    menu.append(a);
    return true;
  }
  const forget = () => { try { sessionStorage.removeItem(KEY); } catch { } };
  root.NadoAuthor = { check, addLink, forget, TEXT };
})(typeof window !== 'undefined' ? window : globalThis);
