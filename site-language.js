// Public static resources only. Never send account, order or document text to translation services.
window.SiteLanguage = (() => {
  const loc = window.NadoLocale;
  const old = loc.migrate();
  const checkout = !!document.querySelector('#s-lang');
  const query = checkout ? loc.resolve(new URLSearchParams(location.search).get('lang')) : '';
  const initial = query || old;
  const legal = document.querySelector('main .legal');
  const source = document.body.dataset.page === 'safety' ? 'en' : 'ko';
  const textNodes = [];
  if (legal) {
    const walk = document.createTreeWalker(legal, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      const n = walk.currentNode;
      if (n.data.trim() && !n.parentElement.closest('[data-i18n]')) textNodes.push([n, n.data]);
    }
  }
  const original = document.createElement('button');
  original.type = 'button';
  original.className = 'see-source';
  let raw = false, stamp = 0, current = null, language = initial, apply, dict;
  const dialog = document.createElement('dialog');
  dialog.className = 'world-picker';
  dialog.setAttribute('aria-labelledby','world-title');
  dialog.innerHTML = '<div class="world-title"><b id="world-title"></b><button type="button">×</button></div><input type="search" autocomplete="off" dir="auto"><div class="world-rows"></div>';
  document.body.append(dialog);
  const find = dialog.querySelector('input'), rows = dialog.querySelector('.world-rows');
  dialog.querySelector('button').onclick = () => dialog.close();
  const lower = s => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
  function list() {
    const search = lower(find.value);
    const choices = document.createElement('select');
    loc.options(choices,language);
    const all = [{code:'auto',native:choices.options[0].text,english:'Automatic'}, ...loc.languages];
    rows.replaceChildren(...all.filter(l => lower([l.code,l.model,l.native,l.english].join(' ')).includes(search)).map(l => {
      const button = document.createElement('button'), small = document.createElement('small');
      button.type = 'button'; button.lang = l.code === 'auto' ? language : l.code;
      button.dir = loc.rtl(button.lang) ? 'rtl' : 'ltr';
      button.textContent = l.native; small.textContent = l.english + (loc.partial.includes(l.code) ? ' · + English' : '');
      button.append(small);
      button.setAttribute('aria-pressed',String(l.code === loc.choice()));
      button.onclick = () => { dialog.close(); change(l.code); };
      return button;
    }));
    if (!rows.childElementCount) rows.textContent = '—';
  }
  find.oninput = list;
  find.onkeydown = e => { if (e.key === 'Enter') rows.querySelector('button')?.click(); };
  function open() {
    if (document.querySelector('#drawer:not([hidden])')) document.getElementById('b-menu-close').click();
    find.value = ''; list(); dialog.showModal(); find.focus(); rows.scrollTop = 0;
  }
  function mapped(value) {
    if (typeof value === 'string') return raw ? value : current?.data?.[value] ?? value;
    if (Array.isArray(value)) return value.map(mapped);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k,v]) => [k,mapped(v)]));
    return value;
  }
  function refresh(lang) {
    document.documentElement.dir = loc.rtl(lang) ? 'rtl' : 'ltr';
    if (!dict) return;
    const title = dict[lang]?.[checkout ? 'set.lang' : 'prefs.lang'] || 'Language';
    document.querySelectorAll('.quick-jump a').forEach(link => { link.textContent = document.getElementById(link.hash.slice(1))?.textContent || ''; });
    dialog.querySelector('b').textContent = title;
    dialog.querySelector('button').setAttribute('aria-label',dict[lang]?.['btn.close'] || 'Close');
    find.placeholder = title + ' · Language';
    find.setAttribute('aria-label',find.placeholder);
    for (const id of ['b-lang','d-lang','lang-picker','pay-picker']) {
      const b = document.getElementById(id);
      if (!b) continue;
      b.textContent = ['b-lang','pay-picker'].includes(id) ? lang.toUpperCase() : loc.names[lang];
      b.dataset.tip = title + '\n' + loc.names[lang];
      b.setAttribute('aria-label',title + ' · ' + loc.names[lang]);
      b.onclick = open;
    }
    const select = document.getElementById('s-lang');
    if (select) {
      loc.options(select,lang);
      select.value = query && new URLSearchParams(location.search).has('lang') ? query : loc.choice();
      select.onchange = () => change(select.value);
    }
    if (legal) {
      const translate = !raw && lang !== source && !!current;
      for (const [node,value] of textNodes) {
        const repl = translate ? (source === 'ko' ? current.law : current.data)?.[value.trim()] : null;
        node.data = repl ? value.replace(value.trim(), () => repl) : value;
      }
      legal.dir = translate && !loc.partial.includes(lang) && loc.rtl(lang) ? 'rtl' : 'ltr';
      legal.lang = translate ? (loc.partial.includes(lang) ? 'en' : lang) : source;
      const note = legal.querySelector('.note[data-i18n]');
      if (note) note.hidden = true;
    }
    original.hidden = lang === source && !raw;
    if (original.parentElement) original.parentElement.hidden = original.hidden;
    original.textContent = raw ? loc.names[language] : (source === 'ko' ? '한국어 원문' : 'English original');
    original.dataset.tip = original.textContent;
    const indicator = document.querySelector('.translation-label');
    if (indicator) indicator.textContent = !raw && lang !== source && current ? current.notice : '';
  }
  const cache = new Map();
  async function choose(lang) {
    const id = ++stamp;
    language = lang; raw = false;
    const need = !['ko','en'].includes(lang) || (legal && lang !== source);
    let table = null;
    document.querySelectorAll('.locale-error').forEach(n => n.remove());
    if (need) {
      document.documentElement.setAttribute('aria-busy','true');
      try {
        if (!cache.has(lang)) cache.set(lang,fetch('locales/' + lang + '.json').then(r => {
          if (!r.ok) throw Error(String(r.status));
          return r.json();
        }));
        table = await cache.get(lang);
      } catch {
        cache.delete(lang);
        if (id !== stamp) return;
        const error = document.createElement('p');
        error.className = 'locale-error';
        error.setAttribute('role','alert');
        error.textContent = loc.names[lang] + ' · Language file unavailable. English';
        document.body.prepend(error);
        lang = 'en';
      }
    }
    if (id !== stamp) return;
    if (table && !['ko','en'].includes(lang)) {
      dict[lang] = { ...dict.en, ...(checkout ? table.pay : table.ui) };
      if (document.querySelector('.premiere')) Object.assign(dict[lang],table.home);
    }
    current = table;
    document.documentElement.removeAttribute('aria-busy');
    apply(lang);
  }
  function change(tag) {
    if (checkout && query) {
      const u = new URL(location.href); u.searchParams.delete('lang'); history.replaceState(null,'',u);
    }
    document.querySelectorAll('.locale-error').forEach(n => n.remove());
    return choose(loc.set(tag));
  }
  function init(i18n, render) {
    dict = i18n; apply = render;
    const target = legal || (checkout ? document.querySelector('main h1') : document.querySelector('body[data-page="pricing"] main .page-hero'));

    const jumps = document.querySelector('.quick-jump');
    if (jumps) {
      document.querySelectorAll(jumps.dataset.headings).forEach((h,i) => {
        if (!h.id) h.id = 'jump-' + i;
        const a = document.createElement('a'); a.href = '#' + h.id; a.textContent = h.textContent;
        jumps.append(a);
      });
    }
    if (target) {
      const line = document.createElement('div'), span = document.createElement('span');
      span.className = 'translation-label'; line.className = 'source-line wrap';
      line.append(span,original);
      if (legal) legal.before(line); else target.after(line);
      original.onclick = () => {
        raw = !raw; apply(raw ? source : language);
      };
    }
    window.addEventListener('storage', e => { if (e.key === 'nado.ui.locale.v1' || e.key === null) choose(loc.get()); });
    window.addEventListener('languagechange', () => { if (loc.choice() === 'auto') choose(loc.get()); });
    if (!['ko','en'].includes(initial) || (legal && initial !== source)) choose(initial);
    else apply(initial);
  }
  return { init, refresh, change, mapped, open, start:initial === 'ko' ? 'ko' : 'en' };
})();
