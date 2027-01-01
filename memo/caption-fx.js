// 자막 움직임·글꼴 공통 셈 (판 2, 2027-01-01 대표님 "자막 효과·글꼴을 나도메모, 라이트, 나도보드 모두에", 총괄31·이음 동의)
// 원본은 이 파일 하나. 나도메모·라이트는 글자 그대로 복사해 쓴다(사본을 손으로 고치지 않음).
// 화면 요소·저장·문구·글꼴 받기는 여기 없다. 셈과, 부르는 쪽이 준 캔버스에 얹는 일만 한다.
//
// 저장 값(칸이 없으면 움직임 없음): enter [효과, 초] · stress [효과, 시작 뒤 초, 초] · exit [효과, 초(자막 끝에서 거꾸로)]
// 쓰는 차례: box = 움직이기 전 글 상자 { x, y, w, h } (캔버스 px) → p = at(값, 지난 초, 자막 길이, { W, H, U, box })
//   p가 null이면 지금처럼 그대로 그림 · p.a가 0이면 그리지 않음 · 그 밖에는 글을 제자리에 그린 한 장(layer)을 put()으로 얹음
//   U = 짧은 변 / 720. 시각만 같으면 같은 모습이라 미리보기와 저장이 같다.
'use strict';
(function (root) {
  const VERSION = 2, TAIL = 2 / 30; // 새 퇴장은 끝 두 장(초당 30장) 앞에서 마침
  /* ---------- 효과와 묶음 ---------- */
  const KINDS = {
    enter: ['fade', 'rise', 'slide', 'pop', 'spin', 'revealLR', 'revealRL', 'revealTB', 'revealBT'],
    stress: ['pulse', 'shake', 'blink', 'burst'],
    exit: ['fade', 'sink', 'shrink', 'split', 'fly'],
  };
  const WORD = { // 새 효과의 이름(보드 편집 기록에 적는 한 낱말)
    ko: { burst: '터짐', split: '쪼개짐', spin: '돌아나옴', fly: '날아감', revealLR: '왼쪽부터', revealRL: '오른쪽부터', revealTB: '위부터', revealBT: '아래부터' },
    en: { burst: 'burst', split: 'split', spin: 'spin', fly: 'fly', revealLR: 'from-left', revealRL: 'from-right', revealTB: 'from-top', revealBT: 'from-bottom' },
  };
  // 앞의 넷은 PC 영상편집기에 있던 효과와 수치 그대로(이미 만든 작품이 달라지지 않게), 그다음 넷과 네 방향(01-01 대표님)은 이음 시안
  const SETS = [
    { id: 'none', ko: '없음', en: 'None', v: {} },
    { id: 'soft', ko: '잔잔하게', en: 'Gentle', v: { enter: ['fade', 0.3], exit: ['fade', 0.3] } },
    { id: 'lift', ko: '살짝 올리기', en: 'Lift', v: { enter: ['rise', 0.3], exit: ['fade', 0.2] } },
    { id: 'pop', ko: '톡 튀기', en: 'Pop', v: { enter: ['pop', 0.2], exit: ['shrink', 0.2] } },
    { id: 'burst', ko: '빵빵 터지기', en: 'Double burst', v: { stress: ['burst', 0.34, 0.86] } },
    { id: 'split', ko: '반으로 쪼개지기', en: 'Split in half', v: { exit: ['split', 0.74] } },
    { id: 'spin', ko: '회전 나타나기', en: 'Spin in', v: { enter: ['spin', 0.66] } },
    { id: 'fly', ko: '날아가기', en: 'Fly away', v: { exit: ['fly', 0.84] } },
    { id: 'revealLR', ko: '왼쪽에서 오른쪽', en: 'Left to right', v: { enter: ['revealLR', 0.8] } },
    { id: 'revealRL', ko: '오른쪽에서 왼쪽', en: 'Right to left', v: { enter: ['revealRL', 0.8] } },
    { id: 'revealTB', ko: '위에서 아래', en: 'Top to bottom', v: { enter: ['revealTB', 0.8] } },
    { id: 'revealBT', ko: '아래에서 위', en: 'Bottom to top', v: { enter: ['revealBT', 0.8] } },
  ];
  const SLOTS = ['enter', 'stress', 'exit'];
  // 읽을 수 있는 값인지. 모르는 효과는 셈에서 건너뛰기만 하고 지우지 않는다(지우는 일은 부르는 쪽도 하지 않음)
  const known = (slot, x) => Array.isArray(x) && !!KINDS[slot] && KINDS[slot].includes(x[0]) && x.length >= (slot === 'stress' ? 3 : 2) && x.slice(1).every(Number.isFinite);
  const valuesOf = id => { const s = SETS.find(x => x.id === id); return s ? JSON.parse(JSON.stringify(s.v)) : null; };
  // 값 → 묶음 id. 묶음과 다르면(직접 조정·모르는 값) null
  function setOf(v) {
    v = v || {};
    const same = (a, b) => !a && !b || !!a && !!b && Array.isArray(a) && a.length === b.length && a.every((x, i) => i ? Math.abs(x - b[i]) < 0.005 : x === b[i]);
    const s = SETS.find(x => SLOTS.every(k => same(v[k], x.v[k])));
    return s ? s.id : null;
  }

  /* ---------- 지금 모습 ---------- */
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lim = x => clamp(x, 0, 1);
  const ease = x => { x = lim(x); return 1 - Math.pow(1 - x, 3); }; // graphics-core ease와 같음
  const pop = x => { x = lim(x); return x < 0.6 ? 0.94 + 0.10 * (x / 0.6) : 1.04 - 0.04 * ((x - 0.6) / 0.4); }; // graphics-core pop과 같음
  const smooth = x => { x = lim(x); return x * x * (3 - 2 * x); };
  const bell = x => { const s = Math.sin(Math.PI * lim(x)); return s * s; };
  /* 글 상자를 몰라도 되는 셈. a 투명도 · dx,dy 옮김 · s 배율. 새 효과일 때만 더 생기는 값:
     r 각도(라디안) · cut 가른 거리 · tilt 조각 각도 · grow 커질 정도(0~1) · ray 노란 선 · go 날아간 정도(0~1) · turn 도는 중 · dir 드러나는 방향과 show 드러난 정도(0~1). 상자에 맞춘 값은 fit이 정함 */
  function pose(v, t, dur, U) {
    if (!v || !(dur >= 0.05)) return null;
    const en = known('enter', v.enter) ? v.enter : null, st = known('stress', v.stress) ? v.stress : null, ex = known('exit', v.exit) ? v.exit : null;
    if (!en && !st && !ex) return null;
    const p = { a: 1, dx: 0, dy: 0, s: 1 }, la = en ? en[1] : 0, lz = ex ? ex[1] : 0, k = la + lz > dur ? dur / (la + lz) : 1; // 등장+퇴장이 자막보다 길면 같은 비율로 줄임
    const part = (from, len) => len > 0 ? lim((t - from) / len) : 1;
    if (en) {
      if (t < 0) return { ...p, a: 0 };
      const raw = part(0, la * k), u = ease(raw);
      if (en[0].startsWith('reveal')) { // 네 방향: 글은 제자리에 두고 고른 속도로 드러냄. 짧은 자막도 끝 두 장 앞까지는 다 보이게 줄임
        const len = Math.min(la * k, dur * 0.8, dur - TAIL);
        if (t < len) { p.dir = en[0].slice(6); p.show = t / len; if (!(p.show > 0)) p.a = 0; }
      } else if (en[0] === 'fade') p.a = u;
      else if (en[0] === 'rise') { p.a = u; p.dy = 60 * U * (1 - u); }
      else if (en[0] === 'slide') { p.a = u; p.dx = -90 * U * (1 - u); }
      else if (en[0] === 'pop') { p.a = lim(raw / 0.3); p.s = raw < 1 ? pop(raw) : 1; }
      else if (raw < 1) { // spin: 작게 시작해 돌며 커지고, 살짝 더 갔다가 제자리
        const q = raw * 0.66;
        p.a = smooth(q / 0.15); p.s = 0.16 + 0.84 * u + 0.06 * bell((q - 0.32) / 0.3);
        p.r = -Math.PI * 1.64 * (1 - u) + 0.055 * bell((q - 0.37) / 0.28); p.turn = true;
      }
    }
    if (st && st[0] === 'burst') { // 두 번 커짐. 자막이 짧으면 시작과 길이를 함께 줄이고, 0.7초보다 짧으면 한 번만
      const from = Math.max(0, st[1]), q = from + st[2] > dur ? dur / (from + st[2]) : 1, len = st[2] * q, u = len > 0 ? (t - from * q) / len : 1;
      if (u > 0 && u < 1) {
        const one = len < 0.7, s = u * 0.86, b1 = one ? 0 : lim(s / 0.35), b2 = one ? u : lim((s - 0.44) / 0.42);
        p.grow = 0.8 * bell(b1) + bell(b2); p.ray = Math.max(4 * b1 * (1 - b1), 4 * b2 * (1 - b2)); p.dy -= 13 * U * p.ray;
      }
    } else if (st && st[1] < dur) {
      const len = Math.min(st[2], dur - st[1]);
      if (len > 0 && t >= st[1] && t < st[1] + len) {
        const u = part(st[1], len);
        if (st[0] === 'pulse') p.s *= 1 + 0.16 * Math.sin(Math.PI * u);
        else if (st[0] === 'shake') p.dx += 16 * U * Math.sin(u * Math.PI * 8) * (1 - u);
        else if (Math.floor(u * 6) % 2) p.a *= 0.15; // blink
      }
    }
    if (ex) {
      const z = lz * k, from = dur - z;
      if (t >= from) {
        const mine = ex[0] === 'split' || ex[0] === 'fly', raw = part(from, mine ? z - Math.min(TAIL, z / 2) : z), u = ease(raw);
        if (raw >= 1) p.a = 0;
        else if (ex[0] === 'split') { p.cut = 410 * U * Math.pow(raw, 1.55); p.tilt = 0.76 * raw; p.dy += (330 * raw * raw - 64 * Math.sin(Math.PI * raw)) * U; p.a *= 1 - smooth((raw - 0.54) / 0.46); }
        else if (ex[0] === 'fly') { const b = bell(raw / 0.33), f = Math.pow(lim((raw - 0.23) / 0.77), 2); p.dx -= 38 * U * b; p.dy += 21 * U * b; p.r = (p.r || 0) + 0.045 * b - 0.31 * f; p.s *= 1 - 0.23 * f; p.go = f; }
        else { p.a *= 1 - u; if (ex[0] === 'sink') p.dy += 60 * U * u; else if (ex[0] === 'shrink') p.s *= 1 - 0.5 * u; }
      }
    }
    return p;
  }
  // 기울어진 상자가 차지하는 [반너비, 반높이]
  const span = (box, s, r) => { const c = Math.abs(Math.cos(r)), n = Math.abs(Math.sin(r)); return [s * (box.w * c + box.h * n) / 2, s * (box.w * n + box.h * c) / 2]; };
  // 한 축에서 화면 안으로 밀 거리. 처음부터 밖에 걸친 글은 제자리보다 더 당기지 않음
  function inward(mid, half, rest, size) { const lo = Math.min(0, mid - rest), hi = Math.max(size, mid + rest); return 2 * half > hi - lo ? (lo + hi) / 2 - mid : Math.max(0, lo - (mid - half)) - Math.max(0, mid + half - hi); }
  /* 글 상자와 화면에 맞춤: 빵빵은 화면 밖으로 커지지 않게, 날아가기는 오른쪽으로 다 나가게, 회전은 도는 동안 잘리지 않게 */
  function fit(p, { W, H, U, box }) {
    if (!p || p.grow == null && p.go == null && !p.turn) return p;
    const o = { ...p }, cx = box.x + box.w / 2, cy = box.y + box.h / 2, hw0 = box.w / 2 || 1, hh0 = box.h / 2 || 1, mx = 0.02 * W, my = 0.02 * H;
    if (o.grow != null) { // 네 쪽 가운데 가장 가까운 가장자리까지만, 많아야 1.24배
      const room = Math.min((cx - mx) / hw0, (W - mx - cx) / hw0, (cy - 13 * U - my) / hh0, (H - my - cy) / hh0);
      o.s *= 1 + clamp(room - 1, 0, 0.24) * o.grow;
    }
    if (o.go != null) { // 다 나갔을 때(배율 0.77, 각도 -0.31) 글의 왼쪽 끝까지 화면 오른쪽을 지나는 거리. 오름은 시안 비율
      const far = Math.max(820 * U, W - cx + span(box, 0.77, 0.31)[0] + 24 * U);
      o.dx += far * o.go; o.dy -= far * (620 / 820) * o.go;
    }
    if (o.turn) { const [hw, hh] = span(box, o.s, o.r || 0); o.dx += inward(cx, hw, box.w / 2, W); o.dy += inward(cy, hh, box.h / 2, H); }
    return o;
  }
  const at = (v, t, dur, env) => fit(pose(v, t, dur, env.U), env);

  /* ---------- 캔버스에 얹기 ---------- */
  // 글 상자 가운데를 축으로 옮기고 돌리고 키움
  function place(ctx, p, box) {
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
    ctx.translate(cx + p.dx, cy + p.dy); if (p.r) ctx.rotate(p.r); ctx.scale(p.s, p.s); ctx.translate(-cx, -cy);
  }
  function rays(ctx, p, box, { W, U }) { // 빵빵의 노란 선: 글 양옆 세 줄씩 (place를 건 뒤, 글보다 먼저)
    if (!(p.ray > 0.01)) return;
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2, b = p.ray, base = Math.max(0, Math.min(box.w / 2 + 24 * U, Math.min(cx, W - cx) / p.s - 33 * U)); // 긴 글이면 화면 가장자리 안쪽까지만
    ctx.save(); ctx.strokeStyle = '#ffe683'; ctx.lineWidth = 6 * U; ctx.lineCap = 'round'; ctx.globalAlpha *= b;
    for (const side of [-1, 1]) for (const j of [-1, 0, 1]) { const n = j * 0.36, x = cx + side * base, y = cy + j * 21 * U; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + side * 27 * U * b * Math.cos(n), y + 55 * U * b * Math.sin(n)); ctx.stroke(); }
    ctx.restore();
  }
  // 네 방향: 지금까지 드러난 자리만 남기고 가림. 글 상자에 둘레(rim: 테두리·그림자)를 더한 만큼을 처음부터 끝까지 훑어, 다 드러날 때 둘레가 갑자기 생기지 않게
  function reveal(ctx, p, box, rim, [x0, y0, x1, y1]) {
    const q = p.show, l = box.x - rim, w = box.w + 2 * rim, t = box.y - rim, h = box.h + 2 * rim;
    const a = p.dir === 'RL' ? l + w * (1 - q) : x0, b = p.dir === 'LR' ? l + w * q : x1, c = p.dir === 'BT' ? t + h * (1 - q) : y0, d = p.dir === 'TB' ? t + h * q : y1;
    ctx.beginPath(); ctx.rect(a, c, Math.max(0, b - a), Math.max(0, d - c)); ctx.clip();
  }
  /* 글을 제자리에 그려 둔 한 장(layer, 캔버스와 같은 크기)을 지금 모습으로 얹음. 바탕 띠·테두리·그림자까지 한 덩어리로 흐려지고 갈라진다.
     env.pad: 글 상자 밖으로 나온 테두리·그림자·말풍선 꼬리 여유(px, 기본 40U). 네 방향은 이 여유까지 훑고, 적지 않으면 12U만 훑음 */
  function put(ctx, layer, p, box, env) {
    if (!(p.a > 0)) return;
    const pad = env.pad != null ? env.pad : 40 * env.U, x0 = Math.max(0, Math.floor(box.x - pad)), y0 = Math.max(0, Math.floor(box.y - pad)), x1 = Math.min(env.W, Math.ceil(box.x + box.w + pad)), y1 = Math.min(env.H, Math.ceil(box.y + box.h + pad)), h = y1 - y0;
    if (x1 <= x0 || h <= 0) return;
    ctx.save(); ctx.globalAlpha *= p.a; place(ctx, p, box); rays(ctx, p, box, env);
    if (p.dir) reveal(ctx, p, box, env.pad != null ? env.pad : 12 * env.U, [x0, y0, x1, y1]);
    const mid = Math.round(box.x + box.w / 2);
    if (p.cut > 0 && mid > x0 && mid < x1) { // 두 줄이어도 글 상자 가운데에서 한 번에 가름
      const cy = box.y + box.h / 2;
      for (const [side, a, b] of [[-1, x0, mid], [1, mid, x1]]) { const hx = (a + b) / 2; ctx.save(); ctx.translate(hx + side * p.cut, cy); ctx.rotate(side * p.tilt); ctx.drawImage(layer, a, y0, b - a, h, a - hx, y0 - cy, b - a, h); ctx.restore(); }
    } else ctx.drawImage(layer, x0, y0, x1 - x0, h, x0, y0, x1 - x0, h);
    ctx.restore();
  }

  /* ---------- 대사 칸 → 자막 줄 → 시각 ---------- */
  // 나도메모 memo-fx.js(479c685d)의 셈을 글자 그대로 옮김(같은 대사면 같은 줄, 같은 시각). 영상편집기는 대본(.ndc)의 대사와 목소리 시각을 쓰므로 부르지 않는다
  // rows(대사 글) → [{ kind, who, text }] · cues(줄들, 영상 초) → 줄마다 t0, t1 · cueAt(줄들, 초): 영상이 끝난 뒤에는 마지막 줄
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

  /* ---------- 글꼴 (모두 SIL OFL 1.1) ---------- */
  // id = 저장하는 값(PC font, 메모 font의 지금 이름 그대로) · name·pic = 이음 font-previews/fonts.json · faces = [굵기, 파일]
  const FONTS = [
    { id: 'pretendard', lang: 'ko', name: '프리텐다드', family: 'NadoG Pretendard', pic: 'pretendard.png', faces: [['700', 'Pretendard-Bold.subset.woff2'], ['800', 'Pretendard-ExtraBold.subset.woff2']] },
    { id: 'blackhan', lang: 'ko', name: '검은고딕', family: 'NadoG Black Han Sans', pic: 'blackhansans.png', faces: [['100 900', 'BlackHanSans-Regular.subset.woff2']] },
    { id: 'jua', lang: 'ko', name: '주아', family: 'NadoG Jua', pic: 'jua.png', faces: [['100 900', 'Jua-Regular.subset.woff2']] },
    { id: 'gaegu', lang: 'ko', name: '개구', family: 'NadoG Gaegu', pic: 'gaegu.png', faces: [['100 900', 'Gaegu-Bold.subset.woff2']] },
    { id: 'yeonsung', lang: 'ko', name: '연성', family: 'NadoG Yeon Sung', pic: 'yeonsung.png', faces: [['100 900', 'YeonSung-Regular.subset.woff2']] },
    { id: 'dokdo', lang: 'ko', name: '동해독도', family: 'NadoG East Sea Dokdo', pic: 'eastseadokdo.png', faces: [['100 900', 'EastSeaDokdo-Regular.subset.woff2']] },
    { id: 'galmuri', lang: 'ko', name: '갈무리11', family: 'NadoG Galmuri11', pic: 'galmuri11.png', faces: [['100 900', 'Galmuri11-Bold.woff2']] },
    { id: 'passion', lang: 'en', name: 'Passion One', family: 'NadoG Passion One', pic: 'passion.png', faces: [['100 900', 'PassionOne-Bold.woff2']] },
    { id: 'pacha', lang: 'en', name: 'Pacha', family: 'NadoG Pacha', pic: 'pacha.png', faces: [['100 900', 'Pacha-Regular.woff2']] },
    { id: 'dancing', lang: 'en', name: 'Dancing Script', family: 'NadoG Dancing Script', pic: 'dancing.png', faces: [['100 900', 'DancingScript-Regular.woff2']] },
    { id: 'caveat', lang: 'en', name: 'Caveat', family: 'NadoG Caveat', pic: 'caveat.png', faces: [['100 900', 'Caveat-Regular.woff2']] },
    { id: 'gloock', lang: 'en', name: 'Gloock', family: 'NadoG Gloock', pic: 'gloock.png', faces: [['100 900', 'Gloock-Regular.woff2']] },
    { id: 'freckle', lang: 'en', name: 'Freckle Face', family: 'NadoG Freckle Face', pic: 'freckle.png', faces: [['100 900', 'FreckleFace-Regular.woff2']] },
  ];
  const fontOf = (id, lang) => FONTS.find(f => f.id === id && (!lang || f.lang === lang)) || null;
  // 이름이나 id로 찾기 (띄어쓰기·대소문자 무시)
  const flat = s => String(s || '').toLowerCase().replace(/\s+/g, '');
  const fontNamed = (s, lang) => FONTS.find(f => (!lang || f.lang === lang) && (flat(f.name) === flat(s) || f.id === flat(s))) || null;
  // 영어 글꼴이 맡는 글자: 영문·숫자·문장부호. 띄어쓰기(U+20)와 말줄임표(U+2026)는 한글 글꼴이라 한글 사이 간격이 바뀌지 않음
  const LATIN = 'U+21-7E, U+C0-24F';
  // 글꼴 이름 줄: 영어 → 한글 → 프리텐다드(한글 글꼴에 빠진 글자) → base(기기 글꼴). 한글을 안 골랐으면 한글은 지금 그대로 base
  function family(ko, en, base) {
    const k = fontOf(ko, 'ko'), e = fontOf(en, 'en'), l = [];
    if (e) l.push(e.family); if (k) l.push(k.family); if (k && k.id !== 'pretendard') l.push('NadoG Pretendard');
    return l.map(x => `"${x}"`).concat(base || 'sans-serif').join(', ');
  }
  // @font-face 글. url(파일 이름) → 주소. 한 굵기뿐인 글꼴은 100~900으로 실어 브라우저가 가짜로 굵게 그리지 않음
  function faceCss(url, ids) {
    return FONTS.filter(f => !ids || ids.includes(f.id)).map(f => f.faces.map(([w, file]) => `@font-face{font-family:"${f.family}";src:url("${url(file)}") format("woff2");font-weight:${w};font-style:normal;font-display:swap${f.lang === 'en' ? ';unicode-range:' + LATIN : ''}}`).join('\n')).join('\n');
  }

  const api = { VERSION, TAIL, KINDS, WORD, SETS, known, valuesOf, setOf, pose, fit, at, place, rays, reveal, put, rows, show, srtText, cues, cueAt, FONTS, fontOf, fontNamed, LATIN, family, faceCss };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NadoCaption = api;
})(typeof window !== 'undefined' ? window : globalThis);
