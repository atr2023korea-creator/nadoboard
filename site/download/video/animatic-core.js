// 나도 애니매틱 핵심: 작품 폴더(.ndc)를 읽어 컷마다 그림·길이·자막을 정한다.
// 브라우저(animatic.html)와 node 시험이 함께 쓴다. 화면·그리기는 여기 두지 않는다.
// .ndc 읽기는 viewer.html의 parse를 영상에 필요한 만큼만 줄인 것 (형식: NDC-SPEC.md v0.2 + medium)
'use strict';
(function (root) {
  const HEAD_KEY = {
    '콘티': 'sketch', 'conti': 'sketch', 'storyboard': 'sketch',
    '장면': 'scene', '화면': 'scene', 'scene': 'scene',
    '연출 의도': 'intent', '연출': 'intent', 'intent': 'intent',
    '대사': 'dialogue', '대사(효과음)': 'dialogue', 'dialogue': 'dialogue',
    '카메라': 'camera', 'camera': 'camera',
    '길이': 'length', 'length': 'length', 'duration': 'length',
    '결과': 'results', 'result': 'results', 'results': 'results',
  };
  const IMG_MD_RE = /!\[([^\]]*)\]\((?:<([^>]+)>|([^)\s]+))\)/;
  const VIDEO_MEDIA = ['anime', 'live', 'short'];

  function frontMatter(text) {
    text = text.replace(/\r\n?/g, '\n');
    const fm = /^---\n([\s\S]*?)\n---[ \t]*(\n|$)/.exec(text);
    if (!fm) return { meta: {}, body: text };
    const meta = {};
    for (const l of fm[1].split('\n')) {
      const m = /^(\w+):\s*(.*)$/.exec(l); if (!m) continue;
      let v = m[2].trim();
      if (v.startsWith('"')) try { v = JSON.parse(v); } catch (e) { }
      meta[m[1]] = String(v);
    }
    return { meta, body: text.slice(fm[0].length) };
  }

  function bodyText(lines) {
    lines = lines.slice();
    while (lines.length && !lines[0].trim()) lines.shift();
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    return lines.map(l => l.startsWith('\\') ? l.slice(1) : l).join('\n');
  }

  // 목록 한 줄의 그림: "- 채택: ![메모](경로)" → { role, path }
  function imgItem(l) {
    const m = /^\s*[-*]\s+(?:([^:：\n]{1,20}?)\s*[:：]\s+)?(.+)$/.exec(l);
    const s = m ? m[2].trim() : l.trim();
    const im = IMG_MD_RE.exec(s);
    return im && im.index === 0 ? { role: m ? (m[1] || '').trim() : '', path: im[2] || im[3] } : null;
  }

  // .ndc 글 → { meta, scenes: [{ title, cuts: [{ id, f: {칸key: 글} }] }] }
  function parseNdc(text) {
    const { meta, body } = frontMatter(text);
    const scenes = [];
    let scene = null, cut = null, key = null, buf = [];
    const flush = () => { if (cut && key) cut.f[key] = (cut.f[key] ? cut.f[key] + '\n' : '') + bodyText(buf); buf = []; };
    for (const line of body.split('\n')) {
      let m;
      if ((m = /^##\s+(.+)$/.exec(line))) {
        flush(); key = null; cut = null;
        scene = { title: m[1].trim(), cuts: [] }; scenes.push(scene);
      } else if ((m = /^###\s+(.+)$/.exec(line))) {
        flush(); key = null;
        if (!scene) { scene = { title: '', cuts: [] }; scenes.push(scene); }
        cut = { id: m[1].trim().replace(/^#/, ''), f: {} }; scene.cuts.push(cut);
      } else if ((m = /^####\s+(.+)$/.exec(line))) {
        flush();
        key = HEAD_KEY[m[1].trim().toLowerCase()] || null; // 모르는 칸은 영상에 쓰지 않음
      } else if (key) buf.push(line);
    }
    flush();
    return { meta, scenes };
  }

  // 대사 한 줄 → { who, kind, text }. kind: line(보통) think shout whisper phone off narr sfx
  const KIND = {
    '속마음': 'think', 'thought': 'think', 'inner': 'think',
    '외침': 'shout', 'shout': 'shout', '속삭임': 'whisper', 'whisper': 'whisper',
    '전화': 'phone', 'phone': 'phone', '화면 밖': 'off', 'off': 'off', 'o.s.': 'off', 'v.o.': 'off',
  };
  function parseLine(l) {
    const m = /^\s*([^:：()（）]{1,30}?)\s*(?:[(（]([^)）]{1,12})[)）])?\s*[:：]\s*(.+)$/.exec(l);
    if (!m) return { who: '', kind: 'line', text: l.trim() };
    const who = m[1].trim(), low = who.toLowerCase();
    if (who === '효과음' || low === 'sfx') return { who: '', kind: 'sfx', text: m[3].trim() };
    if (who === '나레이션' || low === 'narration') return { who: '', kind: 'narr', text: m[3].trim() };
    return { who, kind: KIND[(m[2] || '').trim().toLowerCase()] || 'line', text: m[3].trim() };
  }

  // 길이 적기: 연출 의도·카메라·길이 칸 안의 "길이: 3초" / "Length: 2.5s" / 길이 칸에 그냥 "3초"
  const LEN_RE = /(?:^|[^\w가-힣])(?:길이|length|duration)\s*[:：]\s*(\d+(?:\.\d+)?)\s*(초|s|sec|seconds?)?/i;
  function explicitLength(f) {
    if (f.length) { const m = /(\d+(?:\.\d+)?)/.exec(f.length); if (m) return +m[1]; }
    for (const k of ['camera', 'intent']) { const m = f[k] && LEN_RE.exec(f[k]); if (m) return +m[1]; }
    return null;
  }

  // 카메라 움직임: 줌인·줌아웃·팬 (말이 없으면 아주 느린 줌인으로 살짝 움직임)
  function cameraMove(f) {
    const s = ((f.camera || '') + '\n' + (f.intent || '')).toLowerCase();
    if (/줌\s?아웃|zoom[\s-]?out|dolly[\s-]?out|멀어/.test(s)) return 'out';
    if (/줌\s?인|zoom[\s-]?in|dolly[\s-]?in|다가/.test(s)) return 'in';
    if (/(팬|패닝|pan)\s*(→|오른|right)/.test(s)) return 'right';
    if (/(팬|패닝|pan)\s*(←|왼|left)/.test(s)) return 'left';
    if (/(팬|패닝|\bpan\b)/.test(s)) return 'right';
    if (/고정|정지|static|still/.test(s)) return 'still';
    return 'drift';
  }

  // 읽는 시간 어림: 한 글자 0.13초 + 줄마다 0.4초 숨, 효과음은 0.8초
  function lineSeconds(ln) {
    if (ln.kind === 'sfx') return 0.8;
    return 0.4 + [...ln.text.replace(/\s/g, '')].length * 0.13;
  }

  // 컷의 그림: 채택된 결과 → 첫 결과 → 콘티 → 없음(장면 글 카드)
  function pickImage(f) {
    const res = (f.results || '').split('\n').map(imgItem).filter(Boolean);
    const adopted = res.find(r => /^(채택|adopted|chosen)$/i.test(r.role));
    if (adopted) return { path: adopted.path, from: 'adopted' };
    if (res[0]) return { path: res[0].path, from: 'result' };
    const sk = f.sketch && IMG_MD_RE.exec(f.sketch);
    if (sk) return { path: sk[2] || sk[3], from: 'sketch' };
    return { path: '', from: 'none' };
  }

  // 한 화 → 시간표. opts: { defaultCut } (말 없는 컷·가장 짧은 컷 길이, 초)
  function buildTimeline(ep, opts) {
    opts = Object.assign({ defaultCut: 2.5 }, opts || {});
    const cuts = [];
    let t = 0;
    ep.scenes.forEach((sc, si) => sc.cuts.forEach(c => {
      const lines = (c.f.dialogue || '').split('\n').filter(l => l.trim()).map(parseLine);
      const need = lines.reduce((s, l) => s + lineSeconds(l), 0);
      const ex = explicitLength(c.f);
      const dur = ex != null ? Math.max(0.2, ex) : Math.max(opts.defaultCut, need + 0.8);
      // 자막: 컷 시작 0.3초 뒤부터, 읽는 시간 비율로 나눔
      const lead = Math.min(0.3, dur * 0.1), span = dur - lead * 2, k = need ? span / need : 0;
      let at = t + lead;
      const subs = lines.map(ln => { const d = lineSeconds(ln) * k, s = { start: at, end: at + d, ...ln }; at += d; return s; });
      cuts.push({ id: c.id, scene: si, sceneTitle: sc.title, start: t, dur, auto: ex == null, image: pickImage(c.f), move: cameraMove(c.f), text: c.f.scene || '', subs });
      t += dur;
    }));
    return { cuts, total: t };
  }

  function cutAt(tl, time) {
    for (const c of tl.cuts) if (time < c.start + c.dur) return c;
    return tl.cuts[tl.cuts.length - 1] || null;
  }

  // 자막 글자 꼴: 이름: 대사 / (속마음) / 나레이션은 그대로 / 효과음은 *딸깍*
  function subText(s) {
    if (s.kind === 'sfx') return '*' + s.text + '*';
    if (s.kind === 'narr' || !s.who) return s.text;
    if (s.kind === 'think') return s.who + ': (' + s.text + ')';
    return s.who + ': ' + s.text;
  }

  function srtTime(x) {
    const ms = Math.round(x * 1000), p = (n, w) => String(n).padStart(w, '0');
    return p(Math.floor(ms / 3600000), 2) + ':' + p(Math.floor(ms / 60000) % 60, 2) + ':' + p(Math.floor(ms / 1000) % 60, 2) + ',' + p(ms % 1000, 3);
  }
  // 자막 파일(.srt): 영상 편집기·유튜브·블렌더(VSE)에서 그대로 읽힘
  function toSrt(tl) {
    let n = 0;
    return tl.cuts.flatMap(c => c.subs).map(s => (++n) + '\n' + srtTime(s.start) + ' --> ' + srtTime(s.end) + '\n' + subText(s) + '\n').join('\n');
  }

  // 화면 비율: 숏폼이면 세로, 아니면 가로
  function defaultAspect(medium) { return medium === 'short' ? '9:16' : '16:9'; }

  // 작품 폴더(경로 → 글) 에서 화 목록: 화 번호 순
  function listEpisodes(paths) {
    return paths.filter(p => /\.ndc$/i.test(p) && !p.includes('/.nado-backup/') && !p.startsWith('.nado-backup/') && !/(^|\/)_(마스터|master)\.ndc$/i.test(p)) // 마스터(목차)는 화가 아님
      .sort((a, b) => (+(/(\d+)\D*\.ndc$/i.exec(a) || [0, 0])[1]) - (+(/(\d+)\D*\.ndc$/i.exec(b) || [0, 0])[1]) || a.localeCompare(b));
  }

  const api = { frontMatter, parseNdc, parseLine, explicitLength, cameraMove, pickImage, buildTimeline, cutAt, subText, toSrt, srtTime, defaultAspect, listEpisodes, VIDEO_MEDIA };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NadoAnimatic = api;
})(typeof window !== 'undefined' ? window : globalThis);
