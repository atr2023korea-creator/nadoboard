// 나도컷 게시용 .ndc 줄이기: 독자가 읽는 데 필요한 칸만 남긴다 (철칙 3 · 설계안 2장)
// 남김: 머리말(title·episode·lang·medium), ## 씬, ### 컷, 대사, 결과의 채택·영상 줄, 칸(웹툰뷰어 연출), 그림 없는 컷의 장면 글·콘티 그림(채택이 없을 때만)
// 뺌: 연출 의도·레퍼런스·프롬프트·메모·주석, 다른 결과 후보 — 작가의 작업 정보는 독자 파일에 실리지 않는다
// 소설(medium: novel): ### 메모 덩어리와 주석만 뺀다
// 브라우저(나도보드)와 서버(pub/server.js)가 같이 쓴다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NadoSlim = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const KEEP_FM = ['title', 'episode', 'lang', 'medium'];
  const FIELD = {
    '콘티': 'conti', 'conti': 'conti', 'storyboard': 'conti',
    '장면': 'scene', 'scene': 'scene',
    '대사': 'lines', 'dialogue': 'lines',
    '결과': 'result', 'results': 'result', 'result': 'result',
    '칸': 'panel', 'panel': 'panel',
  };
  const IMG = /!\[[^\]]*\]\(([^)\s]+)\)/;

  function frontMatter(text) {
    const m = /^---\n([\s\S]*?)\n---\n?/.exec(text);
    const o = {};
    if (m) for (const l of m[1].split('\n')) { const i = l.indexOf(':'); if (i > 0) o[l.slice(0, i).trim()] = l.slice(i + 1).trim(); }
    return { fm: o, body: m ? text.slice(m[0].length) : text };
  }
  function head(fm) {
    const keys = KEEP_FM.filter(k => fm[k]);
    return keys.length ? '---\n' + keys.map(k => k + ': ' + fm[k]).join('\n') + '\n---\n' : '';
  }

  function slimNovel(body) {
    const out = [];
    let skip = false;
    for (const l of body.split('\n')) {
      if (/^### (메모|memo|notes?)\s*$/i.test(l)) { skip = true; continue; }
      if (/^#{1,3} /.test(l)) skip = false;
      if (!skip) out.push(l);
    }
    return out.join('\n');
  }

  // 컷 하나의 칸들을 받아 독자용 줄로
  function cutLines(c) {
    const chosen = c.result.filter(l => /^\s*-\s*(채택|chosen|adopted)\s*:/i.test(l) && IMG.test(l)).slice(0, 1);
    const video = c.result.filter(l => /^\s*-\s*(영상|video)\s*:/i.test(l) && IMG.test(l)).slice(0, 1);
    const contiImg = chosen.length ? [] : c.conti.filter(l => IMG.test(l)).slice(0, 1);
    const hasPic = chosen.length || contiImg.length || video.length;
    const o = [];
    const put = (name, arr) => { const a = trim(arr); if (a.length) o.push('#### ' + name, ...a); };
    put(c.ko ? '콘티' : 'Conti', contiImg);
    if (!hasPic) put(c.ko ? '장면' : 'Scene', c.scene);
    put(c.ko ? '대사' : 'Dialogue', c.lines);
    put(c.ko ? '결과' : 'Results', [...chosen, ...video]);
    put(c.ko ? '칸' : 'Panel', c.panel);
    return o;
  }
  const trim = a => { const b = a.slice(); while (b.length && !b[0].trim()) b.shift(); while (b.length && !b[b.length - 1].trim()) b.pop(); return b; };

  // opt.medium: 작품의 매체(게시 서버가 넘김). 머리말보다 먼저 본다 — 예전 소설 작품은 medium: novel이 작품설정.md에만 있고 화 머리말에는 없다
  function slimNdc(text, opt = {}) {
    const src = String(text || '').replace(/\r\n?/g, '\n').replace(/<!--[\s\S]*?-->\n?/g, '');
    const { fm, body } = frontMatter(src);
    if (String(opt.medium || fm.medium || '').toLowerCase() === 'novel') return head({ ...fm, medium: 'novel' }) + slimNovel(body).replace(/\n{3,}/g, '\n\n').trim() + '\n';
    const ko = (fm.lang || 'ko') !== 'en';
    const out = [];
    let cut = null, field = null;
    const flush = () => { if (cut) { out.push(...cutLines(cut)); cut = null; } };
    for (const raw of body.split('\n')) {
      let m;
      if (/^## /.test(raw)) { flush(); field = null; if (out.length) out.push(''); out.push(raw.trimEnd()); continue; }
      if (/^# /.test(raw)) continue; // 본문 제목은 머리말 title과 같다 (철칙 3)
      if ((m = /^### (.*)$/.exec(raw))) { flush(); if (out.length && out[out.length - 1] !== '') out.push(''); out.push(raw.trimEnd()); cut = { ko, conti: [], scene: [], lines: [], result: [], panel: [] }; field = null; continue; }
      if ((m = /^#### (.*)$/.exec(raw))) { field = cut && FIELD[m[1].trim().toLowerCase()] || null; continue; }
      if (cut && field) cut[field].push(raw);
    }
    flush();
    return head(fm) + out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  // 글 안의 그림·영상 경로 (assets/…)
  function media(text) {
    return [...String(text || '').matchAll(/!\[[^\]]*\]\((assets\/[^)\s]+)\)/g)].map(m => m[1]);
  }
  // 독자가 보는 글 (정책 검사용): 머리말 제목·장면·대사
  function readerText(text) {
    return String(text || '').split('\n').filter(l => !/^(#{1,4} |---|!\[)/.test(l) && !/^\s*-\s*(채택|chosen|adopted|영상|video|말풍선|balloon|폭|높이|여백|width|height|gap)\b/i.test(l)).join('\n');
  }

  return { slimNdc, media, readerText, frontMatter };
});
