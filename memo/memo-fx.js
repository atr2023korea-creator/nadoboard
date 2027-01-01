// 나도메모 자막·장면 전환 (12-29 대표님 "드라마 뿐만아니라 릴스에도 넣어야지. 영어 무료 폰트 이쁜것도 몇개 추가하고. 위치도 편집 가능 하게.
// 그리고 숏드라마에 합치기 할 때 영상 전환 레퍼런스 넣고 페이드 아웃이나 뭐 몇가지 고를 수 있게 하자", 총괄28).
// 숏폼 드라마(drama.js 이어 붙이기)와 릴스(index.html 저장·공유)가 같이 쓴다. 크레딧 없음: 모두 이 폰 안에서 canvas로 그린다.
// - 자막: 장면 단위(받아쓰기 AI 없음). 모양은 PC 영상편집기 drawSubs 띠 자막(흰 글자·검은 테두리, 내레이션은 어두운 띠), .srt는 PC animatic-core toSrt·subText 꼴
// - 굽기와 미리보기는 같은 draw()를 쓴다 → 고른 글꼴·위치·크기·움직임이 똑같이 나온다
// - 글꼴은 모두 SIL OFL 1.1(상업 이용 가능), fonts/OFL-*.txt·fonts/README.txt
// - 01-01 자막 움직임과 한글 글꼴: 셈과 글꼴 이름, 대사를 줄로 나누는 셈은 세 제품이 함께 쓰는 caption-fx.js(NadoCaption, 나도보드 video/caption-fx.js의 사본이라 여기서 고치지 않음).
//   꾸미는 화면은 caption-panel.js. 라이트(lite/lite.js)도 이 파일을 함께 부른다
'use strict';
const MemoFx = (() => {
  const cap = window.NadoCaption;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, Number.isFinite(+v) ? +v : a));

  // ---- 글꼴 ----
  let baseFam = '';
  const base = () => baseFam || (baseFam = getComputedStyle(document.body).fontFamily || 'sans-serif');
  const HERE = document.currentScript?.src || document.baseURI; // 이 파일이 있는 memo 폴더(라이트에서 불러도 같은 글꼴 파일을 가리키게)
  const urlOf = file => new URL(/^Pretendard-Bold/.test(file) ? '../lite/fonts/' + file : /^Pretendard/.test(file) ? file : 'fonts/' + file, HERE).href;
  // 값(cap)이 없는 예전 영상(style().en 없음)은 예전 이름과 차례 그대로: 영어 글꼴 하나 뒤에 기본 글꼴
  const famOf = st => st.en != null ? cap.family(st.ko, st.en, base()) : cap.fontOf(st.font, 'en') ? '"NadoCap-' + st.font + '", ' + base() : base();
  const loaded = new Map();
  const load = (key, family, file, more) => { // 한 번 받으면 다시 받지 않음. 못 받으면 다음에 다시 받게 지움. 돌려줌: 받았는지
    if (!loaded.has(key)) loaded.set(key, new FontFace(family, 'url("' + urlOf(file) + '")', more).load().then(x => { document.fonts.add(x); return true; }).catch(() => { loaded.delete(key); return false; }));
    return loaded.get(key);
  };
  // 이 모양에 쓰는 글꼴을 모두 받을 때까지 기다림. 돌려줌: 받지 못한 글꼴 이름들(그 글꼴은 기본 글꼴로 그려진다)
  async function fontReady(st) {
    if (typeof FontFace === 'undefined') return [];
    if (st.en == null) { const f = cap.fontOf(st.font, 'en'); if (f) await load('old:' + f.id, 'NadoCap-' + f.id, f.faces[0][1], { weight: '100 900' }); return []; }
    const all = [st, ...Object.values(st.one || {})], list = [...new Set([...all.flatMap(x => [cap.fontOf(x.ko, 'ko'), cap.fontOf(x.en, 'en')]), all.some(x => x.ko && x.ko !== 'pretendard') ? cap.fontOf('pretendard', 'ko') : null])].filter(Boolean); // 프리텐다드: 한글 글꼴에 빠진 글자
    const got = await Promise.all(list.map(f => load(f.id, f.family, f.faces[0][1], { weight: f.faces[0][0], ...(f.lang === 'en' ? { unicodeRange: cap.LATIN } : {}) })));
    return list.filter((f, i) => !got[i]).map(f => f.name);
  }

  // ---- 모양: 영상마다 cap = { ko, en, enter, stress, exit, pos, x, y, size } (릴스는 저장소 줄, 드라마는 draft.cap, 라이트는 c.film.cap) ----
  // cap이 없는 예전 영상은 style(): 이 폰에 기억한 글꼴·위치·크기만(움직임·한글 글꼴 없음, 지금까지와 같은 그림). 새 영상은 fresh()로 마지막에 고른 값에서 시작하고, 처음은 움직임 없음
  const POS = ['bottom', 'middle', 'top'];
  const DEF = { font: 'base', pos: 'bottom', x: 0.5, y: 0.85, size: 100 };
  const tidy = s => { if (!POS.includes(s.pos) && s.pos !== 'free') s.pos = 'bottom'; s.size = clamp(s.size, 60, 160); return s; };
  let home = null; // 기억하는 자리 { prefs, save }: 없으면 나도메모의 prefs. 라이트는 자기 것을 넘긴다
  const mem = () => home || { prefs, save: savePrefs };
  const keepAt = x => { home = x; };
  const remembered = () => mem().prefs.capStyle, putBack = x => { mem().prefs.capStyle = x; mem().save(); }; // 꾸미기 화면의 [되돌리기]
  const style = () => { const c = remembered() || {}, s = { ...DEF }; for (const k of Object.keys(DEF)) if (c[k] != null) s[k] = c[k]; if (!cap.fontOf(s.font, 'en')) s.font = 'base'; return tidy(s); };
  const full = c => tidy({ ...DEF, ...c, font: undefined, ko: cap.fontOf(c.ko, 'ko') ? c.ko : '', en: cap.fontOf(c.en, 'en') ? c.en : '' });
  const styleOf = c => c && typeof c === 'object' ? full(c) : style();
  // 한 줄만 따로 고친 값(라이트의 [세부 조정]): cap.one = { 줄 번호: { ko, en, enter, stress, exit } }. 적힌 칸만 그 줄에서 먼저 쓰고, null은 '없음'이다
  const lineOf = (st, i) => st.one?.[i] ? { ...st, ...st.one[i] } : st;
  const fresh = (c = remembered() || {}) => full({ ...c, en: c.en ?? c.font });
  const setStyle = s => putBack({ ...s, one: undefined, font: s.en || 'base' }); // font: 값이 없는 예전 영상이 쓰는 칸
  const on = () => mem().prefs.drSubs !== false; // [자막 넣기] 기본 켬 (드라마·릴스 같은 값)
  const setOn = v => { mem().prefs.drSubs = !!v; mem().save(); };

  // 대사 칸 → 자막 줄 → 시각: 공통 파일의 셈
  const { rows, show, srtText } = cap;
  // 줄에 span([0~1, 0~1], 영상에서 그 컷의 몫)이 있으면(라이트의 여러 컷 영상) 그 안에서만 나눈다. 대사 없는 컷에서는 자막이 비고, 마지막 컷의 줄만 끝까지 남는다
  const cues = (list, dur) => {
    if (!list.some(r => r.span)) return cap.cues(list, dur);
    const out = [];
    for (let i = 0; i < list.length;) {
      const s = list[i].span, one = []; while (i < list.length && list[i].span === s) one.push(list[i++]);
      const a = s ? s[0] * dur : 0, b = s ? s[1] * dur : dur, got = cap.cues(one, b - a).map(c => ({ ...c, t0: a + c.t0, t1: a + c.t1 }));
      if (b >= dur - 0.01) got[got.length - 1].hold = true; out.push(...got);
    }
    return out;
  };
  const cueAt = (list, tt) => list[0]?.span ? list.find(x => tt >= x.t0 && (tt < x.t1 || x.hold)) || null : cap.cueAt(list, tt);

  // ---- 자막 그리기 (굽기·미리보기 같은 함수). 돌려주는 값: 글자 상자 {x,y,w,h} ----
  function wrap(ctx, text, maxW) {
    const out = [];
    for (const para of String(text).split('\n')) { let line = ''; for (const ch of [...para]) { if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ch.trimStart(); } else line += ch; } out.push(line); }
    return out;
  }
  // tt: 영상 안의 초. 주면 그때의 움직임까지 그린다(안 주면 글만)
  let layer = null; // 움직이는 자막을 먼저 그려 두는 한 장
  function draw(ctx, cue, W, H, st = style(), tt = null) {
    const U = Math.min(W, H) / 720, k = clamp(st.size, 60, 160) / 100, lh = 46 * U * k, fs = 36 * U * k, pad = 8 * U, edge = 7 * U * k;
    const moves = tt != null && st.en != null, wide = moves && st.stress ? 0.75 : 0.86; // 커지는 강조는 화면 안에 커질 자리를 남김
    const pen = g => { g.textAlign = 'center'; g.lineJoin = 'round'; g.textBaseline = 'top'; g.globalAlpha = 1; g.font = `600 ${fs}px ${famOf(st)}`; };
    ctx.save(); pen(ctx);
    const lines = wrap(ctx, show(cue), W * wide), h = lines.length * lh, bw = Math.max(...lines.map(l => ctx.measureText(l).width));
    const free = st.pos === 'free';
    const cx = free ? clamp(st.x * W, Math.min(W / 2, bw / 2 + pad), Math.max(W / 2, W - bw / 2 - pad)) : W / 2;
    let y = free ? st.y * H - h / 2 : st.pos === 'top' ? H * 0.07 : st.pos === 'middle' ? H * 0.32 - h / 2 : H - 44 * U - h; // PC 편집기와 같은 자리
    y = clamp(y, pad, Math.max(pad, H - h - pad));
    const band = cue.kind === 'narr', box = band ? { x: cx - W * 0.45, y: y - 10 * U, w: W * 0.9, h: h + 20 * U } : { x: cx - bw / 2, y, w: bw, h }; // 내레이션은 어두운 띠까지 한 덩어리로 움직임
    const write = g => {
      if (band) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(box.x, box.y, box.w, box.h); }
      let yy = y; for (const l of lines) { g.lineWidth = edge; g.strokeStyle = '#000'; g.strokeText(l, cx, yy); g.fillStyle = '#fff'; g.fillText(l, cx, yy); yy += lh; }
    };
    const env = { W, H, U, box }, p = moves ? cap.at(st, tt - cue.t0, cue.t1 - cue.t0, env) : null;
    if (!p) write(ctx);
    ctx.restore();
    if (p && p.a > 0) {
      layer = layer || document.createElement('canvas'); if (layer.width !== W || layer.height !== H) { layer.width = W; layer.height = H; }
      const g = layer.getContext('2d'); g.clearRect(0, 0, W, H); pen(g); write(g); cap.put(ctx, layer, p, box, env);
    }
    return { x: cx - bw / 2, y, w: bw, h };
  }

  // 그 때(tt, 영상 안의 초)에 보일 자막을 찾아 그림. 이어 붙이기·자막 굽기·미리보기가 모두 이 한 곳을 지난다
  const paint = (ctx, list, tt, W, H, st) => { const c = list.length ? cueAt(list, tt) : null; if (c) draw(ctx, c, W, H, st ? lineOf(st, list.indexOf(c)) : st, tt); };

  // ---- 접는 사용법 (창 제목 오른쪽의 [사용법 ▾], 나도메모와 라이트가 함께 씀). 처음에는 접혀 있고, 같은 창에서 펼쳐 고른 것과 재생 위치가 그대로다 ----
  // name: 문구 how.<name>.t(제목) · .1 · .2 · .3 · .n(아래 한 줄) · .m([더 자세히], ui.more일 때만). 돌려줌: { btn, box } 창이 제목 줄과 그 아래에 넣는다
  let hows = 0;
  function how({ el, t, more = false }, name) {
    const id = 'how-' + ++hows;
    const fold = (node, open, close) => {
      const b = el('button', { type: 'button', class: 'how-btn', text: t(open) + ' ▾', 'aria-expanded': 'false', 'aria-controls': node.id, 'data-tip-key': 'tip.' + open, on: { click: () => { node.hidden = !node.hidden; b.setAttribute('aria-expanded', String(!node.hidden)); b.textContent = node.hidden ? t(open) + ' ▾' : t(close) + ' ▴'; } } });
      return b;
    };
    const say = k => t('how.' + name + '.' + k), extra = more ? el('p', { id: id + '-more', text: say('m') }) : null; if (extra) extra.hidden = true;
    const box = el('section', { id, class: 'how-box', 'aria-label': say('t') }, el('b', { text: say('t') }), el('ol', {}, ...['1', '2', '3'].map(k => el('li', { text: say(k) }))), el('p', { text: say('n') }), extra ? fold(extra, 'how.more', 'how.close') : null, extra);
    box.hidden = true;
    return { btn: fold(box, 'how.open', 'how.close'), box };
  }

  // ---- .srt ----
  const srtTime = x => { const ms = Math.round(x * 1000), p = (n, w) => String(n).padStart(w, '0'); return p(Math.floor(ms / 3600000), 2) + ':' + p(Math.floor(ms / 60000) % 60, 2) + ':' + p(Math.floor(ms / 1000) % 60, 2) + ',' + p(ms % 1000, 3); };
  function srt(parts, gap = 0) { // parts: [{ rows, dur }], gap: 장면 사이에 넣은 검은 화면(초)
    const out = []; let t = 0;
    parts.forEach((p, i) => { for (const c of cues(p.rows, p.dur)) out.push(srtTime(t + c.t0) + ' --> ' + srtTime(t + c.t1) + '\n' + srtText(c)); t += p.dur + (i < parts.length - 1 ? gap : 0); });
    return out.map((x, i) => (i + 1) + '\n' + x + '\n').join('\n');
  }
  function saveText(text, name) {
    const href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })), a = el('a', { href, download: name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(href), 4000);
  }
  // 영상 파일의 길이와 한 장면(첫 그림, 미리보기 바탕용)
  function probe(blob, at = 0.3) {
    return new Promise((resolve, reject) => {
      const v = el('video', { playsinline: true, preload: 'auto', muted: true }), url = URL.createObjectURL(blob), cv = el('canvas', { width: 360, height: 640 });
      const end = (err, val) => { clearTimeout(timer); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); err ? reject(err) : resolve(val); };
      const timer = setTimeout(() => end(new Error('probe')), 10000);
      v.onerror = () => end(new Error('probe'));
      // 시각을 0으로 두면 seeked가 안 올 수 있어 0.05초 뒤를 봄
      v.onloadeddata = () => { v.currentTime = Math.min(Math.max(at, 0.05), Math.max(0.01, (v.duration || 1) - 0.05)); };
      v.onseeked = () => { try { cv.getContext('2d').drawImage(v, 0, 0, 360, 640); } catch { } end(null, { duration: v.duration, frame: cv }); };
      v.src = url;
    });
  }

  // ---- 장면 전환 (숏폼 드라마 이어 붙이기) ----
  // 없음 · 페이드 아웃/인(검게) · 크로스 디졸브 · 검은 화면(사이에 검은 화면을 더함) · 흰 플래시 · 슬라이드(왼쪽으로 밀기)
  const TR = ['none', 'fade', 'dissolve', 'black', 'flash', 'slide'];
  const SECS = [0.3, 0.5, 1, 1.5];
  const trOf = x => ({ k: TR.includes(x?.k) ? x.k : 'none', d: SECS.includes(+x?.d) ? +x.d : 0.5 });
  const outLen = (k, d) => k === 'fade' || k === 'flash' ? d / 2 : 0; // 앞 장면 끝에서 쓰는 시간
  const inLen = (k, d) => k === 'fade' || k === 'flash' ? d / 2 : k === 'dissolve' || k === 'slide' ? d : 0; // 다음 장면 처음에서 쓰는 시간
  const gapLen = (k, d) => k === 'black' ? d : 0; // 장면 사이에 더하는 시간 (영상 길이가 늘어남)
  function trOut(ctx, k, q, W, H) { // 앞 장면 위에 덮개 (q: 0 → 1)
    if (k !== 'fade' && k !== 'flash') return;
    ctx.save(); ctx.globalAlpha = clamp(q); ctx.fillStyle = k === 'fade' ? '#000' : '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  function trIn(ctx, k, q, W, H, cur, snap) { // 다음 장면(cur)을 그리고, 앞 장면 마지막 그림(snap)·덮개를 얹음 (q: 0 → 1)
    q = clamp(q);
    if (k === 'slide' && snap) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.drawImage(cur, (1 - q) * W, 0, W, H); ctx.drawImage(snap, -q * W, 0, W, H); return; }
    ctx.drawImage(cur, 0, 0, W, H);
    if (k === 'dissolve' && snap) { ctx.save(); ctx.globalAlpha = 1 - q; ctx.drawImage(snap, 0, 0, W, H); ctx.restore(); }
    else if (k === 'fade' || k === 'flash') { ctx.save(); ctx.globalAlpha = 1 - q; ctx.fillStyle = k === 'fade' ? '#000' : '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }
  // 전환 미리보기(레퍼런스): 장면 1 → 장면 2를 되풀이해서 보여 줌. 굽기와 같은 trOut·trIn을 씀. canvas가 화면에서 빠지면 멈춤
  function card(label, c1, c2, W, H) {
    const cv = el('canvas', { width: W, height: H }), g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, W, H);
    gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.92)'; g.font = `700 ${Math.round(W / 7)}px ${base()}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, W / 2, H / 2);
    return cv;
  }
  function trPlay(canvas, get) {
    const W = canvas.width, H = canvas.height, g = canvas.getContext('2d');
    const A = card(t('tr.s1'), '#3b6fd8', '#18284d', W, H), B = card(t('tr.s2'), '#e0864a', '#5a2416', W, H);
    let t0 = performance.now();
    const tick = now => {
      if (!canvas.isConnected) return;
      const { k, d } = trOf(get()), hold = 0.8, oL = outLen(k, d), gp = gapLen(k, d), iL = inLen(k, d), total = hold + oL + gp + iL + hold + 0.4;
      const tt = ((now - t0) / 1000) % total;
      if (tt < hold + oL) { g.drawImage(A, 0, 0); if (tt > hold && oL) trOut(g, k, (tt - hold) / oL, W, H); }
      else if (tt < hold + oL + gp) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); }
      else { const tb = tt - hold - oL - gp; if (iL && tb < iL) trIn(g, k, tb / iL, W, H, B, A); else g.drawImage(B, 0, 0); }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return () => { t0 = performance.now(); }; // 고른 것이 바뀌면 처음부터
  }
  // [장면 전환] 창: 종류·길이 고르기 + 미리보기. 돌려주는 값: 고른 { k, d } 또는 null(그만두기)
  async function trPanel(cur) {
    let pick = trOf(cur);
    const cv = el('canvas', { width: 180, height: 320, class: 'fx-prev', 'data-tip-key': 'tip.trPrev' }), restart = trPlay(cv, () => pick);
    const list = el('div', { class: 'fx-chips', role: 'radiogroup' });
    const paint = () => { for (const b of list.children) b.classList.toggle('on', b.dataset.k === pick.k); secs.disabled = pick.k === 'none'; };
    for (const k of TR) list.append(el('button', { type: 'button', 'data-k': k, 'data-tip-key': 'tip.tr.' + k, text: t('tr.' + k), on: { click: () => { pick = { ...pick, k }; paint(); restart(); } } }));
    const secs = el('select', { 'data-tip-key': 'tip.trSec', on: { change: e => { pick = { ...pick, d: +e.target.value }; restart(); } } }, ...SECS.map(s => el('option', { value: String(s), text: t('tr.sec', { s }), selected: s === pick.d })));
    const box = el('div', { class: 'fx-panel' }, cv, el('div', { class: 'fx-side' }, list, el('label', { class: 'fx-row' }, el('span', { text: t('tr.len') }), secs), el('p', { class: 'muted', text: t('tr.note') })));
    paint();
    const r = await dialog({ title: t('tr.title'), guide: how({ el, t }, 'tr'), extra: box, buttons: [{ key: 'dlg.cancel', tip: 'tip.cancel', value: null }, { key: 'fx.apply', tip: 'tip.fxApply', value: 'ok' }] });
    return r === 'ok' ? pick : null;
  }

  return { fontReady, keepAt, remembered, putBack, style, styleOf, fresh, setStyle, on, setOn, rows, cues, cueAt, lineOf, draw, paint, how, srt, saveText, probe, TR, SECS, trOf, outLen, inLen, gapLen, trOut, trIn, trPanel };
})();
