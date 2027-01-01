// 자막 꾸미기 화면 (2027-01-01 대표님 "자막 효과·글꼴을 나도메모, 라이트, 나도보드 모두에", 이음 시안).
// 나도메모([자막 모양] 창)와 나도보드 라이트([영상 보기] 창)가 한 벌로 쓴다. 크레딧 없음.
// - 이 파일은 화면만 그리고 바뀐 값은 부른 쪽(change)에 돌려준다. 셈은 caption-fx.js, 그리기와 글꼴 받기는 memo-fx.js라 미리보기와 저장이 같은 그림이다
// - 누르면 바로 들어가고 그 자리에서 재생된다([적용]·[취소] 없음). 바꾼 뒤 6초 동안 [되돌리기]
// - 자막 글은 영상의 대사라 여기서 고치지 않는다(고치면 목소리와 달라짐)
// - 값이 없는 예전 영상(value가 null)은 아무것도 누르지 않으면 지금 모양 그대로 남는다
'use strict';
const MemoCap = (() => {
  const C = window.NadoCaption;
  const ICON = { // 이음 시안의 그림
    none: '<circle cx="26" cy="15" r="10"/><path d="M19 22L33 8"/>',
    soft: '<text x="26" y="23" opacity=".62">가</text>',
    lift: '<text x="22" y="23">가</text><path d="M38 25V6M34 10L38 6L42 10"/>',
    pop: '<text x="26" y="23">가</text><path d="M12 12L8 8M40 12L44 8M12 18H6M40 18H46"/>',
    burst: '<path d="M26 2L31 9L44 5L39 14L48 21L34 20L31 28L24 22L13 27L15 18L4 13L16 10L15 4L23 8Z"/><path d="M26 11V16M26 20V20.3"/>',
    split: '<path d="M21 4L17 13L22 14L16 26H5V4Z M32 4L27 15L32 16L28 26H46V4Z"/>',
    spin: '<path d="M38 15A12 12 0 1 1 32 5M37 2L38 10L30 10"/><text x="26" y="20" style="font-size:13px">가</text>',
    fly: '<path d="M12 23L40 5L34 24L25 19L20 23L21 16L40 5M6 25H12M5 19H10"/>',
    // 네 방향 나타나기: 자막 상자와 드러나는 방향(글자가 없어 언어와 상관없음)
    revealLR: '<rect x="7" y="3" width="38" height="24" rx="4"/><path d="M15 15H37M31 9L37 15L31 21"/>',
    revealRL: '<rect x="7" y="3" width="38" height="24" rx="4"/><path d="M37 15H15M21 9L15 15L21 21"/>',
    revealTB: '<rect x="7" y="3" width="38" height="24" rx="4"/><path d="M26 8V22M20 16L26 22L32 16"/>',
    revealBT: '<rect x="7" y="3" width="38" height="24" rx="4"/><path d="M26 22V8M20 14L26 8L32 14"/>',
  };
  const SLOTS = ['enter', 'stress', 'exit'], TABS = ['move', 'font', 'place'], POS = ['top', 'middle', 'bottom', 'free'], SIZES = [100, 130, 160];
  const UNDO = 6000, LEN = 2.4; // 되돌리기 줄이 남는 시간(ms), 영상이 없을 때 보기 자막의 길이(초)
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const HERE = document.currentScript?.src || document.baseURI;

  /* 한 번 재생할 구간들(자막 처음에서 잰 초): 앞쪽(등장·강조)과 뒤쪽(퇴장)만 보여 주고, 둘이 가까우면 자막을 통째로. 움직임이 없으면 빈 줄.
     rest: 재생을 마친 뒤 멈춰 둘 때(글이 온전히 보이는 때) */
  function plan(st, len) {
    const head = Math.max(st.enter?.[1] || 0, st.stress ? (st.stress[1] || 0) + (st.stress[2] || 0) : 0), tail = st.exit?.[1] || 0;
    const a = head ? Math.min(len, head + 0.7) : 0, b = tail ? Math.max(0, len - tail - 0.8) : len;
    const play = !head && !tail ? [] : !tail ? [[0, a]] : !head ? [[b, len]] : b <= a + 0.3 ? [[0, len]] : [[0, a], [b, len]];
    return { play, rest: clamp(Math.max(head, len / 2), 0, Math.max(0, len - tail - 0.1)) };
  }
  /* 값 바꾸기. line이 -1(간편)이면 모든 줄에: 줄마다 따로 고친 것 가운데 이번에 고른 칸은 지운다(움직임이면 등장·강조·퇴장, 글꼴이면 그 글꼴).
     0부터(세부)면 그 줄에만 적는다(없음은 null로 적어 모든 줄의 값을 가림). patch가 null이면 그 줄을 처음 모양으로 */
  function mix(st, line, patch) {
    const one = { ...st.one };
    if (!patch) delete one[line];
    else if (line >= 0) one[line] = { ...one[line], ...Object.fromEntries(Object.entries(patch).map(([k, x]) => [k, x ?? null])) };
    else for (const i of Object.keys(one)) { const left = Object.fromEntries(Object.entries(one[i]).filter(([k]) => !(k in patch))); if (Object.keys(left).length) one[i] = left; else delete one[i]; }
    return JSON.parse(JSON.stringify({ ...st, ...(line < 0 ? patch : {}), one: Object.keys(one).length ? one : undefined })); // 빈 칸은 적지 않음
  }
  // 영상이 없을 때(또는 열지 못했을 때) 영상 대신 가는 시계
  function still() {
    let at = 0, from = 0, on = false;
    const now = () => on ? Math.min(LEN, at + (performance.now() - from) / 1000) : at;
    return { get currentTime() { return now(); }, set currentTime(x) { at = x; from = performance.now(); }, get paused() { return !on; }, get ended() { return on && now() >= LEN; }, duration: LEN, videoWidth: 720, videoHeight: 1280,
      play() { from = performance.now(); on = true; return Promise.resolve(); }, pause() { at = now(); on = false; } };
  }

  /* 화면 한 벌. 돌려줌: { node, stop(), value(), show(), caps(켬) }
     ui: { el, t } · clip: { blob, start, end } 또는 null · rows: 이 영상의 자막 줄(MemoFx.rows) · value: 지금 값(cap) 또는 null
     change(값): 바뀔 때마다 부름(되돌려 예전 영상의 처음으로 가면 null) · full: 미리보기를 화면 가득 보는 단추 · caps: 자막을 얹을지 · auto: 열자마자 영상 전체를 소리와 함께
     fine: [세부 조정]을 함께 보일지(라이트). 자막 한 줄만 움직임·글꼴·시간을 따로 바꾸고 cap.one[줄 번호]에 적는다. 간편에서 움직임이나 글꼴을 고르면 모든 줄의 그 칸을 덮는다 */
  function make({ ui, clip = null, rows = [], value = null, change = () => {}, full = false, caps = true, auto = false, fine = false }) {
    const { el, t } = ui, ko = /^ko/.test(document.documentElement.lang || 'ko');
    let v = value, tab = 'move', lang = 'ko', alive = true, ready = false, seg = null, rest = 0, dur = LEN, from = 0, list = [], W = 720, H = 1280, timer = 0, drag = null;
    let line = -1; // [세부 조정]에서 고치는 줄. -1이면 간편 조정(모든 줄)
    const miss = new Set(), look = () => MemoFx.styleOf(v), cur = () => MemoFx.fresh(v || MemoFx.style()), own = () => line < 0 ? cur() : MemoFx.lineOf(cur(), line), lookOf = c => MemoFx.lineOf(look(), list.indexOf(c));

    // ---- 미리보기: 영상 위에 자막만 얹음 ----
    let k = still(), url = '';
    const video = clip ? el('video', { playsinline: true, preload: 'auto' }) : null;
    const cv = el('canvas', { 'aria-label': t('cap.prev'), role: 'img' }), g = cv.getContext('2d');
    const stage = el('div', { class: 'cap-stage' }, video, cv);
    const key = el('button', { type: 'button', class: 'cap-key', 'data-tip-key': 'tip.capPlay', on: { click: () => playAll() } });
    const seek = el('input', { type: 'range', min: '0', max: '1000', step: '1', value: '0', 'aria-label': t('cap.seek'), 'data-tip-key': 'tip.capSeek', on: { input: () => { seg = null; k.pause(); k.currentTime = from + dur * seek.value / 1000; } } });
    const time = el('span', { class: 'muted cap-time' });
    const wide = full && stage.requestFullscreen ? el('button', { type: 'button', class: 'cap-tab', text: t('cap.full'), 'data-tip-key': 'tip.capFull', on: { click: () => { stage.requestFullscreen().catch(() => {}); } } }) : null;
    const tt = () => k.currentTime - from;
    const setup = () => { // 영상 길이와 크기를 안 뒤
      from = clip && k === video ? clip.start || 0 : 0; dur = Math.max(0.1, (k === video ? Math.min(k.duration, clip.end ?? k.duration) : k.duration) - from);
      const q = Math.min(1, 720 / Math.min(k.videoWidth || 720, k.videoHeight || 1280)); W = cv.width = Math.round((k.videoWidth || 720) * q); H = cv.height = Math.round((k.videoHeight || 1280) * q);
      stage.style.aspectRatio = W + '/' + H; stage.style.setProperty('--ratio', String(W / H));
      list = rows.length ? MemoFx.cues(rows, dur) : [{ kind: 'line', who: '', text: t('cap.sample'), t0: 0, t1: Math.min(dur, LEN) }];
      ready = true;
    };
    const icon = on => on ? '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M4 2H8V18H4Z M12 2H16V18H12Z"/></svg>' : '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M4 2L18 10 4 18Z"/></svg>';
    let was = null;
    const tick = () => {
      if (!alive) return;
      if (ready) {
        if (seg && !k.seeking && (k.ended || !k.paused && tt() >= seg[0][1])) {
          seg.shift();
          if (seg.length) k.currentTime = from + seg[0][0]; else { seg = null; k.pause(); k.currentTime = from + rest; }
        } else if (!seg && !k.paused && tt() >= dur) k.pause();
        g.clearRect(0, 0, W, H); if (caps) MemoFx.paint(g, list, tt(), W, H, look());
        const on = !k.paused && !k.ended, s = clamp(tt(), 0, dur);
        if (on !== was) { was = on; key.innerHTML = icon(on); key.setAttribute('aria-label', t(on ? 'cap.pause' : 'cap.play')); }
        if (document.activeElement !== seek || on) seek.value = String(Math.round(s / dur * 1000));
        time.textContent = s.toFixed(1) + ' / ' + t('tr.sec', { s: dur.toFixed(1) });
      }
      requestAnimationFrame(tick);
    };
    const calm = c => c.t0 + plan(lookOf(c), c.t1 - c.t0).rest; // 그 자막의 글이 온전히 보이는 때
    const play = () => { const mine = seg, p = k.play(); if (p?.catch) p.catch(() => { if (seg !== mine || !k.paused) return; seg = null; }); }; // 그사이 다른 것을 골랐으면 지나감
    function playAll() { // 재생 단추: 영상 전체를 소리와 함께
      if (!ready) return; seg = null;
      if (!k.paused && !k.ended) return k.pause();
      if (k.ended || tt() >= dur - 0.05) k.currentTime = from;
      k.muted = false; play();
    }
    function show() { // 고른 것을 지금 자막에서 한 번 보여 줌(소리 없이)
      if (!ready) return;
      const c = list[line] || MemoFx.cueAt(list, tt()) || list[0], p = plan(lookOf(c), c.t1 - c.t0); rest = calm(c);
      if (!p.play.length || matchMedia('(prefers-reduced-motion: reduce)').matches) { seg = null; k.pause(); k.currentTime = from + rest; return; }
      seg = p.play.map(([a, b]) => [c.t0 + a, c.t0 + b]); k.muted = true; k.currentTime = from + seg[0][0]; play();
    }

    // ---- 값 바꾸기와 되돌리기 ----
    const back = el('div', { class: 'cap-back', role: 'status' });
    const note = (...x) => { clearTimeout(timer); back.replaceChildren(...x); };
    function put(next, word, old = v) {
      const memory = MemoFx.remembered();
      v = next; MemoFx.setStyle(next); change(next); paint();
      note(el('span', { text: word }), el('button', { type: 'button', class: 'cap-tab', text: t('my.undo'), 'data-tip-key': 'tip.capUndo', on: { click: () => { note(); v = old; MemoFx.putBack(memory); change(old); paint(); show(); } } }));
      timer = setTimeout(() => back.replaceChildren(), UNDO);
    }
    const edit = (patch, word, old) => put(mix(cur(), line, patch), word, old);
    const mixed = ks => line < 0 && Object.values(v?.one || {}).some(x => ks.some(k => k in x)); // 줄마다 다른 값이 있어 간편에서 하나로 말할 수 없음

    // ---- 세 칸 ----
    const body = el('div', { class: 'cap-body', role: 'tabpanel' });
    const tabs = el('div', { class: 'cap-tabs', role: 'tablist' }, ...TABS.map(x => el('button', { type: 'button', role: 'tab', 'data-k': x, text: t('cap.tab.' + x), 'data-tip-key': 'tip.cap.tab.' + x, on: { click: () => { tab = x; paint(); } } })));
    const chip = (text, on, hint, click) => el('button', { type: 'button', class: 'cap-chip', text, 'aria-pressed': on ? 'true' : 'false', 'data-tip-key': hint, on: { click } });
    const fontName = f => ko || f.lang === 'en' ? f.name : f.family.replace('NadoG ', '');
    function move() {
      const now = mixed(SLOTS) ? null : C.setOf(own()), grid = el('div', { class: 'cap-grid' }, ...C.SETS.map(s => {
        const b = el('button', { type: 'button', class: 'cap-pick', 'aria-pressed': now === s.id ? 'true' : 'false', 'data-tip-key': 'tip.cap.mo.' + s.id, on: { click: () => { edit({ enter: undefined, stress: undefined, exit: undefined, ...C.valuesOf(s.id) }, t('cap.mo.' + s.id)); show(); } } });
        b.innerHTML = '<svg viewBox="0 0 52 30" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' + (ko ? ICON[s.id] : ICON[s.id].replaceAll('가', 'A')) + '</svg>';
        b.append(el('span', { text: t('cap.mo.' + s.id) })); return b;
      }));
      return [grid, el('p', { class: 'muted', text: now ? t('cap.why.' + now) : t('cap.mine') }), ...(line < 0 ? [] : [enter(), ...secs()])];
    }
    // 세부: 나타나는 모습만 따로 고른다(강조와 퇴장은 그대로). 이름과 처음 시간은 묶음(SETS)의 것
    function enter() {
      const now = own().enter?.[0] || '', list = C.SETS.filter(s => s.v.enter), name = t('cap.slot.pick');
      const pick = el('select', { 'aria-label': name, 'data-tip-key': 'tip.cap.slot.pick', on: { change: () => { const s = list.find(x => x.v.enter[0] === pick.value); edit({ enter: s ? C.valuesOf(s.id).enter : undefined }, name + ': ' + t('cap.mo.' + (s ? s.id : 'none'))); show(); } } },
        el('option', { value: '', text: t('cap.mo.none') }), ...list.map(s => el('option', { value: s.v.enter[0], text: t('cap.mo.' + s.id) })));
      pick.value = now; return el('label', { class: 'cap-row' }, el('span', { text: name }), pick);
    }
    // 세부: 지금 줄에 들어 있는 등장·강조·퇴장의 시간. 자막보다 길면 그릴 때 저절로 줄어든다
    function secs() {
      const now = own(), rowsOf = SLOTS.filter(k => now[k]).map(k => {
        const at = now[k].length - 1, name = t('cap.slot.' + k), say = el('span', { class: 'muted' }), show1 = x => { say.textContent = t('tr.sec', { s: (+x).toFixed(1) }); };
        const r = el('input', { type: 'range', min: '0.1', max: '1.5', step: '0.1', value: String(now[k][at]), 'aria-label': name, 'data-tip-key': 'tip.cap.slot.' + k, on: { input: () => show1(r.value), change: () => { const x = [...now[k]]; x[at] = +r.value; edit({ [k]: x }, name + ' ' + say.textContent); show(); } } });
        show1(now[k][at]); return el('label', { class: 'cap-row' }, el('span', { text: name }), r, say);
      });
      return rowsOf.length ? rowsOf : [el('p', { class: 'muted', text: t('cap.noSecs') })];
    }
    function font() {
      const now = own(), at = mixed([lang]) ? null : lang === 'ko' ? now.ko : now.en;
      const one = f => {
        const id = f ? f.id : '', b = el('button', { type: 'button', class: 'cap-face', 'aria-pressed': at === id ? 'true' : 'false', 'data-tip-key': 'tip.capFace', on: { click: () => pickFont(id, f ? fontName(f) : t(lang === 'ko' ? 'cap.fontBase' : 'cap.enSame')) } }, el('small', { text: f ? fontName(f) : t(lang === 'ko' ? 'cap.fontBase' : 'cap.enSame') }));
        if (f) { const pic = el('i', { 'aria-hidden': 'true' }), u = 'url("' + new URL('fonts/pic/' + f.pic, HERE).href + '")'; pic.style.webkitMaskImage = u; pic.style.maskImage = u; b.append(pic); }
        if (f && miss.has(f.name)) b.append(el('small', { class: 'cap-miss', text: t('cap.fontMiss') }));
        return b;
      };
      return [el('div', { class: 'cap-row' }, ...['ko', 'en'].map(x => chip(t('cap.lang.' + x), lang === x, 'tip.cap.lang.' + x, () => { lang = x; paint(); }))),
        el('div', { class: 'cap-faces' }, one(null), ...C.FONTS.filter(f => f.lang === lang).map(one)), el('p', { class: 'muted', text: t(at === null ? 'cap.mineFont' : lang === 'ko' ? 'cap.koNote' : 'cap.enNote') })];
    }
    async function pickFont(id, word) {
      edit({ [lang]: id }, word); show();
      const mine = v, bad = await MemoFx.fontReady(look()); if (!alive || v !== mine) return;
      for (const f of C.FONTS) if (f.id === id || f.id === 'pretendard') miss.delete(f.name);
      for (const x of bad) miss.add(x);
      if (tab === 'font') paint();
    }
    function place() {
      const now = cur(), out = el('span', { class: 'muted', text: now.size + '%' }); let old;
      const size = el('input', { type: 'range', min: '60', max: '160', step: '10', value: String(now.size), 'aria-label': t('cap.size'), 'data-tip-key': 'tip.capSize', on: {
        input: () => { if (old === undefined) old = v; v = { ...cur(), size: +size.value }; out.textContent = size.value + '%'; },
        change: () => { const o = old === undefined ? v : old; old = undefined; edit({ size: +size.value }, t('cap.size') + ' ' + size.value + '%', o); } } });
      return [el('div', { class: 'cap-row' }, ...POS.map(p => chip(t('cap.pos.' + p), now.pos === p, 'tip.capPos.' + p, () => edit({ pos: p }, t('cap.pos.' + p))))),
        el('p', { class: 'muted', text: t('cap.dragNote') }),
        el('div', { class: 'cap-row' }, ...SIZES.map(s => chip(t('cap.size.' + s), now.size === s, 'tip.cap.size.' + s, () => edit({ size: s }, t('cap.size.' + s))))),
        el('label', { class: 'cap-row' }, el('span', { text: t('cap.size') }), size, out)];
    }
    // ---- 간편 조정과 세부 조정 ----
    const top = el('div', { class: 'cap-fine' });
    const go = i => { line = i; if (i >= 0 && tab === 'place') tab = 'move'; note(); paint(); show(); };
    function head() {
      if (!fine || !rows.length) return [];
      const n = rows.length, st = v?.one?.[line], step = (to, k) => { const b = el('button', { type: 'button', class: 'cap-chip', text: t('cap.' + k), 'data-tip-key': 'tip.cap.' + k, on: { click: () => go(to) } }); b.disabled = to < 0 || to >= n; return b; };
      const out = [el('div', { class: 'cap-row' }, chip(t('cap.easy'), line < 0, 'tip.cap.easy', () => go(-1)), chip(t('cap.fine'), line >= 0, 'tip.cap.fine', () => { if (line < 0) go(Math.max(0, list.indexOf(MemoFx.cueAt(list, tt())))); }))];
      if (line < 0) return out;
      const reset = el('button', { type: 'button', class: 'cap-tab', text: t('cap.reset'), 'data-tip-key': 'tip.cap.reset', on: { click: () => { edit(null, t('cap.reset')); show(); } } }); reset.disabled = !st;
      if (n > 1) out.push(el('div', { class: 'cap-row' }, step(line - 1, 'prev1'), el('span', { class: 'muted', text: line + 1 + ' / ' + n }), step(line + 1, 'next1')));
      out.push(el('div', { class: 'cap-row' }, el('span', { class: 'cap-line', text: rows[line].text }), reset)); return out;
    }
    const paint = () => {
      for (const b of tabs.children) b.hidden = line >= 0 && b.dataset.k === 'place'; // 자리와 크기는 모든 줄이 함께
      const spot = top.contains(document.activeElement) ? [...top.querySelectorAll('button')].indexOf(document.activeElement) : -1;
      top.replaceChildren(...head()); if (spot >= 0) top.querySelectorAll('button')[spot]?.focus({ preventScroll: true });
      for (const b of tabs.children) b.setAttribute('aria-selected', b.dataset.k === tab ? 'true' : 'false');
      stage.classList.toggle('drag', tab === 'place'); // 끌어서 옮기기는 [자리와 크기]에서만(다른 칸에서 화면을 밀다 자막이 옮겨지지 않게)
      const focus = body.contains(document.activeElement) ? [...body.querySelectorAll('button,input,select')].indexOf(document.activeElement) : -1;
      body.replaceChildren(...{ move, font, place }[tab]());
      if (focus >= 0) body.querySelectorAll('button,input,select')[focus]?.focus({ preventScroll: true });
    };
    const point = e => { const r = cv.getBoundingClientRect(); v = { ...cur(), pos: 'free', x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) }; };
    cv.addEventListener('pointerdown', e => { if (tab !== 'place') return; drag = { old: v }; seg = null; k.pause(); if (ready) k.currentTime = from + calm(MemoFx.cueAt(list, tt()) || list[0]); cv.setPointerCapture?.(e.pointerId); point(e); e.preventDefault(); });
    cv.addEventListener('pointermove', e => { if (drag) point(e); });
    cv.addEventListener('pointerup', () => { if (drag) { const { old } = drag; drag = null; edit({}, t('cap.pos.free'), old); } });
    cv.addEventListener('pointercancel', () => { if (drag) { v = drag.old; drag = null; } });

    const node = el('div', { class: 'cap-panel' }, el('div', { class: 'cap-view' }, stage, el('div', { class: 'cap-bar' }, key, seek, time, wide)),
      el('div', { class: 'cap-side' }, top, tabs, body, back, rows.length ? null : el('p', { class: 'muted', text: t('cap.noRows') })));
    paint(); void MemoFx.fontReady(look()).then(bad => { for (const x of bad) miss.add(x); if (alive && bad.length && tab === 'font') paint(); });
    if (video) {
      video.onloadedmetadata = () => { if (!alive) return; k = video; setup(); auto ? playAll() : show(); };
      video.onerror = () => { if (!alive || ready) return; video.remove(); setup(); show(); }; // 영상을 못 열면 바탕 없이 모양만
      url = URL.createObjectURL(clip.blob); video.src = url;
    } else { setup(); show(); }
    requestAnimationFrame(tick);
    return { node, show, value: () => v, caps(on) { caps = !!on; },
      stop() { if (!alive) return; alive = false; clearTimeout(timer); k.pause(); if (video) { video.removeAttribute('src'); video.load(); } if (url) URL.revokeObjectURL(url); } };
  }

  // 나도메모의 [자막 모양] 창. [닫기]만 있다(고른 것은 이미 들어가 있음). 돌려줌: 마지막 값
  async function panel({ ui, note = '', ...o }) {
    const m = make({ ui, ...o });
    try { await ui.dialog({ title: ui.t('cap.style'), guide: MemoFx.how(ui, 'cap'), extra: ui.el('div', {}, m.node, note ? ui.el('p', { class: 'muted', text: note }) : null), buttons: [{ key: 'set.close', tip: 'tip.close', value: null }] }); }
    finally { m.stop(); }
    return m.value();
  }
  return { make, panel, plan, mix };
})();
if (typeof window !== 'undefined') window.MemoCap = MemoCap;
