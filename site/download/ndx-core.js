/*
  나도그림(.ndx) 엔진 — 규격: NDX-SPEC.md (v0.1)
  - 획 데이터(.ndxs)·붓 정의(brushes.txt) 읽기/쓰기, 획 다시 그리기(붓 엔진 기준 구현), .ndx(zip, OpenRaster 구조) 만들기/읽기
  - 브라우저(pen.html)와 Node(시험)에서 함께 쓴다. zip은 JSZip을 넘겨받아 쓴다.
  - 만든 사람: 나도콘티 개발자 (Atrnova). MIT License
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NDX = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const VERSION = '0.1';
  const MIME = 'application/x-ndx';

  /* ---------- 붓 ---------- */
  // 기본 붓 (brushes.txt에 없으면 이것을 쓴다)
  const DEFAULT_BRUSHES_TXT = [
    'ndxb 0.1',
    '# 이름 모양 크기 [설정=값 ...]',
    'gpen    round   6   size-curve=0.15,1 taper=0.12,0.2 color=#1a1a1a',
    'pencil  round   3   size-curve=0.6,1 opacity-curve=0.25,0.9 spacing=0.25 jitter=0.08 color=#333333',
    'marker  round   22  size-curve=0.9,1 opacity=0.5 spacing=0.08 color=#3d6fd9',
    'eraser  round   24  size-curve=0.6,1 mode=erase',
  ].join('\n');
  const BRUSH_DEFAULTS = { shape: 'round', size: 6, sizeCurve: [0, 1], opacityCurve: [1, 1], opacity: 1, taper: [0, 0], spacing: 0.15, jitter: 0, texture: '', color: '#000000', mode: 'paint' };
  const KEY = { 'size-curve': 'sizeCurve', 'opacity-curve': 'opacityCurve', opacity: 'opacity', taper: 'taper', spacing: 'spacing', jitter: 'jitter', texture: 'texture', color: 'color', mode: 'mode' };
  const PAIR = ['sizeCurve', 'opacityCurve', 'taper'], NUM = ['opacity', 'spacing', 'jitter'];

  function parseBrushes(text) {
    const brushes = {}, extra = [];
    String(text || '').replace(/\r\n?/g, '\n').split('\n').forEach((line, i) => {
      const l = line.trim();
      if (!l || l.startsWith('#') || (i === 0 && /^ndxb\s/.test(l))) return;
      const [name, shape, size, ...rest] = l.split(/\s+/);
      if (!name || !shape || !(+size > 0)) { extra.push(line); return; }
      const b = { ...BRUSH_DEFAULTS, name, shape, size: +size, sizeCurve: [0, 1], opacityCurve: [1, 1], taper: [0, 0], extra: {} };
      for (const kv of rest) {
        const [k, v] = kv.split('='), key = KEY[k];
        if (!key) { b.extra[k] = v; continue; }
        if (PAIR.includes(key)) { const [a, c] = v.split(',').map(Number); b[key] = [a, isNaN(c) ? a : c]; }
        else if (NUM.includes(key)) b[key] = +v;
        else b[key] = v;
      }
      brushes[name] = b;
    });
    return brushes;
  }
  function serializeBrushes(brushes) {
    const out = ['ndxb ' + VERSION];
    for (const b of Object.values(brushes)) {
      const kv = [];
      for (const [k, key] of Object.entries(KEY)) {
        const v = b[key], d = BRUSH_DEFAULTS[key];
        if (PAIR.includes(key)) { if (v && (v[0] !== d[0] || v[1] !== d[1])) kv.push(`${k}=${num(v[0], 3)},${num(v[1], 3)}`); }
        else if (v !== undefined && v !== d && v !== '') kv.push(`${k}=${typeof v === 'number' ? num(v, 3) : v}`);
      }
      for (const [k, v] of Object.entries(b.extra || {})) kv.push(`${k}=${v}`);
      out.push([b.name, b.shape, num(b.size, 2), ...kv].join(' '));
    }
    return out.join('\n') + '\n';
  }
  const lerp = (c, p) => c[0] + (c[1] - c[0]) * p;

  /* ---------- 획 데이터 (.ndxs) ---------- */
  function num(v, d) { return String(+(+v).toFixed(d)); }
  function parseNdxs(text) {
    const doc = { version: VERSION, w: 0, h: 0, strokes: [], extra: [] };
    for (const raw of String(text || '').replace(/\r\n?/g, '\n').split('\n')) {
      const l = raw.trim();
      if (!l || l.startsWith('#')) continue;
      let m;
      if ((m = /^ndxs\s+(\S+)/.exec(l))) { doc.version = m[1]; continue; }
      if ((m = /^canvas\s+(\d+(?:\.\d+)?)\s+(\d+(?:\.\d+)?)/.exec(l))) { doc.w = +m[1]; doc.h = +m[2]; continue; }
      if ((m = /^s\s+(.*?)\s*:\s*(.*)$/.exec(l))) {
        const head = m[1].split(/\s+/), st = { brush: head[0], color: '', opacity: 1, size: 1, pts: [] };
        for (const h of head.slice(1)) { if (/^#[0-9a-f]{3,8}$/i.test(h)) st.color = h; else if (/^\*\d/.test(h)) st.size = +h.slice(1) || 1; else if (h === 'atop') st.atop = true; else if (!isNaN(+h)) st.opacity = +h; }
        for (const tok of m[2].split(/\s+/)) {
          if (!tok) continue;
          const [xy, t] = tok.split('@'), n = xy.split(',').map(Number);
          if (n.length < 2 || n.some(isNaN)) continue;
          const pt = { x: n[0], y: n[1], p: n.length > 2 ? n[2] : 1 };
          if (n.length > 4) { pt.tx = n[3]; pt.ty = n[4]; }
          if (t !== undefined && !isNaN(+t)) pt.t = +t;
          st.pts.push(pt);
        }
        if (st.brush && st.pts.length) doc.strokes.push(st);
        continue;
      }
      doc.extra.push(raw); // 모르는 줄은 남긴다 (규격 원칙 5)
    }
    return doc;
  }
  function strokeLine(st) {
    const head = ['s', st.brush];
    if (st.color) head.push(st.color);
    if (st.opacity !== undefined && st.opacity !== 1) head.push(num(st.opacity, 2));
    if (st.size !== undefined && st.size !== 1) head.push('*' + num(st.size, 2));
    if (st.atop) head.push('atop'); // 투명 잠금: 이 레이어에 먼저 그린 곳 위에만
    const pts = st.pts.map(pt => {
      let s = `${num(pt.x, 1)},${num(pt.y, 1)},${num(pt.p ?? 1, 2)}`;
      if (pt.tx !== undefined && pt.ty !== undefined) s += `,${Math.round(pt.tx)},${Math.round(pt.ty)}`;
      if (pt.t !== undefined) s += '@' + Math.round(pt.t);
      return s;
    });
    return head.join(' ') + ' : ' + pts.join(' ');
  }
  function serializeNdxs(doc) {
    return ['ndxs ' + VERSION, `canvas ${num(doc.w, 1)} ${num(doc.h, 1)}`, ...(doc.extra || []), ...doc.strokes.map(strokeLine)].join('\n') + '\n';
  }

  /* ---------- 붓 엔진 (기준 구현) ----------
    점 사이를 spacing 간격으로 채우며 크기 × size-curve(필압) 지름, opacity-curve(필압) 진하기로 둥근 붓을 찍는다.
    taper: 획 처음·끝 길이 비율만큼 가늘어진다. 획 투명도(opacity < 1)는 획을 따로 그린 뒤 한 번에 얹어 겹침 얼룩을 막는다.
  */
  function rand(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function stamps(st, b) {
    const pts = st.pts, out = [];
    if (!pts.length) return out;
    const seg = [0];
    for (let i = 1; i < pts.length; i++) seg.push(seg[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    const total = seg[seg.length - 1];
    const r = rand(Math.round(pts[0].x * 31 + pts[0].y * 17 + pts.length));
    const radiusAt = (p, d) => {
      let f = lerp(b.sizeCurve, p);
      if (total > 0) {
        const u = d / total;
        if (b.taper[0] > 0 && u < b.taper[0]) f *= Math.max(0.05, u / b.taper[0]);
        if (b.taper[1] > 0 && u > 1 - b.taper[1]) f *= Math.max(0.05, (1 - u) / b.taper[1]);
      }
      return Math.max(0.25, (b.size / 2) * f);
    };
    const push = (x, y, p, d) => {
      const rad = radiusAt(p, d), j = b.jitter * b.size;
      out.push({ x: x + (j ? (r() - 0.5) * j : 0), y: y + (j ? (r() - 0.5) * j : 0), r: rad, a: Math.max(0, Math.min(1, lerp(b.opacityCurve, p))) });
    };
    push(pts[0].x, pts[0].y, pts[0].p, 0);
    let next = 0;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], c = pts[i], len = seg[i] - seg[i - 1];
      if (len <= 0) continue;
      while (true) {
        const step = Math.max(0.4, b.spacing * 2 * radiusAt(a.p + (c.p - a.p) * Math.min(1, Math.max(0, (next - seg[i - 1]) / len)), next));
        if (next + step > seg[i]) break;
        next += step;
        const u = (next - seg[i - 1]) / len;
        push(a.x + (c.x - a.x) * u, a.y + (c.y - a.y) * u, a.p + (c.p - a.p) * u, next);
      }
    }
    return out;
  }
  // 획이 쓰는 붓(크기 배율 반영)·색·투명도·지우기 여부
  function strokeStyle(st, brushes) {
    const b0 = brushes[st.brush] || brushes.gpen || parseBrushes(DEFAULT_BRUSHES_TXT).gpen;
    const b = st.size && st.size !== 1 ? { ...b0, size: b0.size * st.size } : b0;
    return { b, color: st.color || b.color, op: (st.opacity ?? 1) * b.opacity, erase: b.mode === 'erase' };
  }
  function drawStamps(c, list, color, alphaMul = 1, ox = 0, oy = 0) {
    c.fillStyle = color;
    for (const s of list) { c.globalAlpha = s.a * alphaMul; c.beginPath(); c.arc(s.x - ox, s.y - oy, s.r, 0, Math.PI * 2); c.fill(); }
    c.globalAlpha = 1;
  }
  /* 그리는 중 미리보기용: 점이 들어올 때마다 새 자국만 돌려준다 (전체를 다시 찍지 않음).
     획 길이를 아직 모르니 처음·끝 가늘어짐(taper)만 빼고 stamps()와 같은 자리에 찍는다. 다 그린 뒤에는 renderStroke로 정확히 그린다 */
  function stamper(b) {
    const bb = { ...b, taper: [0, 0] };
    let prev = null, cum = 0, next = 0, r = null;
    const radius = p => Math.max(0.25, (bb.size / 2) * lerp(bb.sizeCurve, p));
    const mk = (x, y, p) => { const j = bb.jitter * bb.size; return { x: x + (j ? (r() - 0.5) * j : 0), y: y + (j ? (r() - 0.5) * j : 0), r: radius(p), a: Math.max(0, Math.min(1, lerp(bb.opacityCurve, p))) }; };
    return function add(c) {
      if (!prev) { prev = c; r = rand(Math.round(c.x * 31 + c.y * 17 + 1)); return [mk(c.x, c.y, c.p ?? 1)]; }
      const a = prev, len = Math.hypot(c.x - a.x, c.y - a.y), out = [];
      if (len <= 0) return out;
      const s0 = cum; cum += len; prev = c;
      const ap = a.p ?? 1, cp = c.p ?? 1;
      while (true) {
        const step = Math.max(0.4, bb.spacing * 2 * radius(ap + (cp - ap) * Math.min(1, Math.max(0, (next - s0) / len))));
        if (next + step > cum) break;
        next += step;
        const u = (next - s0) / len;
        out.push(mk(a.x + (c.x - a.x) * u, a.y + (c.y - a.y) * u, ap + (cp - ap) * u));
      }
      return out;
    };
  }
  // 자국들이 차지하는 네모 (지운 자리·바뀐 자리만 다시 그릴 때 쓴다)
  function stampsBox(list) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of list) { x0 = Math.min(x0, s.x - s.r); y0 = Math.min(y0, s.y - s.r); x1 = Math.max(x1, s.x + s.r); y1 = Math.max(y1, s.y + s.r); }
    return x0 <= x1 ? { x0, y0, x1, y1 } : null;
  }
  // 획이 닿을 수 있는 가장 큰 네모. 점과 붓 최대 크기로 셈 (획마다 한 번만 계산해 기억)
  const boxCache = new WeakMap();
  function strokeBox(st, brushes) {
    let bx = boxCache.get(st);
    if (bx) return bx;
    const { b } = strokeStyle(st, brushes || {});
    const pad = (b.size / 2) * Math.max(1, b.sizeCurve[0], b.sizeCurve[1]) + b.jitter * b.size + 1;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of st.pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    bx = { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
    boxCache.set(st, bx);
    return bx;
  }
  const meets = (a, b) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
  // ctx: CanvasRenderingContext2D, makeCanvas(w,h): 새 캔버스 (획 투명도용)
  function renderStroke(ctx, st, brushes, makeCanvas) {
    const { b, color, op, erase } = strokeStyle(st, brushes);
    const list = stamps(st, b);
    if (!list.length) return;
    const draw = (c, ox, oy, alphaMul) => drawStamps(c, list, color, alphaMul, ox, oy);
    ctx.save();
    ctx.globalCompositeOperation = erase ? 'destination-out' : st.atop ? 'source-atop' : 'source-over';
    if (op >= 1 || !makeCanvas) draw(ctx, 0, 0, op >= 1 ? 1 : op);
    else {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const s of list) { x0 = Math.min(x0, s.x - s.r); y0 = Math.min(y0, s.y - s.r); x1 = Math.max(x1, s.x + s.r); y1 = Math.max(y1, s.y + s.r); }
      x0 = Math.floor(x0) - 1; y0 = Math.floor(y0) - 1;
      const tmp = makeCanvas(Math.ceil(x1 - x0) + 2, Math.ceil(y1 - y0) + 2), tc = tmp.getContext('2d');
      draw(tc, x0, y0, 1);
      ctx.globalAlpha = op;
      ctx.drawImage(tmp, x0, y0);
    }
    ctx.restore();
  }
  // box가 있으면 그 네모에 닿는 획만 그린다 (네모 밖은 호출하는 쪽이 잘라 냄)
  function renderStrokes(ctx, strokes, brushes, makeCanvas, box) { for (const st of strokes) if (!box || meets(strokeBox(st, brushes), box)) renderStroke(ctx, st, brushes, makeCanvas); }
  // 획 지우개: (x,y)에서 반지름 rad 안에 닿는 획의 번호들
  function hitStrokes(strokes, brushes, x, y, rad) {
    const hit = [];
    const me = { x0: x - rad, y0: y - rad, x1: x + rad, y1: y + rad };
    strokes.forEach((st, i) => {
      if (!meets(strokeBox(st, brushes), me)) return; // 멀리 있는 획은 바로 건너뜀 (획이 많을 때 빠르게)
      const b = brushes[st.brush] || {}, w = (b.size || 6) * (st.size || 1) / 2;
      const pts = st.pts, lim = rad + w;
      // 점 사이 선분까지의 거리로 본다 (점이 드문 곧은 획도 가운데를 지우면 지워지게)
      for (let k = 0; k < pts.length; k++) {
        const a = pts[k], c = pts[k + 1] || a, dx = c.x - a.x, dy = c.y - a.y, L = dx * dx + dy * dy;
        const u = L ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L)) : 0;
        if (Math.hypot(a.x + dx * u - x, a.y + dy * u - y) <= lim) { hit.push(i); break; }
      }
    });
    return hit;
  }

  /* ---------- 채우기: 선으로 둘러싼 곳 찾기 ----------
    rgba: 선 그림(레이어를 합친 것)의 픽셀, 투명도(알파)가 thr보다 낮은 곳을 빈 곳으로 본다.
    (x,y)에서 이어진 빈 곳을 찾고, 선 밑으로 grow 픽셀만큼 넓혀 칠과 선 사이에 흰 틈이 안 생기게 한다.
    gap(틈 막기): 0보다 크면 선을 gap 픽셀만큼 두껍게 본 뒤 채워서, 약 gap*2 픽셀까지 끊긴 틈으로 칠이 새지 않게 한다.
      그다음 원래 선까지 gap 픽셀만큼 다시 넓혀 선 가장자리를 메운다 (틈 안으로는 gap 픽셀만 들어가고 멈춘다).
      누른 곳이 두꺼운 선 안(선 바로 옆·좁은 곳)이면 가까운 넓은 곳에서 시작하고, 그런 곳이 없으면 틈 막기 없이 칠한다.
    돌려주는 것: { mask: Uint8Array(w*h, 1=칠함), box: {x0,y0,x1,y1}, count } 또는 선 위를 눌렀으면 null */
  function dilateWalls(rgba, w, h, thr, g) { // 선(알파 >= thr)을 가로·세로 g 픽셀 넓힌 것 (네모 모양, 줄마다 개수를 세어 빠르게)
    const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const row = y * w; let n = 0;
      for (let k = 0; k < Math.min(g, w); k++) if (rgba[(row + k) * 4 + 3] >= thr) n++;
      for (let x = 0; x < w; x++) {
        const add = x + g, del = x - g - 1;
        if (add < w && rgba[(row + add) * 4 + 3] >= thr) n++;
        if (del >= 0 && rgba[(row + del) * 4 + 3] >= thr) n--;
        tmp[row + x] = n > 0 ? 1 : 0;
      }
    }
    for (let x = 0; x < w; x++) {
      let n = 0;
      for (let k = 0; k < Math.min(g, h); k++) n += tmp[k * w + x];
      for (let y = 0; y < h; y++) {
        const add = y + g, del = y - g - 1;
        if (add < h) n += tmp[add * w + x];
        if (del >= 0) n -= tmp[del * w + x];
        out[y * w + x] = n > 0 ? 1 : 0;
      }
    }
    return out;
  }
  function floodMask(rgba, w, h, x, y, thr = 128, grow = 2, gap = 0) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= w || y >= h) return null;
    const open = i => rgba[i * 4 + 3] < thr; // 원래 선이 아닌 곳
    if (!open(y * w + x)) return null;
    gap = Math.max(0, Math.floor(+gap || 0));
    let wall = gap > 0 ? dilateWalls(rgba, w, h, thr, gap) : null;
    if (wall && wall[y * w + x]) { // 두꺼운 선 안을 눌렀으면 가까운 넓은 곳 찾기 (원래 빈 곳만 따라, gap*2 걸음까지)
      const seen = new Uint8Array(w * h), q = [y * w + x], lim = gap * 2;
      seen[y * w + x] = 1;
      let found = -1;
      for (let step = 0; step <= lim && q.length && found < 0; step++) {
        const n = q.length;
        for (let k = 0; k < n && found < 0; k++) {
          const i = q[k];
          if (!wall[i]) { found = i; break; }
          const px = i % w, py = (i - px) / w;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const nx = px + dx, ny = py + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const j = ny * w + nx;
            if (!seen[j] && open(j)) { seen[j] = 1; q.push(j); }
          }
        }
        q.splice(0, n);
      }
      if (found >= 0) { x = found % w; y = (found - x) / w; }
      else { wall = null; gap = 0; } // 좁은 곳이면 틈 막기 없이
    }
    const mask = new Uint8Array(w * h), free = wall ? (i => !mask[i] && !wall[i] && open(i)) : (i => !mask[i] && open(i));
    if (!free(y * w + x)) return null;
    let x0 = x, x1 = x, y0 = y, y1 = y, count = 0;
    const stack = [x, y];
    while (stack.length) {
      const sy = stack.pop(), sx = stack.pop(), row = sy * w;
      if (!free(row + sx)) continue;
      let l = sx, r = sx;
      while (l > 0 && free(row + l - 1)) l--;
      while (r < w - 1 && free(row + r + 1)) r++;
      for (let i = l; i <= r; i++) mask[row + i] = 1;
      count += r - l + 1;
      if (l < x0) x0 = l; if (r > x1) x1 = r; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
      for (const ny of [sy - 1, sy + 1]) {
        if (ny < 0 || ny >= h) continue;
        const nr = ny * w;
        let i = l;
        while (i <= r) {
          if (free(nr + i)) { stack.push(i, ny); while (i <= r && free(nr + i)) i++; }
          else i++;
        }
      }
    }
    if (wall) { // 두껍게 본 만큼 원래 빈 곳으로 다시 넓히기 (gap 걸음, 8방향)
      wall = null;
      let q = [];
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
        const i = yy * w + xx;
        if (mask[i] && ((xx > 0 && !mask[i - 1]) || (xx < w - 1 && !mask[i + 1]) || (yy > 0 && !mask[i - w]) || (yy < h - 1 && !mask[i + w]))) q.push(i);
      }
      for (let step = 0; step < gap && q.length; step++) {
        const next = [];
        for (const i of q) {
          const px = i % w, py = (i - px) / w;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const nx = px + dx, ny = py + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const j = ny * w + nx;
            if (mask[j] || !open(j)) continue;
            mask[j] = 1; count++; next.push(j);
            if (nx < x0) x0 = nx; if (nx > x1) x1 = nx; if (ny < y0) y0 = ny; if (ny > y1) y1 = ny;
          }
        }
        q = next;
      }
    }
    if (grow > 0) { // 네모 안에서 가로·세로로 넓히기
      const bx0 = Math.max(0, x0 - grow), bx1 = Math.min(w - 1, x1 + grow), by0 = Math.max(0, y0 - grow), by1 = Math.min(h - 1, y1 + grow);
      const tmp = new Uint8Array(w * h);
      for (let yy = by0; yy <= by1; yy++) for (let xx = bx0; xx <= bx1; xx++) {
        const a = Math.max(bx0, xx - grow), b = Math.min(bx1, xx + grow);
        for (let k = a; k <= b; k++) if (mask[yy * w + k]) { tmp[yy * w + xx] = 1; break; }
      }
      count = 0;
      for (let yy = by0; yy <= by1; yy++) for (let xx = bx0; xx <= bx1; xx++) {
        const a = Math.max(by0, yy - grow), b = Math.min(by1, yy + grow);
        let on = 0;
        for (let k = a; k <= b; k++) if (tmp[k * w + xx]) { on = 1; break; }
        mask[yy * w + xx] = on; count += on;
      }
      x0 = bx0; x1 = bx1; y0 = by0; y1 = by1;
    }
    return { mask, box: { x0, y0, x1, y1 }, count };
  }

  /* ---------- 선택·변형 ----------
    poly: [{x,y}...] 다각형(사각 선택은 네 점). 획은 점의 절반 이상이 안에 들면 고른다.
    변형 t = { tx, ty, sx, sy, rot }: 고른 네모(box)의 가운데를 기준으로 크기(sx,sy, 음수면 뒤집기)·돌리기(rot, 라디안) 뒤 옮기기(tx,ty).
    행렬 [a,b,c,d,e,f]: x' = a x + c y + e, y' = b x + d y + f (canvas setTransform과 같은 순서) */
  function inPoly(poly, x, y) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  }
  function strokesIn(strokes, poly) {
    const out = [];
    strokes.forEach((st, i) => {
      const p = st.pts || [];
      if (!p.length) return;
      let n = 0;
      for (const q of p) if (inPoly(poly, q.x, q.y)) n++;
      if (n * 2 >= p.length) out.push(i);
    });
    return out;
  }
  function transformMatrix(box, t) {
    const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2, co = Math.cos(t.rot || 0), si = Math.sin(t.rot || 0);
    const sx = t.sx ?? 1, sy = t.sy ?? 1, a = co * sx, b = si * sx, c = -si * sy, d = co * sy;
    return [a, b, c, d, cx + (t.tx || 0) - (a * cx + c * cy), cy + (t.ty || 0) - (b * cx + d * cy)];
  }
  const applyM = (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
  // 획 하나를 행렬로 옮긴 새 획 (원래 획은 고치지 않음). 굵기는 넓이 배율의 제곱근만큼
  function transformStroke(st, m) {
    const k = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1, r = v => Math.round(v * 10) / 10;
    return { ...st, size: Math.round((st.size ?? 1) * k * 100) / 100, pts: st.pts.map(p => { const q = applyM(m, p.x, p.y); return { ...p, x: r(q.x), y: r(q.y) }; }) };
  }

  /* ---------- 스크린톤 (망점) ----------
    (x,y) 픽셀이 톤으로 얼마나 덮이는지 0~1. kind 'dot'은 45도로 기운 점 망점, 'line'은 가로줄.
    step = 점·줄 사이 거리(px), den = 덮는 넓이 비율(0~1). 가장자리는 1px 부드럽게 (계단 없이) */
  function toneAlpha(kind, step, den, x, y) {
    den = Math.min(1, Math.max(0, den)); step = Math.max(2, step);
    if (den <= 0) return 0;
    if (den >= 1) return 1;
    const cx = x + 0.5, cy = y + 0.5;
    if (kind === 'line') { // 줄 두께 = den × step
      const v = cy / step, d = Math.abs(v - Math.round(v)) * step, half = den * step / 2;
      return Math.min(1, Math.max(0, half - d + 0.5));
    }
    const s2 = step / Math.SQRT2, u = (cx + cy) / s2, w = (cx - cy) / s2; // 45도 격자 (칸 넓이 = step²/2)
    let du = (u - Math.round(u)) * s2, dw = (w - Math.round(w)) * s2;
    if (den > 0.5) { // 진하면 점 대신 흰 구멍: 칸 가운데 사이(반 칸 어긋난 자리)를 비운다
      du = (u - Math.floor(u) - 0.5) * s2; dw = (w - Math.floor(w) - 0.5) * s2;
      const r = Math.sqrt((1 - den) * s2 * s2 / Math.PI);
      return Math.min(1, Math.max(0, Math.hypot(du, dw) - r + 0.5));
    }
    const r = Math.sqrt(den * s2 * s2 / Math.PI);
    return Math.min(1, Math.max(0, r - Math.hypot(du, dw) + 0.5));
  }

  /* ---------- 집중선·속도선 자 ----------
    ruler: { kind: 'focus', c: {x,y} } 집중선(가운데 c를 향하는 곧은 선) 또는 { kind: 'speed', a, b } 속도선(a→b 방향과 나란한 곧은 선).
    anchor: 그 획의 첫 점. 점 p를 자의 곧은 선 위로 옮긴 점을 돌려준다 (필압·시간은 그대로) */
  function rulerProject(ruler, anchor, p) {
    let bx, by, ux, uy;
    if (ruler.kind === 'focus') { bx = ruler.c.x; by = ruler.c.y; ux = anchor.x - bx; uy = anchor.y - by; }
    else { bx = anchor.x; by = anchor.y; ux = ruler.b.x - ruler.a.x; uy = ruler.b.y - ruler.a.y; }
    const len = Math.hypot(ux, uy);
    if (len < 1e-6) return p; // 가운데를 바로 눌렀으면 그대로
    ux /= len; uy /= len;
    const d = (p.x - bx) * ux + (p.y - by) * uy, r = v => Math.round(v * 10) / 10;
    return { ...p, x: r(bx + ux * d), y: r(by + uy * d) };
  }

  /* 원근 자: { kind: 'persp', vps: [소실점 1~2개] }. 획을 긋기 시작한 방향 m(첫 점 → 지금 점)에 가장 가까운 곧은 선을 고른다.
    후보: 소실점마다 그 점을 향하는 선, 지평선에 수직인 세로선, (1점 투시면) 지평선과 나란한 가로선. 돌려준 자는 rulerProject로 쓴다 */
  function perspPick(ruler, anchor, p) {
    const vps = ruler.vps || [], mx = p.x - anchor.x, my = p.y - anchor.y, ml = Math.hypot(mx, my);
    let hx = 1, hy = 0;
    if (vps.length > 1) { const l = Math.hypot(vps[1].x - vps[0].x, vps[1].y - vps[0].y); if (l > 1e-6) { hx = (vps[1].x - vps[0].x) / l; hy = (vps[1].y - vps[0].y) / l; } }
    const cands = vps.map(c => ({ kind: 'focus', c, ux: anchor.x - c.x, uy: anchor.y - c.y }));
    cands.push({ kind: 'speed', a: { x: 0, y: 0 }, b: { x: -hy, y: hx }, ux: -hy, uy: hx });
    if (vps.length < 2) cands.push({ kind: 'speed', a: { x: 0, y: 0 }, b: { x: hx, y: hy }, ux: hx, uy: hy });
    let best = null, bs = Infinity;
    for (const c of cands) {
      const l = Math.hypot(c.ux, c.uy);
      if (l < 1e-6) continue; // 소실점 바로 위에서 시작
      const s = ml < 1e-6 ? 0 : Math.abs(c.ux * my - c.uy * mx) / (l * ml); // 사잇각의 사인
      if (s < bs) { bs = s; best = c; }
    }
    if (!best) return null;
    const { ux, uy, ...r } = best;
    return r;
  }

  /* ---------- 혼합 모드: OpenRaster composite-op(svg: 뺀 이름) → 캔버스 globalCompositeOperation. 모르는 값은 보통으로 그리고 저장할 때는 그대로 ---------- */
  const BLENDS = { 'src-over': 'source-over', multiply: 'multiply', screen: 'screen', overlay: 'overlay', 'color-dodge': 'color-dodge', plus: 'lighter', darken: 'darken', lighten: 'lighten' };
  const blendOp = b => BLENDS[b] || 'source-over';
  /* 필압 곡선: 펜이 준 필압 p(0~1)를 손힘에 맞게 바꾼다. k는 -5~5. + 쪽은 살짝 눌러도 세게, - 쪽은 세게 눌러야 세게. 0은 그대로 */
  /* 그라데이션: 점 (x, y)가 시작(a) → 끝(b) 사이 어디쯤인지 0~1. linear는 a→b 방향으로, radial은 a에서의 거리 ÷ |ab| */
  function gradT(kind, a, b, x, y) {
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
    const t = kind === 'radial' ? Math.hypot(x - a.x, y - a.y) / Math.sqrt(L2) : ((x - a.x) * dx + (y - a.y) * dy) / L2;
    return Math.max(0, Math.min(1, t));
  }
  function pressCurve(p, k) {
    p = Math.max(0, Math.min(1, +p || 0));
    return k ? Math.pow(p, Math.pow(2, -k / 3)) : p;
  }

  /* ---------- .ndx 파일 (zip, OpenRaster 구조) ---------- */
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const unesc = s => String(s).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const safeName = s => String(s || '').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+|_+$/g, '') || 'layer';
  // layers: 위에서 아래 순서 [{ name, kind:'strokes'|'raster', opacity, visible, src, strokesPath }]
  function stackXml(w, h, layers) {
    const one = l => `<layer name="${esc(l.name)}" src="${esc(l.src)}"${l.kind === 'strokes' ? ` nado:strokes="${esc(l.strokesPath)}"` : ''} x="0" y="0" opacity="${num(l.opacity ?? 1, 3)}" visibility="${l.visible === false ? 'hidden' : 'visible'}" composite-op="svg:${esc(l.blend || 'src-over')}"${l.clip ? ' nado:clip="1"' : ''}${l.lock ? ' nado:lock="1"' : ''}${l.alphaLock ? ' nado:alpha-lock="1"' : ''}${l.maskPath ? ` nado:mask="${esc(l.maskPath)}"` : ''}/>`;
    const ls = []; // 폴더(l.folder가 같은 객체로 이어진 레이어들)는 안쪽 <stack>으로 묶는다 (한 단계)
    for (let i = 0; i < layers.length;) {
      const f = layers[i].folder;
      if (!f) { ls.push('    ' + one(layers[i++])); continue; }
      ls.push(`    <stack name="${esc(f.name || '')}" x="0" y="0" opacity="${num(f.opacity ?? 1, 3)}" visibility="${f.visible === false ? 'hidden' : 'visible'}"${f.collapsed ? ' nado:collapsed="1"' : ''}>`);
      while (i < layers.length && layers[i].folder === f) ls.push('      ' + one(layers[i++]));
      ls.push('    </stack>');
    }
    return `<?xml version="1.0" encoding="UTF-8"?>\n<image version="0.0.6" w="${w}" h="${h}" xres="72" yres="72" xmlns:nado="https://nadotool.com/ndx" nado:version="${VERSION}">\n  <stack>\n${ls.join('\n')}\n  </stack>\n</image>\n`;
  }
  function parseStackXml(xml) {
    const attrs = tag => { const o = {}; tag.replace(/([\w:-]+)="([^"]*)"/g, (_, k, v) => { o[k] = unesc(v); }); return o; };
    const img = /<image\b([^>]*)>/.exec(xml), ia = img ? attrs(img[1]) : {};
    const layers = [];
    let depth = 0, folder = null; // 안쪽 <stack> = 폴더 (더 깊은 폴더는 바깥 폴더에 함께 넣음)
    xml.replace(/<stack\b([^>]*)>|<\/stack>|<layer\b([^>]*?)\/?>/g, (m, sa, a) => {
      if (m.startsWith('</')) { depth--; if (depth <= 1) folder = null; return ''; }
      if (m.startsWith('<stack')) { depth++; if (depth === 2) { const o = attrs(sa); folder = { name: o.name || '', visible: o.visibility !== 'hidden', opacity: o.opacity !== undefined ? +o.opacity : 1, collapsed: o['nado:collapsed'] === '1' }; } return ''; }
      const o = attrs(a);
      layers.push({ name: o.name || '', src: o.src || '', strokesPath: o['nado:strokes'] || '', kind: o['nado:strokes'] ? 'strokes' : 'raster', opacity: o.opacity !== undefined ? +o.opacity : 1, visible: o.visibility !== 'hidden', blend: (o['composite-op'] || 'svg:src-over').replace(/^svg:/, ''), clip: o['nado:clip'] === '1', lock: o['nado:lock'] === '1', alphaLock: o['nado:alpha-lock'] === '1', maskPath: o['nado:mask'] || '', folder, x: +o.x || 0, y: +o.y || 0 }); // x·y: 다른 프로그램이 잘라 저장한 레이어 그림의 자리
      return '';
    });
    return { w: +ia.w || 0, h: +ia.h || 0, version: ia['nado:version'] || '', layers };
  }
  /* 만들기. doc = { w, h, brushes, layers: [{ name, kind, opacity, visible, png: Blob|Uint8Array, strokes? }], merged, thumb } */
  async function buildNdx(JSZip, doc, type = 'blob') {
    const zip = new JSZip();
    zip.file('mimetype', 'image/openraster', { compression: 'STORE' }); // OpenRaster: 맨 처음, 압축하지 않음
    const meta = doc.layers.map((l, i) => {
      const base = `data/${i + 1}_${safeName(l.name)}`;
      return { ...l, src: base + '.png', strokesPath: l.kind === 'strokes' ? base + '.ndxs' : '', maskPath: l.maskPng ? base + '.mask.png' : '' };
    });
    zip.file('stack.xml', stackXml(doc.w, doc.h, meta));
    meta.forEach((l, i) => {
      zip.file(l.src, doc.layers[i].png);
      if (l.maskPath) zip.file(l.maskPath, doc.layers[i].maskPng); // 레이어 마스크: 불투명 = 보임, 투명 = 가림
      if (l.kind === 'strokes') zip.file(l.strokesPath, serializeNdxs({ w: doc.w, h: doc.h, strokes: doc.layers[i].strokes || [], extra: doc.layers[i].extra || [] }));
    });
    zip.file('mergedimage.png', doc.merged);
    if (doc.thumb) zip.file('Thumbnails/thumbnail.png', doc.thumb);
    zip.file('brushes/brushes.txt', serializeBrushes(doc.brushes || parseBrushes(DEFAULT_BRUSHES_TXT)));
    for (const [p, data] of Object.entries(doc.extraFiles || {})) zip.file(p, data); // 모르는 파일도 그대로 (원칙 5)
    return zip.generateAsync({ type, mimeType: MIME, compression: 'DEFLATE' });
  }
  /* 읽기. 레이어 그림은 kind 그대로 Blob(브라우저) 또는 Uint8Array(type='uint8array') */
  async function readNdx(JSZip, data, type = 'blob') {
    const zip = await JSZip.loadAsync(data);
    const st = zip.file('stack.xml');
    if (!st) throw new Error('stack.xml이 없어요 (나도그림·OpenRaster 파일이 아니에요)');
    const stack = parseStackXml(await st.async('string'));
    const bf = zip.file('brushes/brushes.txt');
    const brushes = { ...parseBrushes(DEFAULT_BRUSHES_TXT), ...(bf ? parseBrushes(await bf.async('string')) : {}) };
    const known = new Set(['mimetype', 'stack.xml', 'mergedimage.png', 'Thumbnails/thumbnail.png', 'brushes/brushes.txt']);
    const layers = [];
    for (const l of stack.layers) {
      known.add(l.src); if (l.strokesPath) known.add(l.strokesPath); if (l.maskPath) known.add(l.maskPath);
      const f = zip.file(l.src), sf = l.strokesPath && zip.file(l.strokesPath);
      const layer = { name: l.name, kind: sf ? 'strokes' : 'raster', opacity: l.opacity, visible: l.visible, blend: l.blend, clip: l.clip, lock: l.lock, alphaLock: l.alphaLock, folder: l.folder || null, ...(l.x || l.y ? { x: l.x, y: l.y } : {}), png: f ? await f.async(type) : null };
      const mf = l.maskPath && zip.file(l.maskPath); if (mf) layer.maskPng = await mf.async(type);
      if (sf) { const d = parseNdxs(await sf.async('string')); layer.strokes = d.strokes; layer.extra = d.extra; }
      layers.push(layer);
    }
    const extraFiles = {};
    for (const [p, f] of Object.entries(zip.files)) if (!f.dir && !known.has(p)) extraFiles[p] = await f.async(type);
    const mf = zip.file('mergedimage.png');
    return { w: stack.w, h: stack.h, version: stack.version, layers, brushes, merged: mf ? await mf.async(type) : null, extraFiles };
  }
  // 미리보기만 꺼낸다 (편집기 표시·Claude에게 보낼 그림)
  async function ndxPreview(JSZip, data, type = 'blob') {
    const zip = await JSZip.loadAsync(data), f = zip.file('mergedimage.png');
    return f ? f.async(type) : null;
  }

  return { VERSION, MIME, DEFAULT_BRUSHES_TXT, parseBrushes, serializeBrushes, parseNdxs, serializeNdxs, stamps, stamper, stampsBox, floodMask, inPoly, strokesIn, transformMatrix, applyM, transformStroke, rulerProject, toneAlpha, BLENDS, blendOp, pressCurve, perspPick, gradT, strokeBox, meets, strokeStyle, drawStamps, renderStroke, renderStrokes, hitStrokes, stackXml, parseStackXml, buildNdx, readNdx, ndxPreview };
});
