// 나도 영상편집기 핵심: 한 화(.ndc)의 컷을 씬·컷 순서로 이어 붙인 타임라인과 편집 기록(_영상편집.md).
// 화면(editor.html)과 node 시험이 함께 쓴다. .ndc 읽기·자막·길이 어림은 animatic-core.js를 그대로 쓴다.
// 편집 기록은 .ndc와 겹치지 않게 "기본값에서 바꾼 것"만 적는다 (철칙 3).
'use strict';
(function (root) {
  const A = (typeof module === 'object' && module.exports) ? require('./animatic-core.js') : root.NadoAnimatic;

  // 영상: 브라우저가 못 읽는 형식(avi·wmv 등)도 받아 두고, 열다 실패하면 가운데 창으로 이유를 알린다
  const VIDEO_RE = /\.(mp4|webm|mov|m4v|mkv|ogv|avi|wmv|3gp|3g2|mpe?g|mts|m2ts|flv)$/i;
  const AUDIO_RE = /\.(mp3|wav|m4a|ogg|oga|opus|aac|flac|weba)$/i;
  const IMAGE_RE = /\.(png|jpe?g|webp|gif|avif|bmp|svg)$/i;
  // 끌어 놓거나 고른 파일의 종류 (이름 끝, 없으면 파일 형식 type)
  function mediaKind(name, type) {
    if (VIDEO_RE.test(name)) return 'video'; if (IMAGE_RE.test(name)) return 'image'; if (AUDIO_RE.test(name)) return 'audio';
    const m = /^(video|image|audio)\//.exec(type || ''); return m ? m[1] : null;
  }
  // 대본에 없이 넣은 영상·그림(## 추가 파일): 이름 +1, +2 … 타임라인 끝에 이어 붙는다
  function nextAddId(ed) { let n = 0; for (const a of (ed && ed.adds) || []) n = Math.max(n, +String(a.id).replace(/^\+/, '') || 0); return '+' + (n + 1); }
  const TRANS = ['cut', 'dissolve', 'fade'];
  // 자막 모양: 위치·모양·크기 (값 이름은 두 언어)
  const SUB_POS = ['bottom', 'middle', 'top'], SUB_STYLE = ['caption', 'balloon', 'emphasis'], SUB_SIZE = ['small', 'medium', 'large'];
  // 자막 색: 고르지 않으면 모양마다 기본색(띠 자막 흰색·강조 노랑·말풍선 검은 글)
  const SUB_COLOR = ['white', 'yellow', 'red', 'blue', 'green', 'pink', 'black'];
  const SUB_HEX = { white: '#ffffff', yellow: '#ffd34d', red: '#ff4d4d', blue: '#4da3ff', green: '#4dd47a', pink: '#ff8fc8', black: '#111111' };
  const SUB_WORD = {
    ko: { bottom: '아래', middle: '가운데', top: '위', caption: '자막', balloon: '말풍선', emphasis: '강조', small: '작게', medium: '보통', large: '크게', white: '흰색', yellow: '노랑', red: '빨강', blue: '파랑', green: '초록', pink: '분홍', black: '검정' },
    en: { bottom: 'bottom', middle: 'middle', top: 'top', caption: 'caption', balloon: 'balloon', emphasis: 'emphasis', small: 'small', medium: 'medium', large: 'large', white: 'white', yellow: 'yellow', red: 'red', blue: 'blue', green: 'green', pink: 'pink', black: 'black' },
  };
  function subWordOf(w, list) { w = String(w || '').trim().toLowerCase(); return list.find(k => w === SUB_WORD.ko[k] || w === SUB_WORD.en[k]) || null; }
  // 켄번스(그림 확대·이동): 움직임·세기·초점. 기본은 대본의 카메라 칸에서 (animatic-core cameraMove)
  const CAM_MOVES = ['in', 'out', 'left', 'right', 'up', 'down', 'drift', 'still'], CAM_POWER = ['gentle', 'normal', 'strong'], CAM_FOCUS = ['center', 'top', 'bottom', 'left', 'right'];
  const CAM_WORD = {
    ko: { move: { in: '줌인', out: '줌아웃', left: '왼쪽으로', right: '오른쪽으로', up: '위로', down: '아래로', drift: '살짝', still: '고정' }, power: { gentle: '약하게', normal: '보통', strong: '세게' }, focus: { center: '가운데', top: '위', bottom: '아래', left: '왼쪽', right: '오른쪽' } },
    en: { move: { in: 'zoom-in', out: 'zoom-out', left: 'pan-left', right: 'pan-right', up: 'pan-up', down: 'pan-down', drift: 'drift', still: 'still' }, power: { gentle: 'gentle', normal: 'normal', strong: 'strong' }, focus: { center: 'center', top: 'top', bottom: 'bottom', left: 'left', right: 'right' } },
  };
  function camWordOf(kind, w) { w = String(w || '').trim().toLowerCase(); const L = kind === 'move' ? CAM_MOVES : kind === 'power' ? CAM_POWER : CAM_FOCUS; return L.find(k => w === CAM_WORD.ko[kind][k] || w === CAM_WORD.en[kind][k]) || null; }
  const CAM_K = { gentle: 0.5, normal: 1, strong: 2 };
  // 진행 p(0~1)에서 그림 배율 s, 초점 fx·fy(-1~1: 그쪽 가장자리를 붙잡고 확대), 이동 px·py(화면 너비·높이 비율)
  function camAt(c, p) {
    const k = CAM_K[c.power] || 1, f = { center: [0, 0], top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] }[c.focus] || [0, 0];
    let s = 1, px = 0, py = 0;
    if (c.move === 'in') s = 1 + 0.12 * k * p;
    else if (c.move === 'out') s = 1 + 0.12 * k * (1 - p);
    else if (c.move === 'drift') s = 1 + 0.03 * k * p;
    else if (['left', 'right', 'up', 'down'].includes(c.move)) {
      s = 1.05 + 0.1 * k; const d = (p - 0.5) * 0.1 * k;
      if (c.move === 'right') px = d; else if (c.move === 'left') px = -d; else if (c.move === 'down') py = d; else py = -d;
    }
    return { s, fx: f[0], fy: f[1], px, py };
  }
  const TR_WORD = { ko: { cut: '자르기', dissolve: '디졸브', fade: '페이드' }, en: { cut: 'cut', dissolve: 'dissolve', fade: 'fade' } };
  const KEY_WORD = {
    ko: { cuts: '컷', adds: '추가 파일', sound: '소리', order: '순서', len: '길이', in: '시작', tr: '전환', mute: '소리 끔', skip: '빼기', music: '음악', voice: '음성', sfx: '효과음', vol: '볼륨', at: '시작', split: '나눔', speed: '속도', subs: '자막', cam: '카메라', power: '세기', focus: '초점', pos: '위치', style: '모양', size: '크기', color: '색', hide: '숨김', text: '글', fin: '페이드인', fout: '페이드아웃', noduck: '대사 때 그대로' },
    en: { cuts: 'Cuts', adds: 'Added files', sound: 'Sound', order: 'Order', len: 'length', in: 'in', tr: 'transition', mute: 'mute', skip: 'skip', music: 'Music', voice: 'Voice', sfx: 'SFX', vol: 'volume', at: 'at', split: 'split', speed: 'speed', subs: 'Subtitles', cam: 'camera', power: 'strength', focus: 'focus', pos: 'position', style: 'style', size: 'size', color: 'color', hide: 'hide', text: 'text', fin: 'fadein', fout: 'fadeout', noduck: 'no duck' },
  };

  // 컷의 영상·그림: 채택 영상 → 영상 결과 → 채택 그림 → 첫 그림 → 콘티 → 없음(장면 글 카드)
  function pickClip(f) {
    const res = (f.results || '').split('\n').map(l => {
      const m = /^\s*[-*]\s+(?:([^:：\n]{1,20}?)\s*[:：]\s+)?!\[[^\]]*\]\((?:<([^>]+)>|([^)\s]+))\)/.exec(l);
      return m ? { role: (m[1] || '').trim(), path: m[2] || m[3] } : null;
    }).filter(Boolean);
    const adopted = r => /^(채택|adopted|chosen)$/i.test(r.role);
    const vids = res.filter(r => VIDEO_RE.test(r.path));
    const v = vids.find(adopted) || vids[0];
    if (v) return { path: v.path, kind: 'video', from: adopted(v) ? 'adopted' : 'result' };
    const im = A.pickImage(f);
    return { path: im.path, kind: im.path ? 'image' : 'none', from: im.from };
  }

  /* ---------- 편집 기록 읽기·쓰기 ---------- */
  function num(s) { const m = /(-?\d+(?:\.\d+)?)/.exec(s || ''); return m ? +m[1] : null; }
  // 모든 컷의 기본 전환: 머리말 'transition: dissolve 0.5' (컷마다 같은 줄을 되풀이하지 않게)
  function defaultTr(ed) { const m = /^(\w+)\s*([\d.]+)?/.exec((ed && ed.meta && ed.meta.transition) || ''); const ty = m && trOf(m[1]); return ty && ty !== 'cut' ? { type: ty, dur: m[2] ? +m[2] : 0.5 } : { type: 'cut', dur: 0 }; }
  function sameTr(a, b) { return a.type === b.type && (a.type === 'cut' || Math.abs(a.dur - b.dur) < 1e-6); }
  function blankEdit() { return { meta: {}, order: null, cuts: {}, subs: {}, audio: [], adds: [] }; }
  function wordIs(w, key) { w = w.trim().toLowerCase(); return w === KEY_WORD.ko[key].toLowerCase() || w === KEY_WORD.en[key].toLowerCase(); }
  function trOf(w) {
    w = w.trim().toLowerCase();
    for (const k of TRANS) if (w === TR_WORD.ko[k] || w === TR_WORD.en[k]) return k;
    return null;
  }

  function parseEdit(text) {
    const { meta, body } = A.frontMatter(text || '');
    const ed = blankEdit(); ed.meta = meta;
    let sec = '';
    for (const raw of body.split('\n')) {
      const line = raw.trim(); let m;
      if (!line) continue;
      if ((m = /^##\s+(.+)$/.exec(line))) { sec = wordIs(m[1], 'cuts') ? 'cuts' : wordIs(m[1], 'adds') ? 'adds' : wordIs(m[1], 'sound') ? 'sound' : wordIs(m[1], 'subs') ? 'subs' : ''; continue; }
      // 자막: "- 1-1#2: 위치 위, 모양 말풍선, 크기 크게, 숨김, 글 바꾼 글" (글은 맨 뒤, 쉼표가 있어도 줄 끝까지)
      if (sec === 'subs' && (m = /^[-*]\s+#?([^:：\s]+#\d+)\s*[:：]\s*(.*)$/.exec(line))) {
        const o = {}; let rest = m[2];
        const tm = /(?:^|[,，]\s*)(글|text)\s+(.*)$/i.exec(rest);
        if (tm) { o.text = tm[2]; rest = rest.slice(0, tm.index); }
        for (const part of rest.split(/[,，]/)) {
          const p = part.trim(); if (!p) continue;
          const w = p.split(/\s+/), head = w[0], val = w.slice(1).join(' ');
          if (wordIs(p, 'hide')) o.hide = true;
          else if (wordIs(head, 'pos') && subWordOf(val, SUB_POS)) o.pos = subWordOf(val, SUB_POS);
          else if (wordIs(head, 'style') && subWordOf(val, SUB_STYLE)) o.style = subWordOf(val, SUB_STYLE);
          else if (wordIs(head, 'size') && subWordOf(val, SUB_SIZE)) o.size = subWordOf(val, SUB_SIZE);
          else if (wordIs(head, 'color') && subWordOf(val, SUB_COLOR)) o.color = subWordOf(val, SUB_COLOR);
        }
        if (Object.keys(o).length) ed.subs[m[1]] = o;
        continue;
      }
      if (sec === 'adds' && (m = /^[-*]\s+(\+\d+)\s*[:：]\s*(.+)$/.exec(line))) { ed.adds.push({ id: m[1], path: m[2].trim().replace(/^<|>$/g, '') }); continue; }
      if (sec === 'cuts' && (m = /^([^:：]+)[:：]\s*(.+)$/.exec(line)) && wordIs(m[1], 'order')) { ed.order = m[2].split(/[\s,]+/).filter(Boolean).map(s => s.replace(/^#/, '')); continue; }
      if (sec === 'cuts' && (m = /^[-*]\s+#?([^:：\s]+)\s*[:：]\s*(.*)$/.exec(line))) {
        const c = {};
        for (const part of m[2].split(/[,，]/)) {
          const p = part.trim(); if (!p) continue;
          const w = p.split(/\s+/), head = w[0];
          if (wordIs(p, 'mute')) c.mute = true;
          else if (wordIs(p, 'skip')) c.skip = true;
          else if (wordIs(head, 'len')) c.len = num(p);
          else if (wordIs(head, 'in')) c.in = num(p);
          else if (wordIs(head, 'split')) { const xs = (p.match(/\d+(?:\.\d+)?/g) || []).map(Number).filter(x => x > 0); if (xs.length) c.split = xs.sort((a, b) => a - b); }
          else if (wordIs(head, 'speed')) { const v = num(p); if (v > 0 && v !== 1) c.speed = v; }
          else if (wordIs(head, 'cam') && camWordOf('move', w.slice(1).join(' '))) c.cam = camWordOf('move', w.slice(1).join(' '));
          else if (wordIs(head, 'power') && camWordOf('power', w[1])) c.power = camWordOf('power', w[1]);
          else if (wordIs(head, 'focus') && camWordOf('focus', w[1])) c.focus = camWordOf('focus', w[1]);
          else if (wordIs(head, 'tr') && trOf(w[1] || '')) c.tr = { type: trOf(w[1]), dur: num(w.slice(2).join(' ')) ?? 0.5 };
        }
        ed.cuts[m[1]] = c; continue;
      }
      if (sec === 'sound' && (m = /^[-*]\s+([^:：]+)[:：]\s*(.+)$/.exec(line))) {
        const kind = ['music', 'voice', 'sfx'].find(k => wordIs(m[1], k)); if (!kind) continue;
        const parts = m[2].split(/[,，]/).map(s => s.trim()), a = { kind, path: parts[0].replace(/^<|>$/g, ''), at: 0, vol: 1 };
        for (const p of parts.slice(1)) {
          const head = p.split(/\s+/)[0];
          if (wordIs(head, 'vol')) { const v = num(p); if (v != null) a.vol = /%/.test(p) || v > 1 ? v / 100 : v; }
          else if (wordIs(head, 'at')) a.at = num(p) ?? 0;
          else if (wordIs(head, 'fin')) a.fin = Math.max(0, num(p) || 0);
          else if (wordIs(head, 'fout')) a.fout = Math.max(0, num(p) || 0);
          else if (wordIs(p, 'noduck')) a.noduck = true;
        }
        ed.audio.push(a);
      }
    }
    return ed;
  }

  const r2 = x => String(Math.round(x * 100) / 100);
  function writeEdit(ed, lang, ndcIds) {
    lang = lang === 'en' ? 'en' : 'ko';
    const K = KEY_WORD[lang], sec = s => lang === 'ko' ? r2(s) + '초' : r2(s) + 's';
    const out = ['---', 'format: nado-video', 'version: 0.1'];
    for (const k of ['episode', 'aspect', 'transition', 'fit', 'subtitles', 'subtitle_style']) if (ed.meta[k] != null && ed.meta[k] !== '') out.push(k + ': ' + ed.meta[k]);
    out.push('---');
    if (ed.adds && ed.adds.length) out.push('', '## ' + K.adds, ...ed.adds.map(a => '- ' + a.id + ': ' + a.path));
    const lines = [];
    if (ed.order && !(ndcIds && ed.order.join(' ') === ndcIds.join(' '))) lines.push(K.order + ': ' + ed.order.join(' '));
    const dtr = defaultTr(ed);
    const ids = ed.order || ndcIds || Object.keys(ed.cuts);
    const seen = new Set(ids), all = ids.concat(Object.keys(ed.cuts).filter(id => !seen.has(id)));
    for (const id of all) {
      const c = ed.cuts[id]; if (!c) continue;
      const p = [];
      if (c.skip) p.push(K.skip);
      if (c.len != null) p.push(K.len + ' ' + sec(c.len));
      if (c.in) p.push(K.in + ' ' + sec(c.in));
      if (c.split && c.split.length) p.push(K.split + ' ' + c.split.map(sec).join(' '));
      if (c.speed && c.speed !== 1) p.push(K.speed + ' ' + r2(c.speed) + (lang === 'ko' ? '배' : 'x'));
      if (c.cam) p.push(K.cam + ' ' + CAM_WORD[lang].move[c.cam]);
      if (c.power && c.power !== 'normal') p.push(K.power + ' ' + CAM_WORD[lang].power[c.power]);
      if (c.focus && c.focus !== 'center') p.push(K.focus + ' ' + CAM_WORD[lang].focus[c.focus]);
      if (c.tr && !sameTr(c.tr, dtr)) p.push(K.tr + ' ' + TR_WORD[lang][c.tr.type] + (c.tr.type === 'cut' ? '' : ' ' + sec(c.tr.dur)));
      if (c.mute) p.push(K.mute);
      if (p.length) lines.push('- ' + id + ': ' + p.join(', '));
    }
    if (lines.length) out.push('', '## ' + K.cuts, ...lines);
    const sk = Object.keys(ed.subs || {}).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), W = SUB_WORD[lang], subLines = [];
    for (const k of sk) {
      const o = ed.subs[k], p = [];
      if (o.pos) p.push(K.pos + ' ' + W[o.pos]);
      if (o.style) p.push(K.style + ' ' + W[o.style]);
      if (o.size) p.push(K.size + ' ' + W[o.size]);
      if (o.color) p.push(K.color + ' ' + W[o.color]);
      if (o.hide) p.push(K.hide);
      if (o.text != null && o.text !== '') p.push(K.text + ' ' + String(o.text).replace(/\n/g, ' '));
      if (p.length) subLines.push('- ' + k + ': ' + p.join(', '));
    }
    if (subLines.length) out.push('', '## ' + K.subs, ...subLines);
    if (ed.audio.length) {
      out.push('', '## ' + K.sound);
      for (const a of ed.audio) {
        const p = [a.path];
        if (a.vol !== 1) p.push(K.vol + ' ' + Math.round(a.vol * 100) + '%');
        if (a.at) p.push(K.at + ' ' + sec(a.at));
        if (a.fin) p.push(K.fin + ' ' + sec(a.fin));
        if (a.fout) p.push(K.fout + ' ' + sec(a.fout));
        if (a.noduck && a.kind === 'music') p.push(K.noduck);
        out.push('- ' + K[a.kind] + ': ' + p.join(', '));
      }
    }
    return out.join('\n') + '\n';
  }

  // 1화.ndc 옆에 두는 편집 기록 이름 (읽을 때는 두 언어 모두)
  function editFileName(epPath, lang) { return epPath.replace(/\.ndc$/i, '') + (lang === 'en' ? '_video-edit.md' : '_영상편집.md'); }
  // 화 목록: 마스터(_마스터.ndc, 목차)는 화가 아님. 마스터 차례(masterEps: [{file, no}], ndc-master.js가 만든 것)가 있으면 그 순서,
  // 차례에 없는 화 파일은 뒤에 번호 순. 돌려주는 것: [{ path, no }]
  const MASTER_RE = /(^|\/)_(마스터|master)\.ndc$/i;
  // 같은 화의 판 파일 (나도보드 [다른 매체로 다시 만들기]): 작품_1화_소설.ndc(_novel)·작품_1화_영상.ndc(_video).
  // 판 파일은 따로 된 화로 띄우지 않는다: 소설 판은 빼고, 영상 판이 있는 화는 그 영상 판을 편집한다
  // ({ path: 영상 판, base: 웹툰 화 파일, edition: 'video' }). 웹툰 화 없이 영상 판만 있으면 그 판을 화로.
  const EDITION_RE = /_(소설|novel|영상|video)\.ndc$/i, NOVEL_ED_RE = /_(소설|novel)\.ndc$/i, VIDEO_ED_RE = /_(영상|video)\.ndc$/i;
  function editionOf(path, meta) { return (meta && meta.medium === 'video') || VIDEO_ED_RE.test(path || '') ? 'video' : null; }
  function episodeList(paths, masterEps) {
    const all = A.listEpisodes(paths).filter(p => !MASTER_RE.test(p) && !NOVEL_ED_RE.test(p));
    const eds = all.filter(p => VIDEO_ED_RE.test(p)), eps = all.filter(p => !VIDEO_ED_RE.test(p));
    const numOf = p => (/(\d+)\D*\.ndc$/i.exec(p) || [0, '?'])[1];
    const out = [], used = new Set();
    for (const e of masterEps || []) if (e.file && eps.includes(e.file) && !used.has(e.file)) { out.push({ path: e.file, no: String(e.no || numOf(e.file)) }); used.add(e.file); }
    for (const p of eps) if (!used.has(p)) out.push({ path: p, no: numOf(p) });
    const res = out.map(e => {
      const v = eds.find(x => x.replace(VIDEO_ED_RE, '.ndc') === e.path);
      if (!v) return e;
      used.add(v); return { path: v, no: e.no, base: e.path, edition: 'video' };
    });
    for (const v of eds) if (!used.has(v)) res.push({ path: v, no: numOf(v.replace(VIDEO_ED_RE, '.ndc')), base: v.replace(VIDEO_ED_RE, '.ndc'), edition: 'video' });
    return res;
  }
  // 나도보드가 웹툰 화 파일(작품_1화.ndc)이나 판 파일 이름으로 열라고 할 때 목록에서 그 화 찾기
  function episodeFor(list, file) { const e = list.find(x => x.path === file) || list.find(x => x.base === file) || list.find(x => x.base && x.base === String(file || '').replace(EDITION_RE, '.ndc')); return e ? e.path : null; }
  function findMaster(paths) { return paths.find(p => MASTER_RE.test(p) && !p.includes('/')) || null; }

  function findEditFile(epPath, paths) { return [editFileName(epPath, 'ko'), editFileName(epPath, 'en')].find(p => paths.includes(p)) || null; }

  // assets/1화_1-1_대사1.mp3 같은 음성 파일을 그 컷에 자동으로 붙인다 (영어 ep1_1-1_…).
  // 영상 판은 컷 번호가 웹툰과 달라 나도보드가 '1화영상_1-1_…'(영어 ep1video_)로 이름을 짓는다.
  function autoVoices(paths, epNo, id, edition) {
    const pres = (edition === 'video' ? [epNo + '화영상_', 'ep' + epNo + 'video_'] : [epNo + '화_', 'ep' + epNo + '_']).map(x => 'assets/' + x + id + '_');
    return paths.filter(p => AUDIO_RE.test(p) && pres.some(pre => p.startsWith(pre))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }

  /* ---------- 타임라인 ---------- */
  // ep: parseNdc 결과, ed: 편집 기록, opts: { paths: 작품 폴더 경로들, media: {경로: 초} 영상 길이, defaultCut }
  function buildEdit(ep, ed, opts) {
    opts = opts || {}; ed = ed || blankEdit();
    const base = A.buildTimeline(ep, { defaultCut: opts.defaultCut || 2.5 });
    const byId = new Map(), cutsF = new Map();
    base.cuts.forEach(c => byId.set(c.id, c));
    ep.scenes.forEach(s => s.cuts.forEach(c => cutsF.set(c.id, c.f)));
    const ndcIds = base.cuts.map(c => c.id);
    const media = opts.media || {}, paths = opts.paths || [], epNo = ep.meta.episode || '', edition = opts.edition || editionOf(opts.path, ep.meta);
    // 컷 나누기: 대본 컷 하나를 나눔 지점(컷 안의 초)에서 조각으로. 조각 이름은 1-1, 1-1.2, 1-1.3 …
    // 나눔 지점은 대본 컷의 기록(ed.cuts['1-1'].split)에, 조각마다 길이·시작·전환·속도는 그 조각 이름의 기록에.
    const pieces = new Map(), defIds = [];
    for (const id of ndcIds) {
      const b = byId.get(id), clip = pickClip(cutsF.get(id)), mlen = clip.kind === 'video' ? media[clip.path] : null;
      const content = clip.kind === 'video' && b.auto && mlen ? mlen : b.dur; // 컷 안의 시간 (영상이면 영상 초)
      const cuts = ((ed.cuts[id] || {}).split || []).filter(x => x > 0.05 && x < content - 0.05);
      const bounds = [0, ...cuts, content];
      for (let k = 0; k < bounds.length - 1; k++) {
        const pid = k ? id + '.' + (k + 1) : id;
        pieces.set(pid, { pid, base: id, b, clip, k, n: bounds.length - 1, from: bounds[k], to: bounds[k + 1], content, mlen });
        defIds.push(pid);
      }
    }
    // 넣은 영상·그림: 대본 컷처럼 나누기·자르기·속도·전환을 쓰고, 순서를 정하지 않았으면 끝에 이어 붙임
    for (const a of ed.adds || []) {
      const kind = mediaKind(a.path); if (kind !== 'video' && kind !== 'image') continue;
      const name = a.path.split('/').pop(), clip = { path: a.path, kind, from: 'added' }, mlen = kind === 'video' ? media[a.path] : null;
      const b = { id: a.id, scene: -1, sceneTitle: name, start: 0, dur: kind === 'image' ? 3 : 2.5, auto: true, move: null, text: name, subs: [], added: true };
      const content = kind === 'video' && mlen ? mlen : b.dur;
      const cuts = ((ed.cuts[a.id] || {}).split || []).filter(x => x > 0.05 && x < content - 0.05), bounds = [0, ...cuts, content];
      for (let k = 0; k < bounds.length - 1; k++) {
        const pid = k ? a.id + '.' + (k + 1) : a.id;
        pieces.set(pid, { pid, base: a.id, b, clip, k, n: bounds.length - 1, from: bounds[k], to: bounds[k + 1], content, mlen });
        defIds.push(pid);
      }
    }
    // 순서: 기록에 있는 것 먼저, 기록에 없는(새로 생긴) 컷·조각은 대본 순서대로 앞 것 뒤에 끼워 넣음
    let order = defIds;
    if (ed.order) {
      const known = ed.order.filter(id => pieces.has(id)), set = new Set(known);
      order = known.slice();
      defIds.forEach((id, i) => { if (set.has(id)) return; const prev = defIds.slice(0, i).reverse().find(x => order.includes(x)); order.splice(prev ? order.indexOf(prev) + 1 : 0, 0, id); set.add(id); });
    }
    const clips = [], dtr = defaultTr(ed); let t = 0;
    for (const id of order) {
      const P = pieces.get(id), b = P.b, clip = P.clip, e = ed.cuts[id] || {}, split = P.n > 1;
      const isVid = clip.kind === 'video', speed = isVid && e.speed > 0 ? e.speed : 1, cin = e.in || 0;
      let natural, vlen = null;
      if (split) natural = Math.max(0.2, (P.to - P.from - (isVid ? cin : 0)) / speed);
      else {
        vlen = isVid && P.mlen ? Math.max(0.2, P.mlen - cin) / speed : null;
        natural = b.auto && vlen ? vlen : b.dur;   // 길이를 안 적었으면 영상 길이
      }
      const dur = Math.max(0.2, e.len != null ? e.len : natural);
      const item = {
        id, base: P.base, piece: P.k + 1, pieces: P.n, scene: b.scene, sceneTitle: b.sceneTitle, text: b.text, move: e.cam || b.move, moveNdc: b.move, power: e.power || 'normal', focus: e.focus || 'center', clip,
        natural, auto: !split && e.len == null && b.auto && !vlen, edited: e.len != null, in: cin, speed, src: P.from + (isVid ? cin : 0), from: P.from, to: P.to,
        mute: !!e.mute, skip: !!e.skip,
        tr: e.tr ? (e.tr.type === 'cut' ? { type: 'cut', dur: 0 } : { type: e.tr.type, dur: e.tr.dur }) : Object.assign({}, dtr),
        start: t, dur, subs: [], voices: P.k || b.added ? [] : autoVoices(paths, epNo, P.base, edition), added: !!b.added,
      };
      if (!item.skip) {
        if (!split) {
          const k = dur / b.dur; // 자막은 바뀐 길이에 맞춰 늘이고 줄인다
          item.subs = b.subs.map((s, i) => Object.assign({}, s, { key: P.base + '#' + (i + 1), start: t + (s.start - b.start) * k, end: t + (s.end - b.start) * k }));
        } else { // 나눈 조각: 자막은 시작이 그 조각에 드는 것만, 조각 길이에 맞춰
          const toC = x => (x - b.start) / b.dur * P.content, k = dur / (P.to - P.from);
          item.subs = b.subs.map((s, i) => Object.assign({}, s, { key: P.base + '#' + (i + 1) })).filter(s => { const c = toC(s.start); return c >= P.from && (c < P.to || P.k === P.n - 1); })
            .map(s => { const st = t + (toC(s.start) - P.from) * k; return Object.assign({}, s, { start: st, end: Math.min(t + dur, st + (s.end - s.start) * k) }); });
        }
        const dstyle = SUB_STYLE.includes(ed.meta['subtitle_style']) ? ed.meta['subtitle_style'] : 'caption';
        item.subs.forEach(x => {
          const o = (ed.subs || {})[x.key] || {};
          x.pos = o.pos || (x.kind === 'narr' ? 'top' : x.kind === 'sfx' ? 'middle' : 'bottom');
          x.style = o.style || (x.kind === 'sfx' ? 'emphasis' : dstyle); x.size = o.size || 'medium'; x.color = o.color || null; x.hide = !!o.hide;
          if (o.text != null && o.text !== '') x.custom = o.text;
          x.edited = Object.keys(o).length > 0;
        });
        t += dur;
      } else item.dur = 0, item.skipDur = dur;
      clips.push(item);
    }
    const shown = clips.filter(c => !c.skip);
    shown.forEach((c, i) => { if (i === 0 && c.tr.type === 'dissolve') c.tr = { type: 'fade', dur: c.tr.dur }; c.tr.dur = Math.min(c.tr.dur, c.dur, i ? shown[i - 1].dur : c.dur); });
    // 소리: 기록의 음악·음성 + 컷마다 자동 음성(대사 자막 시작에 맞춤)
    const audio = ed.audio.map(a => Object.assign({}, a, { start: a.at || 0 }));
    for (const c of shown) {
      const talk = c.subs.filter(s => s.kind !== 'sfx');
      c.voices.forEach((p, i) => audio.push({ kind: 'voice', path: p, start: (talk[i] || talk[talk.length - 1] || { start: c.start + 0.3 }).start, vol: 1, auto: true }));
    }
    return { clips, shown, audio, total: t, ndcIds, defIds, order };
  }

  // 재생 위치(time)에서 그 컷을 나눌 지점: 대본 컷 안의 초. 끝에서 0.2초 안이면 null
  function splitPoint(item, time) {
    const into = time - item.start;
    if (!item || item.skip || into < 0.2 || item.dur - into < 0.2) return null;
    const x = item.clip.kind === 'video' ? item.src + into * item.speed : item.from + into * (item.to - item.from) / item.dur;
    return Math.round(x * 10) / 10;
  }
  // 영상 컷의 지금 원본 위치 (초)
  function sourceTime(item, time) { return item.src + Math.max(0, time - item.start) * (item.speed || 1); }

  function clipAt(tl, time) {
    for (const c of tl.shown) if (time < c.start + c.dur) return c;
    return tl.shown[tl.shown.length - 1] || null;
  }

  // 컷 사이 전환: 지금 컷의 시작 부분에서 { prev 비율(0~1, 남은 앞 컷), black(검정 비율) }
  function blendAt(tl, time) {
    const c = clipAt(tl, time); if (!c) return null;
    const i = tl.shown.indexOf(c), into = time - c.start, d = c.tr.dur;
    const out = { clip: c, prev: null, mix: 0, black: 0 };
    if (d > 0 && into < d) {
      const p = into / d;
      if (c.tr.type === 'dissolve' && i > 0) { out.prev = tl.shown[i - 1]; out.mix = 1 - p; }
      else if (c.tr.type === 'fade') out.black = 1 - p;
    }
    // 마지막 컷이 페이드면 끝도 검정으로
    if (i === tl.shown.length - 1 && c.tr.type === 'fade' && d > 0 && c.start + c.dur - time < d) out.black = Math.max(out.black, 1 - (c.start + c.dur - time) / d);
    return out;
  }

  /* ---------- 소리 크기 흐름: 페이드인·페이드아웃·대사 때 음악 줄이기(더킹) ---------- */
  // 음악은 기본으로 음성(대사)이 나오는 동안 DUCK 배로 줄었다가 돌아온다. '대사 때 그대로'면 안 줄인다.
  const DUCK = 0.3, DUCK_IN = 0.25, DUCK_OUT = 0.4;
  // 소리 하나의 끝 (소리 길이 durs[경로], 모르면 voice 2초·그 밖은 영상 끝까지), 영상 끝을 넘지 않음
  function audioEnd(tl, a, durs) { const d = (durs || {})[a.path]; return Math.min(tl.total, a.start + (d != null ? d : a.kind === 'voice' ? 2 : tl.total)); }
  function duckSpans(tl, durs) {
    const sp = tl.audio.filter(a => a.kind === 'voice').map(a => [a.start, audioEnd(tl, a, durs)]).filter(x => x[1] > x[0]).sort((x, y) => x[0] - y[0]), out = [];
    for (const s of sp) { const l = out[out.length - 1]; if (l && s[0] <= l[1] + DUCK_IN + DUCK_OUT) l[1] = Math.max(l[1], s[1]); else out.push(s.slice()); }
    return out;
  }
  // 영상 시간 x에서 이 소리의 크기 (0~vol)
  function gainAt(tl, a, x, durs, spans) {
    const s = a.start, e = audioEnd(tl, a, durs);
    if (x < s || x > e) return 0;
    let g = a.vol == null ? 1 : a.vol;
    if (a.fin > 0 && x < s + a.fin) g *= (x - s) / a.fin;
    if (a.fout > 0 && x > e - a.fout) g *= Math.max(0, (e - x) / a.fout);
    if (a.kind === 'music' && !a.noduck) {
      let k = 1;
      for (const [vs, ve] of spans || duckSpans(tl, durs)) {
        if (x >= vs && x <= ve) k = Math.min(k, DUCK);
        else if (x < vs && x > vs - DUCK_IN) k = Math.min(k, 1 - (1 - DUCK) * (x - (vs - DUCK_IN)) / DUCK_IN);
        else if (x > ve && x < ve + DUCK_OUT) k = Math.min(k, DUCK + (1 - DUCK) * (x - ve) / DUCK_OUT);
      }
      g *= k;
    }
    return g;
  }
  // 소리 크기를 꺾이는 점들로: [[영상 초, 크기]…] (점 사이는 곧게 이어짐 → WebAudio linearRamp)
  function gainPoints(tl, a, durs) {
    const s = a.start, e = audioEnd(tl, a, durs), spans = a.kind === 'music' && !a.noduck ? duckSpans(tl, durs) : [];
    const ts = [s, e];
    if (a.fin > 0) ts.push(s + a.fin);
    if (a.fout > 0) ts.push(e - a.fout);
    for (const [vs, ve] of spans) ts.push(vs - DUCK_IN, vs, ve, ve + DUCK_OUT);
    return [...new Set(ts.filter(x => x >= s && x <= e).map(x => Math.round(x * 1000) / 1000))].sort((x, y) => x - y).map(x => [x, Math.round(gainAt(tl, a, x, durs, spans) * 1000) / 1000]);
  }

  // 블록 왼쪽 끝을 d초 끌기 = 앞 자르기. 컷의 끝은 그대로, 시작만 움직인다.
  // 영상: 시작(in)이 d×속도만큼 (영상 처음보다 앞으로는 못 감), 길이를 적어 둔 컷은 길이도 d만큼 줄임.
  // 그림·글: 길이만 d만큼 줄거나(오른쪽) 늘어남(왼쪽). 돌려주는 것: { d, in?, len? } (null = 기록에서 뺌)
  function trimFront(c, d) {
    const r1 = x => Math.round(x * 10) / 10, isVid = c.clip && c.clip.kind === 'video', sp = c.speed || 1;
    d = Math.min(d, c.dur - 0.2);
    if (!isVid) { d = r1(Math.max(d, c.dur - 60)); const len = r1(c.dur - d); return { d, len: Math.abs(len - c.natural) < 0.05 ? null : len }; }
    const cin = r1(Math.max(0, (c.in || 0) + d * sp)); d = (cin - (c.in || 0)) / sp; // 시작은 0.1초 단위, 영상 처음(0)까지
    const len = r1(c.dur - d);
    return { d, in: cin > 0 ? cin : null, len: c.edited ? len : null };
  }

  function subLine(s) { return s.custom != null ? s.custom : A.subText(s); }
  function toSrt(tl) { return A.toSrt({ cuts: tl.shown.map(c => ({ subs: c.subs.filter(s => !s.hide).map(s => s.custom != null ? Object.assign({}, s, { who: '', kind: 'narr', text: s.custom }) : s) })) }); }

  // 화면 크기: 긴 변 1280 (720p) / 1920 (1080p)
  function frameSize(aspect, long) {
    const [w, h] = String(aspect || '16:9').split(':').map(Number); long = long || 1280;
    const even = x => Math.round(x / 2) * 2;
    return w >= h ? { w: long, h: even(long * h / w) } : { w: even(long * w / h), h: long };
  }

  // 녹화 형식: mp4를 원하면 되는 것 중에서, 안 되면 webm
  const MIME = {
    mp4: ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4'],
    webm: ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'],
  };
  function pickMime(want, supported) {
    const order = want === 'webm' ? MIME.webm.concat(MIME.mp4) : MIME.mp4.concat(MIME.webm);
    const m = order.find(x => supported(x)) || '';
    return { mime: m, ext: /mp4/.test(m) ? 'mp4' : 'webm' };
  }

  // [내보내기 형식]: 브라우저가 직접 녹화할 수 있는 건 mp4·webm뿐. 나머지(또는 mp4를 못 만드는 브라우저의 mp4)는
  // 녹화한 영상을 나도 서버(WaveSpeed video-converter)에서 바꾼다. 돌려주는 것: { mime, ext(녹화), convert: 바꿀 형식 | null }
  const FORMATS = ['mp4', 'webm', 'mov', 'gif', 'mkv', 'avi'];
  const LOCAL = ['mp4', 'webm'];
  function exportPlan(target, supported) {
    target = FORMATS.includes(target) ? target : 'mp4';
    const rec = pickMime(target === 'webm' ? 'webm' : 'mp4', supported);
    if (!rec.mime && !supported('video/webm')) return { mime: '', ext: '', convert: null, none: true };
    return Object.assign(rec, { convert: rec.ext === target ? null : target });
  }
  // 용량: 작게·보통·크게 → 녹화 비트레이트 (긴 변 1280 = 720p 기준 4Mbps, 1080p 8Mbps)
  const SIZE_K = { small: 0.4, mid: 1, large: 1.8 };
  function bitrate(long, size) { return Math.round((long > 1280 ? 8e6 : 4e6) * (SIZE_K[size] || 1)); }
  // 30초에 대략 몇 MB (보여 주기용)
  function estimateMB(sec, long, size) { return Math.max(1, Math.round(bitrate(long, size) * sec / 8 / 1e6)); }

  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
  const api = { mediaKind, nextAddId, IMAGE_RE, trimFront, CAM_MOVES, CAM_POWER, CAM_FOCUS, camAt, DUCK, audioEnd, duckSpans, gainAt, gainPoints, SUB_POS, SUB_STYLE, SUB_SIZE, SUB_COLOR, SUB_HEX, subLine, SPEEDS, splitPoint, sourceTime, FORMATS, LOCAL, exportPlan, bitrate, estimateMB, episodeList, episodeFor, editionOf, findMaster, defaultTr, sameTr, pickClip, parseEdit, writeEdit, blankEdit, editFileName, findEditFile, autoVoices, buildEdit, clipAt, blendAt, toSrt, frameSize, pickMime, VIDEO_RE, AUDIO_RE, TRANS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.NadoVideoEdit = api;
})(typeof window !== 'undefined' ? window : globalThis);
