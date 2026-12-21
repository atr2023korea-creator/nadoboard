/* 나도툴 쪽별 내용 그리기: 전체 제품·제품 소개·자주 묻는 질문(faq.json)·업데이트 소식(news.json)·첫 화면 제품 줄.
   main.js 다음에 읽는다 (t·prefs·$·$$는 main.js 것). 언어를 바꾸면 NADO_PAGE_RENDER로 다시 그린다. */
(() => {
  const P = window.NADO_PRODUCTS || {};
  const page = document.body.dataset.page;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
  const L = o => (o && ((prefs.lang === 'ko' && o.ko) || (o.en && SiteLanguage.mapped(o.en)) || o.ko)) || {};
  const prodTip = id => fill(t('tip.prod'), { name: t('prod.' + id), one: t('prod.' + id + '.one') });
  const ext = h => /^https?:/.test(h);
  const link = ([href, key, tip], cls) => `<a class="${cls}" href="${href}"${ext(href) ? ' target="_blank" rel="noopener"' : ''} data-tip="${esc(t(tip))}">${esc(t(key))}</a>`;
  const card = id => `<a class="pcard" href="product.html?p=${id}" data-tip="${esc(prodTip(id))}">${nadoTile(id)}<span class="pc-t"><b>${esc(t('prod.' + id))}</b><small>${esc(t('prod.' + id + '.sub'))}</small></span><span class="pc-one">${esc(t('prod.' + id + '.one'))}</span><span class="state s-${P[id]?.state}">${esc(t('pd.state.' + P[id]?.state))}</span></a>`;
  const renders = window.NADO_PAGE_RENDER = window.NADO_PAGE_RENDER || [];
  const add = f => { renders.push(f); f(); }; // 지금 한 번 그리고, 언어를 바꾸면 다시

  // 사업자 정보가 아직 자리표시면 '유료를 열 때 적어요' 안내 (고객센터)
  const wait = $('[data-biz-wait]');
  if (wait) add(() => { wait.hidden = !!$('.biz-box') && !$('.biz-box').hidden; });

  // 요금: 숫자는 data/plans.js (server/pricing.js에서 만든 것). 문구 속 {basicCr} 같은 자리를 채우고 헤비 업로더 표를 그린다
  // 서버(GET /v1/pricing, 관리자가 바꾼 값)를 먼저 읽고, 못 읽으면 data/plans.js(마지막으로 만든 값) 그대로
  let PL = window.NADO_PLANS;
  if (page === 'pricing' && PL && typeof NADO_API === 'string') {
    const GB = { free: 1, basic: 20, creator: 100, studio: 500 };
    fetch(NADO_API + '/v1/pricing', { cache: 'no-cache' }).then(r => r.ok ? r.json() : Promise.reject()).then(j => {
      const P = j.plans || {};
      if (!P.basic || !j.packs || !j.episode) return;
      PL = window.NADO_PLANS = {
        episode: j.episode, image: (j.imageTiers || {}).standard || PL.image,
        basic: { credits: P.basic.monthlyCredits, krw: P.basic.krw, cloudGB: GB[P.basic.cloud] || GB.basic, limit: P.basic.limit },
        packs: Object.values(j.packs).map(p => ({ credits: p.credits, krw: p.krw })),
        heavy: Object.entries(P).filter(([, p]) => p.period && p.sale !== false)
          .map(([id, p]) => ({ id, kind: p.kind, period: p.period, episodes: p.episodes, allowance: p.allowance, krw: p.krw, cloudGB: GB[p.cloud] })),
      };
      if (j.launch) window.NADO_LAUNCH = j.launch; // 런칭 할인 값도 서버 것이 있으면 그걸로
      applyLang(); // 문구를 다시 쓰고 새 숫자로 다시 그림
    }).catch(() => {});
  }
  if (page === 'pricing' && PL) add(() => {
    const num = n => Math.round(n).toLocaleString('en');
    // 런칭 할인 (data/launch.js): 기간 안에만 구독료(기본·헤비 업로더)를 할인가로, 원래 가격은 줄 그어 함께. 추가 크레딧은 그대로
    const LN = window.NADO_LAUNCH, lnOn = typeof nadoLaunchOn === 'function' && nadoLaunchOn(LN);
    const sub = krw => lnOn ? nadoLaunchKrw(krw, LN) : krw;
    const was = krw => lnOn ? `<s class="was">${esc(fill(t('pr.krw'), { n: num(krw) }))}</s>` : '';
    if ($('#launch')) $('#launch').hidden = !lnOn;
    if ($('#ln-was')) { $('#ln-was').hidden = !lnOn; $('#ln-was').textContent = lnOn ? fill(t('pr.krw'), { n: num(PL.basic.krw) }) : ''; }
    if ($('#ln-note')) $('#ln-note').hidden = !lnOn;
    // 월 구독은 '한 달 사용 한도'로 보인다 (토스 보완 2026-12-07: 구독에 크레딧이라는 말을 쓰지 않음). 서버 /v1/pricing의 limit, 없으면 지금 단가로 (기본은 영상 없음)
    const lim = PL.basic.limit || { images: Math.floor(PL.basic.credits / 6), videoSeconds: 0 }; // 서버처럼 미리보기 그림 단가(IMAGE_TIERS.preview = 6)로 나눔
    const basicLimit = [lim.images > 0 && fill(t('pr.lim.img'), { n: num(lim.images) }), lim.videoSeconds > 0 && fill(t('pr.lim.vid'), { n: num(lim.videoSeconds) })].filter(Boolean).join(t('pr.lim.and'));
    const v = { ...(lnOn ? nadoLaunchDays(LN, prefs.lang) : {}), basicLimit, basicKrw: num(sub(PL.basic.krw)), basicCr: num(PL.basic.credits), basicImg: num(Math.floor(PL.basic.credits / PL.image)), basicGB: PL.basic.cloudGB,
      p1Krw: num(PL.packs[0].krw), p1Cr: num(PL.packs[0].credits), p2Krw: num(PL.packs[1].krw), p2Cr: num(PL.packs[1].credits) };
    $$('[data-i18n]').forEach(e => { if (/\{\w+\}/.test(e.textContent)) e.textContent = fill(e.textContent, v); });
    const rowName = p => t('pr.p.' + (p.period === 'week' ? 'w' : 'd') + p.episodes);
    $$('tbody[data-heavy]').forEach(tb => {
      tb.innerHTML = PL.heavy.filter(p => p.kind === tb.dataset.heavy).map(p => {
        const week = p.period === 'week', total = p.episodes * 30 / (week ? 7 : 1); // 편수로 (크레딧이라는 말을 쓰지 않음)
        const tot = fill(t(week ? 'pr.approx' : 'pr.eps'), { n: num(total) });
        return `<tr><td>${esc(rowName(p))}</td><td>${was(p.krw)}${esc(fill(t('pr.krw'), { n: num(sub(p.krw)) }))}</td><td>${esc(fill(t(week ? 'pr.per.week' : 'pr.per.day'), { n: num(p.episodes) }))}</td><td>${esc(tot)}</td><td>${p.cloudGB}GB</td></tr>`;
      }).join('');
    });
  });

  // 첫 화면·전체 제품: 제품 카드
  const strip = $('#prod-strip');
  if (strip) add(() => { strip.innerHTML = NADO_PRODUCT_IDS.map(card).join(''); });
  const groups = $('#prod-groups');
  if (groups) add(() => {
    groups.innerHTML = [['ps.make', ['board', 'viewer', 'video', 'novel']], ['ps.connect', ['memo', 'cloud', 'ai']], ['ps.reach', ['publish']]]
      .map(([h, ids]) => `<section class="pgroup"><h2>${esc(t(h))}</h2><div class="pgrid">${ids.map(card).join('')}</div></section>`).join('');
  });

  // 제품 소개 한 쪽 (product.html?p=board)
  if (page === 'product') add(() => {
    const id = new URLSearchParams(location.search).get('p');
    const box = $('#product'), p = P[id];
    if (!p) { box.innerHTML = `<section class="wrap block"><p class="lead">${esc(t('pd.missing'))}</p><p><a class="pill sm" href="products.html" data-tip="${esc(t('tip.m.all'))}">${esc(t('m.all'))}</a></p></section>`; return; }
    const c = L(p);
    document.title = fill(t('title.product'), { name: t('prod.' + id) });
    box.innerHTML = `<section class="wrap pd-hero">
        <div class="pd-copy">${nadoTile(id, 'lg')}<span class="state s-${p.state}">${esc(t('pd.state.' + p.state))}</span>
          <h1>${esc(t('prod.' + id))}<small>${esc(t('prod.' + id + '.sub'))}</small></h1>
          <p class="lead">${esc(c.lead)}</p>
          <div class="actions">${p.links.map((l, i) => link(l, i ? 'pill sm ghost' : 'pill sm')).join('')}</div></div>
        ${p.img ? `<img class="pd-img" src="${p.img}" alt="" loading="lazy">` : `<div class="pd-img pd-tile" aria-hidden="true">${nadoTile(id, 'xl')}</div>`}
      </section>
      <section class="wrap block"><h2>${esc(t('pd.feats'))}</h2><div class="feats">${c.feats.map(([h, d]) => `<article><h3>${esc(h)}</h3><p>${esc(d)}</p></article>`).join('')}</div>
        <p class="where"><b>${esc(t('pd.where'))}</b> ${esc(c.where)}</p></section>
      <section class="wrap block"><h2>${esc(t('pd.others'))}</h2><div class="pgrid">${NADO_PRODUCT_IDS.filter(x => x !== id).map(card).join('')}</div></section>`;
  });

  // 불러오기 (faq.json·news.json: 관리자 페이지에서 고칠 수 있는 따로 된 파일)
  const load = (url, cb) => {
    let data = null;
    fetch(url, { cache: 'no-cache' }).then(r => r.ok ? r.json() : Promise.reject()).then(j => { data = j; cb(data); renders.push(() => cb(data)); })
      .catch(() => { const b = $('#list'); if (b) b.innerHTML = `<p class="empty">${esc(t('ld.fail'))}</p>`; });
  };

  // 자주 묻는 질문: 갈래 고르기 + 찾기
  if (page === 'faq') {
    let cat = (location.hash || '').slice(1) || 'all', q = '';
    const draw = d => {
      const cats = [{ id: 'all', ko: t('faq.all'), en: t('faq.all') }, ...d.cats];
      $('#faq-cats').innerHTML = cats.map(c => `<button type="button" aria-pressed="${c.id === cat}" data-cat="${c.id}" data-tip="${esc(fill(t('tip.faq.cat'), { c: L({ ko: c.ko, en: c.en }) || c[prefs.lang] }))}">${esc(L(c))}</button>`).join('');
      const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const list = d.items.filter(i => (cat === 'all' || i.cat === cat) && words.every(w => (L(i).q + ' ' + L(i).a).toLowerCase().includes(w)));
      $('#list').innerHTML = list.length ? list.map(i => `<details class="qa"><summary data-tip="${esc(t('tip.faq.q'))}">${esc(L(i).q)}</summary><p>${esc(L(i).a).replace(/\n/g, '<br>').replace(/「([^」]+)」\(([a-z]+\.html#[a-z0-9-]+)\)/g, (m, x, h) => `<a href="${h}" data-tip="${esc(t('tip.faq.link'))}">「${x}」</a>`)}</p></details>`).join('')
        : `<p class="empty">${esc(t('faq.none'))}</p>`;
      $$('#faq-cats button').forEach(b => b.onclick = () => { cat = b.dataset.cat; history.replaceState(null, '', cat === 'all' ? location.pathname : '#' + cat); draw(d); });
    };
    load('faq.json', d => { draw(d); const s = $('#faq-q'); s.placeholder = t('faq.search'); s.oninput = () => { q = s.value; draw(d); }; });
  }

  // 업데이트 소식
  if (page === 'news') load('news.json', d => {
    const fmt = s => prefs.lang === 'ko' ? s.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1년 $2월 $3일') : new Date(s + 'T00:00:00').toLocaleDateString(prefs.lang, { year: 'numeric', month: 'long', day: 'numeric' });
    const by = {}; d.items.forEach(i => (by[i.date] = by[i.date] || []).push(i));
    $('#list').innerHTML = Object.keys(by).sort().reverse().map(date => `<section class="nday"><h2><time datetime="${date}">${esc(fmt(date))}</time></h2>${by[date].map(i => `<article class="nitem">${P[i.tag] ? `<a class="ntag" href="product.html?p=${i.tag}" data-tip="${esc(prodTip(i.tag))}">${nadoTile(i.tag, 'xs')}${esc(t('prod.' + i.tag))}</a>` : ''}<h3>${esc(L(i).h)}</h3><p>${esc(L(i).p)}</p></article>`).join('')}</section>`).join('');
  });
})();
