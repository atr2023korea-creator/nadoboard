// 나도메모 자막·장면 전환 (12-29 대표님 "드라마 뿐만아니라 릴스에도 넣어야지. 영어 무료 폰트 이쁜것도 몇개 추가하고. 위치도 편집 가능 하게.
// 그리고 숏드라마에 합치기 할 때 영상 전환 레퍼런스 넣고 페이드 아웃이나 뭐 몇가지 고를 수 있게 하자", 총괄28).
// 숏폼 드라마(drama.js 이어 붙이기)와 릴스(index.html 저장·공유)가 같이 쓴다. 크레딧 없음: 모두 이 폰 안에서 canvas로 그린다.
// - 자막: 장면 단위(받아쓰기 AI 없음). 모양은 PC 영상편집기 drawSubs 띠 자막(흰 글자·검은 테두리, 내레이션은 어두운 띠), .srt는 PC animatic-core toSrt·subText 꼴
// - 굽기와 미리보기는 같은 draw()를 쓴다 → 고른 글꼴·위치·크기가 똑같이 나온다
// - 영어 글꼴은 SIL OFL 1.1(상업 이용 가능), fonts/OFL-*.txt·fonts/README.txt. 한글 글자는 기본 글꼴로 나온다(글꼴 목록 뒤에 기본 글꼴을 붙임)
'use strict';
const MemoFx = (() => {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, Number.isFinite(+v) ? +v : a));

  // ---- 글꼴 ----
  const FONTS = [
    { k: 'base', name: '' }, // 기본 = 화면 글꼴(한글 포함)
    { k: 'passion', name: 'Passion One', file: 'fonts/PassionOne-Bold.woff2' },
    { k: 'pacha', name: 'Pacha', file: 'fonts/Pacha-Regular.woff2' },
    { k: 'dancing', name: 'Dancing Script', file: 'fonts/DancingScript-Regular.woff2' },
    { k: 'caveat', name: 'Caveat', file: 'fonts/Caveat-Regular.woff2' },
    { k: 'gloock', name: 'Gloock', file: 'fonts/Gloock-Regular.woff2' },
    { k: 'freckle', name: 'Freckle Face', file: 'fonts/FreckleFace-Regular.woff2' },
  ];
  let baseFam = '';
  const base = () => baseFam || (baseFam = getComputedStyle(document.body).fontFamily || 'sans-serif');
  const famOf = k => { const f = FONTS.find(x => x.k === k); return f && f.file ? '"NadoCap-' + f.k + '", ' + base() : base(); };
  const loaded = new Map();
  function fontReady(k) {
    const f = FONTS.find(x => x.k === k);
    if (!f || !f.file || typeof FontFace === 'undefined') return Promise.resolve();
    if (!loaded.has(k)) loaded.set(k, new FontFace('NadoCap-' + f.k, 'url(' + new URL(f.file, document.baseURI).href + ')', { weight: '100 900' }).load()
      .then(x => { document.fonts.add(x); }).catch(() => { loaded.delete(k); })); // 못 받으면 기본 글꼴로 그림
    return loaded.get(k);
  }

  // ---- 모양 (글꼴·위치·크기): 폰에 기억, 드라마·릴스가 함께 씀 ----
  const POS = ['bottom', 'middle', 'top'];
  const DEF = { font: 'base', pos: 'bottom', x: 0.5, y: 0.85, size: 100 };
  const style = () => { const s = { ...DEF, ...(prefs.capStyle || {}) }; if (!FONTS.some(f => f.k === s.font)) s.font = 'base'; if (!POS.includes(s.pos) && s.pos !== 'free') s.pos = 'bottom'; s.size = clamp(s.size, 60, 160); return s; };
  const setStyle = s => { prefs.capStyle = { ...style(), ...s }; savePrefs(); };
  const on = () => prefs.drSubs !== false; // [자막 넣기] 기본 켬 (드라마·릴스 같은 값)
  const setOn = v => { prefs.drSubs = !!v; savePrefs(); };

  // ---- 대사 칸 → 자막 줄 ----
  const noDir = x => String(x || '').replace(/[(（][^)）]*[)）]|\[[^\]]*\]|【[^】]*】/g, ' ').replace(/^[\s“"']+|[\s”"']+$/g, '').replace(/\s{2,}/g, ' ').trim();
  function rows(raw) {
    const out = [];
    for (const line0 of String(raw || '').split(/\r?\n|[;；]\s*|\s+\/\s+/)) {
      const line = line0.trim(); if (!line) continue;
      let m;
      if ((m = /^(?:번역 자막|자막|subtitles?|captions?)\s*[:：]\s*(.*)$/i.exec(line))) { const x = noDir(m[1]); if (x) out.push({ kind: 'sub', who: '', text: x }); continue; }
      if ((m = /^(?:나레이션|내레이션|narration|voiceover)\s*[:：]\s*(.*)$/i.exec(line))) { const x = noDir(m[1]); if (x) out.push({ kind: 'narr', who: '', text: x }); continue; }
      if ((m = /^(?:효과음|sfx)\s*[:：]\s*(.*)$/i.exec(line))) { const x = noDir(m[1]); if (x) out.push({ kind: 'sfx', who: '', text: x }); continue; }
      if (/^(?:배경음악|배경음|음악|bgm|music)\s*[:：]/i.test(line)) continue; // 음악은 자막에 쓰지 않음
      m = /^([^:：]{1,32})[:：]\s*(.*)$/.exec(line);
      const who = m && !/^(?:대사|dialogue)$/i.test(m[1].trim()) ? noDir(m[1]) : '', x = noDir(m ? m[2] : line);
      if (!x || /^(?:대사\s*)?(?:없음|없다|무음|침묵|무대사|none|silent|no dialogue|[-—…]+)[.!]?$/i.test(x)) continue;
      out.push({ kind: 'line', who, text: x });
    }
    return out;
  }
  const show = r => r.kind === 'sfx' ? '*' + r.text + '*' : r.text; // 화면 글: 말하는 사람 이름 없이 (PC editor-core subLine)
  const srtText = r => r.kind === 'sfx' ? '*' + r.text + '*' : r.who ? r.who + ': ' + r.text : r.text; // .srt 글: PC animatic-core subText
  function cues(list, dur) { // 장면 길이 dur(초) 안에서 줄마다 시작·끝: 글자 수 비율
    if (!list.length) return [];
    const w = list.map(r => Math.max(4, [...r.text].length)), sum = w.reduce((a, b) => a + b, 0); let t = 0;
    return list.map((r, i) => { const t0 = t; t += dur * w[i] / sum; return { ...r, t0, t1: i === list.length - 1 ? dur : t }; });
  }
  const cueAt = (list, tt) => list.find(x => tt >= x.t0 && tt < x.t1) || (list.length && tt >= list[list.length - 1].t1 ? list[list.length - 1] : null);

  // ---- 자막 그리기 (굽기·미리보기 같은 함수). 돌려주는 값: 글자 상자 {x,y,w,h} ----
  function wrap(ctx, text, maxW) {
    const out = [];
    for (const para of String(text).split('\n')) { let line = ''; for (const ch of [...para]) { if (ctx.measureText(line + ch).width > maxW && line) { out.push(line); line = ch.trimStart(); } else line += ch; } out.push(line); }
    return out;
  }
  function draw(ctx, cue, W, H, st = style()) {
    const U = Math.min(W, H) / 720, k = clamp(st.size, 60, 160) / 100, lh = 46 * U * k, fs = 36 * U * k, pad = 8 * U;
    ctx.save(); ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.textBaseline = 'top'; ctx.globalAlpha = 1;
    ctx.font = `600 ${fs}px ${famOf(st.font)}`;
    const lines = wrap(ctx, show(cue), W * 0.86), h = lines.length * lh, bw = Math.max(...lines.map(l => ctx.measureText(l).width));
    const free = st.pos === 'free';
    const cx = free ? clamp(st.x * W, Math.min(W / 2, bw / 2 + pad), Math.max(W / 2, W - bw / 2 - pad)) : W / 2;
    let y = free ? st.y * H - h / 2 : st.pos === 'top' ? H * 0.07 : st.pos === 'middle' ? H * 0.32 - h / 2 : H - 44 * U - h; // PC 편집기와 같은 자리
    y = clamp(y, pad, Math.max(pad, H - h - pad));
    if (cue.kind === 'narr') { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(cx - W * 0.45, y - 10 * U, W * 0.9, h + 20 * U); }
    let yy = y;
    for (const l of lines) { ctx.lineWidth = 7 * U * k; ctx.strokeStyle = '#000'; ctx.strokeText(l, cx, yy); ctx.fillStyle = '#fff'; ctx.fillText(l, cx, yy); yy += lh; }
    ctx.restore();
    return { x: cx - bw / 2, y, w: bw, h };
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
    const r = await dialog({ title: t('tr.title'), extra: box, buttons: [{ key: 'dlg.cancel', tip: 'tip.cancel', value: null }, { key: 'fx.apply', tip: 'tip.fxApply', value: 'ok' }] });
    return r === 'ok' ? pick : null;
  }

  // [자막 모양] 창: 글꼴·위치(위·가운데·아래·끌어서 옮기기)·크기 + 미리보기(굽기와 같은 draw). bg: 바탕 그림(canvas·video) 또는 null, sample: 미리 볼 글
  async function stylePanel({ bg = null, sample = '' } = {}) {
    const st = style(), W = 360, H = 640;
    const cv = el('canvas', { width: W, height: H, class: 'fx-prev fx-drag', 'data-tip-key': 'tip.capDrag' }), g = cv.getContext('2d');
    const cue = { kind: 'line', who: '', text: sample || t('cap.sample') };
    const paint = () => {
      g.fillStyle = '#222'; g.fillRect(0, 0, W, H);
      if (bg) { try { g.drawImage(bg, 0, 0, W, H); } catch { } }
      draw(g, cue, W, H, st);
      for (const b of posRow.children) b.classList.toggle('on', b.dataset.p === st.pos);
      size.value = String(st.size); sizeOut.textContent = st.size + '%';
    };
    const fonts = el('select', { 'data-tip-key': 'tip.capFont', on: { change: async e => { st.font = e.target.value; await fontReady(st.font); paint(); } } },
      ...FONTS.map(f => el('option', { value: f.k, text: f.k === 'base' ? t('cap.fontBase') : f.name, selected: f.k === st.font })));
    const posRow = el('div', { class: 'fx-chips' }, ...[...POS, 'free'].map(p => el('button', { type: 'button', 'data-p': p, 'data-tip-key': 'tip.capPos.' + p, text: t('cap.pos.' + p), on: { click: () => { st.pos = p; paint(); } } })));
    const sizeOut = el('span', { class: 'muted' });
    const size = el('input', { type: 'range', min: '60', max: '160', step: '10', 'data-tip-key': 'tip.capSize', on: { input: e => { st.size = +e.target.value; paint(); } } });
    // 끌어서 옮기기: 미리보기를 누른 자리가 자막 가운데가 됨 → '직접'
    let down = false;
    const at = e => { const r = cv.getBoundingClientRect(); st.pos = 'free'; st.x = clamp((e.clientX - r.left) / r.width); st.y = clamp((e.clientY - r.top) / r.height); paint(); };
    cv.addEventListener('pointerdown', e => { down = true; cv.setPointerCapture?.(e.pointerId); at(e); e.preventDefault(); });
    cv.addEventListener('pointermove', e => { if (down) at(e); });
    cv.addEventListener('pointerup', () => { down = false; }); cv.addEventListener('pointercancel', () => { down = false; });
    const box = el('div', { class: 'fx-panel' }, cv, el('div', { class: 'fx-side' },
      el('label', { class: 'fx-row' }, el('span', { text: t('cap.font') }), fonts),
      el('div', { class: 'fx-row' }, el('span', { text: t('cap.pos') }), posRow),
      el('label', { class: 'fx-row' }, el('span', { text: t('cap.size') }), size, sizeOut),
      el('p', { class: 'muted', text: t('cap.note') })));
    await fontReady(st.font); paint();
    const r = await dialog({ title: t('cap.style'), extra: box, buttons: [{ key: 'dlg.cancel', tip: 'tip.cancel', value: null }, { key: 'fx.apply', tip: 'tip.fxApply', value: 'ok' }] });
    if (r === 'ok') setStyle(st);
    return r === 'ok';
  }

  return { FONTS, fontReady, style, setStyle, on, setOn, rows, cues, cueAt, draw, srt, saveText, probe, TR, SECS, trOf, outLen, inLen, gapLen, trOut, trIn, trPanel, stylePanel };
})();
