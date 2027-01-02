// 나도메모 영상 이어 붙이기와 장면 전환 (01-01 대표님 "릴스 결과와 저장소의 여러 영상 이어 붙이기에 장면 전환 고르기", 이음 안·총괄31).
// 크레딧 없음: 모두 이 폰 안에서 재생하며 다시 녹화한다.
// - 전환 이름은 드라마와 같은 여섯 가지(MemoFx.TR). 크로스 디졸브만 다르다: 재생기 둘을 함께 돌려 두 영상이 모두 움직이며 겹치고, 겹친 만큼 전체가 짧아진다
// - 드라마의 이어 붙이기(drama.js joinClips)는 모양·전환·길이를 그대로 지키려고 따로 둔다. 녹화기를 켜는 tape()만 함께 쓴다(라이트 lite/script.js도)
// - 미리보기와 저장은 같은 play()를 쓴다. 다른 것은 어디에 그리고 소리를 어디로 보내는지뿐
// - 01-01 나도보드 라이트(lite/lite.js)도 이 창과 이어 붙이기를 함께 쓴다. 메모와 다른 것(요소·문구·창·말풍선)은 panel의 ui로 넘겨받는다
// - 화면 요소에 기대지 않는 셈(fit·size·box)과 차례(play)는 tests/memo-join-0101.test.js에서 본다
'use strict';
const MemoJoin = (() => {
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const EDGE = 0.5;  // 시작·끝 페이드(초)
  const READY = 250, WARM = 12000; // 녹화기가 이 안(ms)에 첫 결과를 내면 준비된 것, 첫 결과를 기다리는 가장 긴 시간
  const ROOM = 0.9;  // 영상 하나에서 앞뒤 전환이 쓸 수 있는 몫. 나머지는 온전한 그림으로 남긴다

  // ---- 셈 ----
  // 전환이 앞 영상 끝(a)과 다음 영상 처음(b)에서 쓰는 시간
  const use = (k, d) => k === 'dissolve' ? { a: d, b: d } : k === 'slide' ? { a: 0, b: d } : k === 'fade' || k === 'flash' ? { a: d / 2, b: d / 2 } : { a: 0, b: 0 };
  // 영상 길이들과 고른 전환 → 실제로 쓸 시간. 영상이 짧거나 앞뒤 전환이 부딪치면 그 영상에 닿은 전환을 같은 비율로 줄인다(종류는 바꾸지 않음, 줄인 것은 cut으로 알림)
  // 돌려줌: { seams: [{ k, d, cut, over, a, b, gap }], in, out, inCut, outCut, total }
  function fit(durs, seams = [], edge = {}) {
    const n = durs.length, want = [], low = x => Math.floor(x * 100 + 1e-6) / 100;
    for (let i = 0; i < n - 1; i++) want.push({ k: seams[i]?.k || 'none', d: +seams[i]?.d || 0 });
    const ein = +edge?.in || 0, eout = +edge?.out || 0;
    const rate = durs.map((D, i) => {
      const need = (i ? use(want[i - 1].k, want[i - 1].d).b : ein) + (i < n - 1 ? use(want[i].k, want[i].d).a : eout);
      return need > D * ROOM ? D * ROOM / need : 1;
    });
    const out = want.map(({ k, d }, i) => {
      if (k === 'none') return { k, d: 0, cut: false, over: 0, a: 0, b: 0, gap: 0 };
      const f = k === 'black' ? 1 : Math.min(rate[i], rate[i + 1]), dd = f < 1 ? low(d * f) : d, u = use(k, dd);
      return { k, d: dd, cut: dd < d, over: k === 'dissolve' ? dd : 0, a: u.a, b: u.b, gap: k === 'black' ? dd : 0 };
    });
    const inD = rate[0] < 1 ? low(ein * rate[0]) : ein, outD = rate[n - 1] < 1 ? low(eout * rate[n - 1]) : eout;
    const total = durs.reduce((a, b) => a + b, 0) + out.reduce((a, x) => a + x.gap - x.over, 0);
    return { seams: out, in: inD, out: outD, inCut: inD < ein, outCut: outD < eout, total };
  }
  const near = (a, b) => Math.abs(a / b - 1) <= 0.04;
  const even = x => Math.max(2, Math.round(x / 2) * 2);
  // 나올 영상의 크기: 모두 같은 비율이면 그 비율로, 섞이면 첫 영상의 방향대로 세로 720×1280 · 가로 1280×720
  // big(라이트): 720보다 큰 영상이 있으면 줄이지 않고 짧은 쪽 1080까지
  function size(list, big = false) {
    const r = list.map(x => x.w / x.h), s = big ? Math.min(1080, Math.max(720, ...list.map(x => Math.min(x.w, x.h)))) : 720, l = s * 16 / 9;
    if (!r.every(x => near(x, r[0])) || near(r[0], 9 / 16) || near(r[0], 16 / 9)) return r[0] > 1 ? { W: even(l), H: even(s) } : { W: even(s), H: even(l) };
    const h = Math.min(s / Math.min(r[0], 1), l / Math.max(r[0], 1)); // 짧은 쪽 720까지, 긴 쪽 1280까지(big이면 그만큼 크게)
    return { W: even(r[0] * h), H: even(h) };
  }
  // 찌그러지지 않게 놓을 자리. 비율이 4% 안으로 비슷하면 꽉 채우고(가장자리 조금 잘림), 다르면 다 보이게 넣고 남는 곳은 검정
  function box(w, h, W, H) {
    const full = near(w / h, W / H), s = full ? Math.max(W / w, H / h) : Math.min(W / w, H / h);
    return { x: (W - w * s) / 2, y: (H - h * s) / 2, w: w * s, h: h * s, full };
  }

  // ---- 재생기 ----
  function event(v, name, change) {
    return new Promise((res, rej) => {
      const end = e => { clearTimeout(timer); v.removeEventListener(name, ok); v.removeEventListener('error', no); e ? rej(e) : res(); };
      const ok = () => end(), no = () => end(new Error('clip')), timer = setTimeout(no, 15000);
      v.addEventListener(name, ok); v.addEventListener('error', no); change();
    });
  }
  const make = (tag, o) => Object.assign(document.createElement(tag), o), sheet = (w, h) => make('canvas', { width: w, height: h });
  // 길이·크기·첫 그림. 이 폰에서 녹화한 영상은 길이가 적혀 있지 않을 수 있어(Infinity) 끝까지 옮겨 잰다
  async function meta(blob) {
    const v = make('video', { playsInline: true, preload: 'auto', muted: true }), url = URL.createObjectURL(blob);
    try {
      await event(v, 'loadeddata', () => { v.src = url; });
      const w = v.videoWidth, h = v.videoHeight; if (!w || !h) throw new Error('clip');
      const f = 360 / Math.min(w, h), frame = sheet(even(w * f), even(h * f)); frame.getContext('2d').drawImage(v, 0, 0, frame.width, frame.height);
      if (!Number.isFinite(v.duration)) await event(v, 'seeked', () => { v.currentTime = 1e9; });
      const dur = Number.isFinite(v.duration) ? v.duration : v.currentTime;
      if (!(dur >= 0.1)) throw new Error('clip');
      return { dur, w, h, frame };
    } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
  }

  /* 차례로 틀며 그린다. 재생기는 둘뿐이고 번갈아 쓴다(영상이 몇 개여도 한꺼번에 푸는 것은 둘까지).
     clips: [{ blob, from, to, cues }] — from·to는 그 영상 안의 초. plan: fit()이 돌려준 것
     rec: { go, hold } 녹화 켜기(준비될 때까지 기다림)·이어 가기, 잠깐 세우기(미리보기는 빈 함수). alive(): 거짓이면 그만. gone: 거절되면 그 까닭으로 끝남 */
  async function play({ clips, plan, ctx, W, H, audio, sink, rec, gone, alive, step, ctl }) {
    let dead = false; gone.catch(() => { dead = true; });
    const slots = [0, 1].map(() => {
      const v = make('video', { playsInline: true, preload: 'auto' }), gain = audio.createGain(), src = audio.createMediaElementSource(v);
      src.connect(gain); gain.connect(sink); return { v, gain, src, url: '' };
    });
    const buf = sheet(W, H), bctx = buf.getContext('2d'), snap = sheet(W, H), sctx = snap.getContext('2d'); // snap: 슬라이드에서 밀려 나가는 앞 영상의 마지막 그림
    const clear = s => { s.v.pause(); s.v.removeAttribute('src'); s.v.load(); if (s.url) URL.revokeObjectURL(s.url); s.url = ''; };
    const load = async (s, c) => {
      clear(s); s.url = URL.createObjectURL(c.blob);
      await event(s.v, 'loadeddata', () => { s.v.src = s.url; });
      if (c.from > 0) await event(s.v, 'seeked', () => { s.v.currentTime = c.from; });
      s.gain.gain.cancelScheduledValues(0); s.gain.gain.value = 1;
    };
    const put = (g, v) => { const b = box(v.videoWidth, v.videoHeight, W, H); if (!b.full) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); } g.drawImage(v, b.x, b.y, b.w, b.h); };
    const fitted = v => { put(bctx, v); return buf; };
    const cover = q => { if (q <= 0) return; ctx.save(); ctx.globalAlpha = clamp(q); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.restore(); };
    const subs = (c, tt) => MemoFx.paint(ctx, c.cues, tt, W, H, c.style); // 자막은 MemoFx.paint 한 곳에서만 그린다(움직임도 거기에 얹는다)
    const wait = p => Promise.race([gone, p]);
    // 화면마다 fn을 부르다가 참을 돌려주면 끝
    const watch = (fn, secs) => wait(new Promise((res, rej) => {
      const limit = performance.now() + (secs + 8) * 1000;
      const tick = () => {
        if (dead) return;
        if (document.hidden) return rej(new Error('hidden'));
        if (alive && !alive()) return rej(new Error('closed'));
        if (performance.now() > limit) return rej(new Error('clip'));
        try { if (fn()) res(); else requestAnimationFrame(tick); } catch (e) { rej(e); }
      };
      requestAnimationFrame(tick);
    }));
    try {
      let ready = load(slots[0], clips[0]), live = false; // live: 앞 영상과 겹치며 이미 재생되고 있음
      for (const [i, c] of clips.entries()) {
        if (ctl?.halted) throw new Error('stopped');
        step?.(i);
        const s = slots[i % 2], other = slots[(i + 1) % 2], next = clips[i + 1], left = plan.seams[i - 1], right = next ? plan.seams[i] : null;
        const tt = () => s.v.currentTime, rem = () => c.to - s.v.currentTime, done = () => s.v.ended || rem() <= 0;
        const one = () => {
          const t = tt(), r = rem();
          if (left && !left.over && left.b && t < left.b) MemoFx.trIn(ctx, left.k, t / left.b, W, H, fitted(s.v), snap); else put(ctx, s.v);
          if (right && !right.over && right.a && r < right.a) MemoFx.trOut(ctx, right.k, 1 - r / right.a, W, H);
          subs(c, t);
          if (!i && plan.in && t < plan.in) cover(1 - t / plan.in);
          if (!next && plan.out && r < plan.out) cover(1 - (r - 0.05) / plan.out); // 끝나기 조금 전에 다 어두워지게
        };
        if (!live) { await wait(ready); one(); await wait(rec.go()); await wait(s.v.play()); }
        live = false;
        let got = false; ready = next ? load(other, next).then(() => { got = true; }) : null; ready?.catch(() => {}); // 다음 영상은 지금 영상이 도는 동안 미리 준비
        const over = right?.over || 0;
        await watch(() => { if (s.v.error) throw new Error('clip'); one(); return done() || (over > 0 && rem() <= over); }, c.to - c.from);
        if (over) {
          if (!got) { rec.hold(); s.v.pause(); await wait(ready); rec.go(); await wait(s.v.play()); } // 준비가 늦으면 녹화를 세우고 기다린다(결과에는 빈 데가 없음)
          fade(audio, s.gain, other.gain, Math.max(0.05, rem()));
          let bad = false; other.v.play().catch(() => { bad = true; });
          await watch(() => {
            if (s.v.error || other.v.error) throw new Error('clip');
            if (bad || (s.v.paused && !s.v.ended && rem() > 0.1)) throw new Error('dual'); // 둘을 함께 틀지 못하는 기기
            const q = clamp(1 - rem() / over), b = fitted(other.v);
            put(ctx, s.v); ctx.save(); ctx.globalAlpha = q; ctx.drawImage(b, 0, 0); ctx.restore();
            if (q < 0.5) subs(c, tt()); else subs(next, other.v.currentTime); // 자막은 가운데에서 바뀐다
            return done();
          }, over);
          if (other.v.currentTime - next.from <= 0.01) throw new Error('dual'); // 겹치는 동안 다음 영상이 한 번도 움직이지 않음
          s.v.pause(); live = true;
        } else {
          s.v.pause();
          if (right?.k === 'slide') put(sctx, s.v);
          if (right?.gap) { const until = performance.now() + right.gap * 1000; await watch(() => { cover(1); return performance.now() >= until; }, right.gap); }
          if (next) rec.hold();
        }
      }
    } finally { dead = true; for (const s of slots) { clear(s); s.src.disconnect(); s.gain.disconnect(); } }
  }
  // 겹치는 동안 앞 소리는 줄고 뒤 소리는 커진다. 가운데에서 둘이 함께 작아지지 않는 곡선
  function fade(audio, a, b, secs) {
    const N = 32, down = new Float32Array(N), up = new Float32Array(N);
    for (let i = 0; i < N; i++) { const q = i / (N - 1); down[i] = Math.cos(q * Math.PI / 2); up[i] = Math.sin(q * Math.PI / 2); }
    for (const [g, curve] of [[a.gain, down], [b.gain, up]]) { g.cancelScheduledValues(0); g.setValueCurveAtTime(curve, audio.currentTime, secs); }
  }
  // 멈추는 까닭(화면을 나감·[멈추기]·앱 닫힘)을 한 약속으로
  function leaving(ctl) {
    let off; const gone = new Promise((_, rej) => {
      const left = () => { if (document.hidden) rej(new Error('hidden')); }, shut = () => rej(new Error('hidden'));
      if (ctl) ctl.stop = () => rej(new Error('stopped'));
      document.addEventListener('visibilitychange', left); addEventListener('pagehide', shut);
      off = () => { document.removeEventListener('visibilitychange', left); removeEventListener('pagehide', shut); };
      left();
    });
    gone.catch(() => {}); return { gone, off };
  }
  async function sound() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('unsupported');
    const audio = new Audio(); // 누른 직후가 아니면 소리를 열어 주지 않는 브라우저가 있어 2.5초까지만 기다림(drama.js와 같음)
    try { await Promise.race([audio.resume(), new Promise((_, rej) => setTimeout(() => rej(new Error('gesture')), 2500))]); return audio; }
    catch (e) { audio.close().catch(() => {}); throw e; }
  }
  const metas = items => Promise.all(items.map(async x => { if (!x.meta) x.meta = await meta(x.blob); return x.meta; }));
  // 자막 모양은 영상마다 다를 수 있다(x.style). 없으면 job의 것, 그것도 없으면 이 폰에 기억한 것
  const styleOf = (x, job) => x.style || job.style || MemoFx.style();
  const fonts = (items, job) => job.subs ? Promise.all(items.filter(x => x.rows?.length).map(x => MemoFx.fontReady(styleOf(x, job)))).then(x => [...new Set(x.flat())]) : Promise.resolve([]); // 받지 못한 글꼴 이름들
  const clipOf = (x, job, from = 0, to = x.meta.dur) => ({ blob: x.blob, from, to, style: styleOf(x, job), cues: job.subs && x.rows?.length ? MemoFx.cues(x.rows, x.meta.dur) : [] });

  /* 녹화기 하나: 캔버스(ctx)의 그림과 stream에 담긴 소리를 영상으로. 이 파일의 run, 드라마와 릴스 자막(drama.js joinClips)이 함께 쓴다(라이트는 run을 씀).
     go(): 켜기(준비될 때까지 기다림)·이어 가기, hold(): 잠깐 세우기, stop(): 마치고 영상을 돌려줌, end(): 뒤처리(언제 불러도 됨), fault: 녹화가 깨지면 거절됨
     01-01 이음 반례: 녹화기가 켜지는 동안(바쁜 PC는 1~3초) 크롬은 그림을 11장까지만 받아 두고 나머지를 버려, 길이는 맞는데 전환이 통째로 비었다.
     첫 그림을 잠깐 넣어 보고 READY 안에 첫 결과가 나올 때까지 녹화기를 버리고 다시 켠다(두 번째부터는 대개 0.1초). 그것도 버리고 새로 켠 녹화기로 바로 재생을 시작한다:
     준비하며 넣은 첫 그림이 결과에 남으면 앞이 0.1초쯤 길어지고 소리와 전환이 그만큼 밀린다(01-01 이음 검수, 새로 켜는 방법도 이음이 재어 봄).
     준비 전에 pause()로 세우면 mp4가 깨지므로 세우지 않는다. WARM 동안 아무 결과도 없으면 예전처럼 바로 시작한다 */
  function tape({ stream, ctx, mimeType = '', bits = 4000000 }) {
    let recorder = null, ended = false, broke, result; const fault = new Promise((_, rej) => { broke = rej; }); fault.catch(() => {});
    // 녹화기 하나를 켠다. first: 첫 결과가 나온 때(그림과 소리가 둘 다 들어와 실제로 만들기 시작함)
    const open = () => {
      const r = recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: bits }), parts = []; let hit;
      const first = new Promise(res => { hit = res; });
      r.ondataavailable = e => { if (e.data.size) { parts.push(e.data); hit(true); } };
      result = new Promise(res => { r.onstop = () => res(new Blob(parts, { type: r.mimeType || mimeType })); });
      r.onerror = e => { if (r === recorder) broke(e.error || new Error('clip')); };
      r.start(250); return first;
    };
    const nap = ms => new Promise(res => setTimeout(res, ms));
    const shut = () => { const r = recorder; recorder = null; if (r && r.state !== 'inactive') r.stop(); };
    const ready = async () => {
      const until = performance.now() + WARM;
      while (!ended && performance.now() < until) {
        const at = performance.now(), first = open(); let ok = false; first.then(() => { ok = true; });
        for (let drawn = 0; !ok && !ended && performance.now() - at < WARM;) {
          if (drawn < 8 && performance.now() - at >= drawn * 33) { ctx.drawImage(ctx.canvas, 0, 0); drawn++; } // 같은 그림을 다시 그려야 캔버스가 한 장을 내보낸다. 11장을 넘기지 않게 8장까지
          recorder.requestData();
          await nap(8);
        }
        const quick = performance.now() - at <= READY;
        shut(); if (!ok || quick) break;
      }
      if (!ended) { open(); ctx.drawImage(ctx.canvas, 0, 0); } // 첫 그림부터 담기게 한 번 다시 그림
    };
    return {
      fault,
      go() { if (!recorder) return ready(); if (recorder.state === 'paused') recorder.resume(); },
      hold() { if (recorder.state === 'recording') recorder.pause(); },
      async stop() { recorder.stop(); return Promise.race([fault, result]); },
      end() { ended = true; if (recorder && recorder.state !== 'inactive') recorder.stop(); },
    };
  }

  /* 이어 붙여 영상 하나로. job: { items: [{ blob, rows, style }], seams: [{ k, d }], edge: { in, out }, subs, style, big }
     style: 자막 모양(영상마다 items의 style이 먼저, 없으면 이 폰에 기억한 것), big: 720보다 큰 영상을 줄이지 않고 더 선명하게(라이트)
     Error: unsupported · hidden · stopped · dual(두 영상을 함께 틀지 못함) · clip(읽지 못한 영상) */
  async function run(job, step, ctl) {
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error('unsupported');
    const kind = avc => ['video/mp4;codecs=' + avc + ',mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'].find(x => MediaRecorder.isTypeSupported(x));
    if (!kind('avc1.42001f')) throw new Error('unsupported');
    const audio = await sound(), { gone, off } = leaving(ctl);
    let stream, tp;
    try {
      if (ctl?.halted) throw new Error('stopped');
      const list = await Promise.race([gone, metas(job.items)]), plan = fit(list.map(x => x.dur), job.seams, job.edge), { W, H } = size(list, job.big);
      const mimeType = kind(W * H > 1280 * 720 ? 'avc1.420028' : 'avc1.42001f'); // 앞 것은 1280×720까지만 담을 수 있는 등급이라 더 크면 한 단계 위
      await Promise.race([gone, fonts(job.items, job)]);
      const canvas = sheet(W, H), sink = audio.createMediaStreamDestination();
      stream = canvas.captureStream(30); for (const x of sink.stream.getAudioTracks()) stream.addTrack(x);
      tp = tape({ stream, ctx: canvas.getContext('2d'), mimeType, ...(job.big ? { bits: 6000000 } : {}) });
      await play({ clips: job.items.map(x => clipOf(x, job)), plan, ctx: canvas.getContext('2d'), W, H, audio, sink, rec: tp, gone: Promise.race([gone, tp.fault]), step, ctl });
      const blob = await tp.stop(); if (!blob.size) throw new Error('clip');
      return blob;
    } finally {
      off(); tp?.end();
      for (const x of stream?.getTracks() || []) x.stop();
      await audio.close().catch(() => {});
    }
  }
  /* 고른 이음매만 미리보기: 앞뒤로 1.2초씩. where: 이음매 번호, 또는 'in'·'out'(시작·끝 페이드). 결과와 같은 play()로 그린다 */
  async function preview(job, where, canvas, ctl) {
    const audio = await sound(), { gone, off } = leaving(ctl), PAD = 1.2;
    try {
      if (ctl?.halted) throw new Error('stopped');
      const list = await Promise.race([gone, metas(job.items)]), plan = fit(list.map(x => x.dur), job.seams, job.edge), none = { seams: [], in: 0, out: 0 };
      await Promise.race([gone, fonts(job.items, job)]);
      let clips, part;
      if (where === 'in') { const x = job.items[0]; clips = [clipOf(x, job, 0, Math.min(x.meta.dur, plan.in + PAD))]; part = { ...none, in: plan.in }; }
      else if (where === 'out') { const x = job.items[job.items.length - 1]; clips = [clipOf(x, job, Math.max(0, x.meta.dur - plan.out - PAD))]; part = { ...none, out: plan.out }; }
      else {
        const m = plan.seams[where], a = job.items[where], b = job.items[where + 1];
        clips = [clipOf(a, job, Math.max(0, a.meta.dur - m.a - PAD)), clipOf(b, job, 0, Math.min(b.meta.dur, m.b + PAD))]; part = { ...none, seams: [m] };
      }
      await play({ clips, plan: part, ctx: canvas.getContext('2d'), W: canvas.width, H: canvas.height, audio, sink: audio.destination, rec: { go() {}, hold() {} }, gone, alive: () => canvas.isConnected, ctl });
    } finally { off(); await audio.close().catch(() => {}); }
  }

  // ---- 창: 영상 순서 → 장면 전환 → 그 구간 미리보기 → 이어 붙이기. 한 편이면 시작·끝만, 두 편부터 이음매가 열린다 ----
  // items: [{ id, label, blob, rows }], pool: 더할 수 있는 저장소 영상 [{ id, label, get() → item }], base: 뺄 수 없는 영상(지금 릴스), 없으면 두 편은 남김. 돌려줌: { items, seams, edge, subs } 또는 null(그만두기)
  // ui: 창이 기대는 도구 { el, t, dialog, tip(요소, 말풍선 문구 열쇠) }. 메모는 제 것을 그대로, 라이트는 자기 것을 넘긴다. style·big은 run의 것 그대로
  const memoUi = () => ({ el, t, dialog, tip: (node, key) => { node.dataset.tipKey = key; } });
  async function panel({ items, seams = [], edge = null, subs = MemoFx.on(), pool = [], base = '', style = null, big = false, ui = memoUi() }) {
    const { el, t, dialog, tip } = ui;
    const job = { items: [...items], seams: items.slice(1).map((_, i) => MemoFx.trOf(seams[i])), edge: { in: +edge?.in || 0, out: +edge?.out || 0 }, subs, ...(style ? { style } : {}), ...(big ? { big } : {}) };
    await metas(job.items);
    const cv = el('canvas', { class: 'fx-prev join-prev', 'data-tip-key': 'tip.joinPrev' }), say = el('p', { class: 'muted', role: 'status' }), why = el('p', { class: 'muted' }), total = el('b', { role: 'status' });
    const list = el('ol', { class: 'join-list join-edit' }), more = el('div'), all = el('div'), sub = el('div');
    let now = null, notes = [];
    const stop = () => { if (now) { now.halted = true; now.stop?.(); now = null; } };
    const see = where => el('button', { type: 'button', class: 'ghost', text: t('join.see'), 'data-tip-key': 'tip.joinSee', on: { click: async () => {
      stop(); const ctl = now = {}; say.textContent = '';
      try { await preview(job, where, cv, ctl); }
      catch (e) { if (now === ctl && !['closed', 'stopped', 'hidden'].includes(e?.message)) say.textContent = t(e?.message === 'dual' ? 'join.dual' : 'join.seeFail'); }
      finally { if (now === ctl) now = null; }
    } } });
    const kinds = (cur, fn, hint, only) => el('select', { 'aria-label': t('tr.title'), 'data-tip-key': hint, on: { change: e => fn(e.target.value) } }, ...(only || MemoFx.TR).map(k => el('option', { value: k, text: t('tr.' + k), selected: k === cur })));
    const secs = (cur, fn) => el('select', { 'aria-label': t('tr.len'), 'data-tip-key': 'tip.trSec', on: { change: e => fn(+e.target.value) } }, ...MemoFx.SECS.map(s => el('option', { value: String(s), text: t('tr.sec', { s }), selected: s === cur })));
    // 고른 값이 바뀌면 길이·줄인 시간만 다시 셈한다(고르던 칸은 그대로 둠)
    const sum = () => {
      const p = fit(job.items.map(x => x.meta.dur), job.seams, job.edge), one = x => String(Math.round(x * 10) / 10), over = p.seams.reduce((a, x) => a + x.over, 0);
      total.textContent = t('join.total', { s: one(p.total) }) + (over ? ' · ' + t('join.over', { s: one(over) }) : '');
      for (const [where, note, len, btn] of notes) {
        const m = where === 'in' ? { k: p.in ? 'fade' : 'none', d: p.in, cut: p.inCut } : where === 'out' ? { k: p.out ? 'fade' : 'none', d: p.out, cut: p.outCut } : p.seams[where];
        note.textContent = m.cut ? t('join.cut', { s: String(m.d) }) : ''; note.hidden = !m.cut; btn.hidden = m.k === 'none'; if (len) len.hidden = m.k === 'none';
      }
      const go = cv.isConnected && document.querySelector('#dlg .btns .pri'), two = job.items.length > 1;
      why.textContent = t(two ? 'my.join.why' : 'join.whyOne');
      if (go) { go.textContent = t(two ? 'my.join.go' : 'fx.apply'); tip(go, two ? 'tip.myJoinGo' : 'tip.joinEdge'); }
    };
    const row = (where, name, pick, len) => { const note = el('small', { class: 'muted', hidden: true }), btn = see(where); notes.push([where, note, len, btn]); return el('li', { class: 'join-seam' }, el('span', { class: 'muted', text: name }), pick, len, btn, note); };
    const edgeRow = k => row(k, t('join.' + k), kinds(job.edge[k] ? 'fade' : 'none', v => { stop(); job.edge[k] = v === 'fade' ? EDGE : 0; sum(); }, 'tip.joinEdgePick', ['none', 'fade']), null);
    const move = (i, j) => { stop(); [job.items[i], job.items[j]] = [job.items[j], job.items[i]]; paint(); };
    const drop = i => { stop(); job.items.splice(i, 1); job.seams.splice(Math.min(i, job.seams.length - 1), 1); paint(); };
    /* 01-02 읽는 빠르기와 상관없이 누른 차례대로 넣는다. 아직 읽는 중에 [이어 붙이기]를 누르면 빼고 만들지 않고, 이 창에서 기다렸다가 다 들어오면 이어서 진행한다.
       못 읽은 것이 있으면 진행하지 않고 이 창에 그대로 알린다 */
    const waiting = new Set(); let tail = Promise.resolve(), goBtn = null;
    const add = (p, b) => {
      if (waiting.has(p.id)) return; waiting.add(p.id); b.disabled = true; stop(); if (!goBtn) say.textContent = '';
      const got = (async () => { const x = await p.get(); await metas([x]); return x; })(); got.catch(() => {});
      tail = tail.then(async () => {
        let bad = false; try { const x = await got; if (!job.items.some(y => y.id === x.id)) { job.items.push(x); job.seams.push(MemoFx.trOf(null)); } } catch { bad = true; }
        waiting.delete(p.id); paint();
        const go = goBtn; if (bad || go && !waiting.size) { goBtn = null; if (go) go.disabled = false; say.textContent = bad ? t('join.addFail') : ''; }
        if (!bad && go && !waiting.size && go.isConnected && cv.isConnected) go.click();
      });
      return tail;
    };
    const hold = e => { // 읽는 중에 누른 [이어 붙이기]
      const go = waiting.size && cv.isConnected && e.target?.closest?.('#dlg .btns .pri'); if (!go) return;
      e.stopImmediatePropagation(); e.preventDefault(); stop(); goBtn = go; go.disabled = true; say.textContent = t('join.adding');
    };
    const paint = () => {
      const { W, H } = size(job.items.map(x => x.meta)), n = job.items.length; notes = [];
      cv.width = W / 2; cv.height = H / 2; cv.classList.toggle('wide', W > H);
      { const f = job.items[0].meta.frame, b = box(f.width, f.height, cv.width, cv.height), g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(f, b.x, b.y, b.w, b.h); }
      const rows = [edgeRow('in')], key = (text, hint, off, click) => el('button', { type: 'button', class: 'ghost', text: t(text), 'data-tip-key': hint, disabled: off, on: { click } });
      job.items.forEach((x, i) => {
        rows.push(el('li', { class: 'join-clip' }, el('span', { class: 'grow', text: (i + 1) + '. ' + x.label }), ...(n > 1 ? [key('my.join.up', 'tip.myJoinUp', i === 0, () => move(i, i - 1)), key('my.join.down', 'tip.myJoinDown', i === n - 1, () => move(i, i + 1)), ...(base ? x.id !== base : n > 2) ? [key('join.drop', 'tip.joinDrop', false, () => drop(i))] : []] : [])));
        if (i < n - 1) { const m = job.seams[i]; rows.push(row(i, t('join.between', { a: i + 1, b: i + 2 }), kinds(m.k, k => { stop(); m.k = k; sum(); }, 'tip.joinSeam'), secs(m.d, d => { stop(); m.d = d; sum(); }))); }
      });
      rows.push(edgeRow('out')); list.replaceChildren(...rows);
      const pick = { ...MemoFx.trOf(job.seams[0]) };
      all.replaceChildren(...(job.seams.length > 1 ? [el('div', { class: 'fx-row' }, el('span', { text: t('join.all') }), kinds(pick.k, k => { pick.k = k; }, 'tip.joinSeam'), secs(pick.d, d => { pick.d = d; }),
        key('join.allGo', 'tip.joinAll', false, () => { stop(); job.seams = job.seams.map(() => ({ ...pick })); paint(); }))] : []));
      const left = pool.filter(p => !job.items.some(x => x.id === p.id));
      more.replaceChildren(...(left.length ? [el('details', {}, el('summary', { text: t('join.add'), 'data-tip-key': 'tip.joinAdd' }), el('div', { class: 'join-pool' }, ...left.map(p => el('button', { type: 'button', class: 'ghost', text: p.label, disabled: waiting.has(p.id), 'data-tip-key': 'tip.joinAddOne', on: { click: e => { void add(p, e.currentTarget); } } }))))] : []));
      sub.replaceChildren(...(job.items.some(x => x.rows?.length) ? [el('label', { class: 'pref', 'data-tip-key': 'tip.joinSubs' }, el('input', { type: 'checkbox', checked: job.subs, on: { change: e => { stop(); job.subs = e.target.checked; } } }), el('span', { text: t('dr.subs') }))] : []));
      sum();
    };
    paint();
    const two = job.items.length > 1;
    document.addEventListener?.('click', hold, true);
    const r = await dialog({ title: t('tr.title'), guide: MemoFx.how(ui, base ? 'join' : 'many'), extra: el('div', { class: 'join-panel' }, cv, all, list, more, sub, total, say, why),
      buttons: [{ key: 'dlg.cancel', tip: 'tip.cancel', value: null }, { key: two ? 'my.join.go' : 'fx.apply', tip: two ? 'tip.myJoinGo' : 'tip.joinEdge', value: 'go' }] });
    document.removeEventListener?.('click', hold, true); stop();
    return r === 'go' ? { ...job, items: [...job.items], seams: job.seams.map(x => ({ ...x })) } : null; // 사본: 창이 닫힌 뒤 늦게 온 영상이 만드는 목록을 바꾸지 않게
  }
  return { fit, size, box, play, meta, tape, fonts, run, preview, panel };
})();
if (typeof window !== 'undefined') window.MemoJoin = MemoJoin;
