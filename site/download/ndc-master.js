/*
  나도콘티 마스터 파일(_마스터.ndc) 공용 엔진 — 규격: NDC-SPEC.md 3절 (v0.3)
  - 마스터 읽기·쓰기, 화 순서 바꾸기(복선 번호도 따라감), 화 파일 찾기, 예전 구성.md 바꾸기
  - 캐릭터 변신(모습): 작품설정의 #### 변신 읽기·쓰기, 컷마다 모습 고르기, 그림 AI에 보낼 외모·시트 (1절)
  - 백업 이름 만들기(시각_바꾼내용_마스터.ndc), 바뀐 점 말하기, 백업 솎아 내기(최근 50개 + 30일은 하루 1개 + 그 뒤는 한 달 1개)
  - 브라우저(나도보드)와 Node(커넥터·데스크톱·시험)에서 함께 쓴다. 의존성 없음. 디스크는 만지지 않는다(순수 함수).
  - 만든 사람: 나도콘티 개발자 (Atrnova). MIT License
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NadoMaster = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const VERSION = '0.3';
  const MASTER_FILES = ['_마스터.ndc', '_master.ndc'];
  const LEGACY_FILES = ['구성.md', 'outline.md'];
  const BACKUP_DIR = '.nado-backup';
  const KEEP_RECENT = 50, DAILY_DAYS = 30;
  const DAY = 86400000;

  const L = {
    ko: { part: '부', fs: '복선', dir: '큰 방향', serial: '연재 중', open: '미정', sum: '요약', hook: '끝 훅', when: '때', file: '파일', plot: '줄거리', devices: '연출', cuts: '컷 수', hookStyle: '훅 방식', memo: '연출 메모', line: '핵심 대사', ep: n => `${n}화`, master: '마스터',
      comment: '<!-- 나도콘티 마스터: 먼저 읽기. 화 순서 = 이 차례. ## 부 > ### 화(요약, 끝 훅, 때, 줄거리, 연출, 파일) > ## 복선 -->' },
    en: { part: 'Part', fs: 'Foreshadowing', dir: 'Direction', serial: 'ongoing', open: 'open', sum: 'Summary', hook: 'Hook', when: 'When', file: 'File', plot: 'Plot', devices: 'Directing', cuts: 'Cuts', hookStyle: 'Hook style', memo: 'Directing notes', line: 'Key line', ep: n => `${n}`, master: 'master',
      comment: '<!-- NadoConti master: read first. Episode order = this order. ## Part > ### Episode (summary, hook, when, plot, directing, file) > ## Foreshadowing -->' },
  };
  // 화의 칸 이름 (한/영 모두 읽음). 줄거리·연출 메모는 여러 줄: 다음 줄부터 두 칸 들여 쓴다
  const EP_KEYS = [
    [/^(요약|summary)$/i, 'summary'], [/^(끝 ?훅|훅|hook|ending hook)$/i, 'hook'], [/^(때|when)$/i, 'when'], [/^(파일|file)$/i, 'file'],
    [/^(줄거리|plot|outline)$/i, 'plot'], [/^(연출|연출 장치|directing|devices)$/i, 'devices'], [/^(컷 ?수|cuts|cut count)$/i, 'cuts'],
    [/^(훅 ?방식|hook style)$/i, 'hookStyle'], [/^(연출 ?메모|directing notes?|notes)$/i, 'memo'],
    [/^(핵심 ?대사|key ?lines?)$/i, 'line'], // 작가가 정한 핵심 대사 중 이 화에서 터지는 것 (2026-12-05)
  ];
  const MULTI = { plot: 1, memo: 1 };
  const newEp = (no, title) => ({ no, title: title || '', summary: '', hook: '', line: '', when: '', plot: '', devices: [], cuts: 0, hookStyle: '', memo: '', file: '', extra: [] });
  // 장치 이름에 '·'가 들어간 것이 있어(놀람·반전) 쉼표로만 나눈다
  const splitList = s => String(s || '').split(/\s*[,，、]\s*/).map(x => x.trim()).filter(Boolean);
  // '- 연출:' 한 줄. 장치 이름만(쉼표) 또는 나도보드 예전 꼴 '장치 a, b / 컷 36 / 흐름 x → y'도 읽는다
  function readDirecting(ep, v) {
    const segs = v.split(/\s+\/\s+/);
    if (segs.length === 1 && !/^(장치|devices)\s/i.test(v)) { ep.devices = splitList(v); return; }
    for (const g of segs) {
      let m;
      if ((m = /^(?:장치|devices)\s+(.*)$/i.exec(g))) ep.devices = splitList(m[1]);
      else if ((m = /^(?:컷|cuts?)\s*(\d+)/i.exec(g))) ep.cuts = +m[1];
      else if ((m = /^(?:흐름|flow)\s+(.*)$/i.exec(g))) ep.memo = (ep.memo ? ep.memo + '\n' : '') + m[1].trim();
      else if (g.trim()) ep.devices.push(...splitList(g));
    }
  }

  /* ---------- 읽기 ---------- */
  function frontMatter(text) {
    const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text || '');
    const fm = {};
    if (m) for (const line of m[1].split(/\r?\n/)) { const k = /^([\w-]+):\s*(.*)$/.exec(line); if (k) fm[k[1]] = k[2].replace(/^"(.*)"$/, '$1').trim(); }
    return { fm, body: m ? (text || '').slice(m[0].length) : String(text || '').replace(/^﻿/, '') };
  }
  const isMasterName = n => MASTER_FILES.includes(n);
  const isLegacyName = n => LEGACY_FILES.includes(n);
  // 연재형(2026-12-04 대표님 "끝을 안 정하고 시작하는 경우가 많거든? 말 그대로 연재"): ## 큰 방향 [· 연재 중] = 작품의 큰 방향(주제·목표·떡밥 후보). '연재 중'이면 끝을 정하지 않은 작품
  const DIR_RE = /^(큰 ?방향|direction)(?:\s*[·:\-–]\s*(.*))?$/i, SERIAL_RE = /연재|ongoing|serial/i;
  // 열어 둔 실마리: 복선 중 거둘 곳이 미정·없음인 것
  const isOpenThread = f => /(거둘 ?곳|paid off in|payoff)\s*[:：]\s*(미정|없음|아직|\?|open|tbd|none)/i.test(f) || !/(거둘 ?곳|paid off in|payoff)/i.test(f);
  // 마스터(또는 예전 구성.md) 텍스트 → { title, lang, format, serial, direction, parts:[{title, summary, eps:[{no,title,summary,hook,when,file,extra}]}], foreshadow:[] }
  function parse(text) {
    const { fm, body } = frontMatter(text);
    const out = { title: fm.title || '', lang: fm.lang === 'en' ? 'en' : (fm.lang === 'ko' ? 'ko' : ''), format: fm.format || '', version: fm.version || '', serial: false, direction: '', parts: [], foreshadow: [] };
    let part = null, ep = null, inFs = false, inDir = false, multi = '';
    for (const line of body.replace(/\r\n?/g, '\n').split('\n')) {
      let m;
      if (/^<!--.*-->\s*$/.test(line)) continue;
      // 여러 줄 칸(줄거리·연출 메모)의 이어지는 줄: 들여 쓴 줄
      if (ep && multi) {
        if (/^(\t| {2,})\S/.test(line) && !/^\s*[-*]\s*[^:：\s][^:：]{0,20}[:：]/.test(line)) { ep[multi] += (ep[multi] ? '\n' : '') + line.trim(); continue; }
        if (!line.trim()) continue;
        multi = '';
      }
      if ((m = /^##[ \t]+(.*?)\s*$/.exec(line))) {
        ep = null; inFs = /^(복선|foreshadow)/i.test(m[1]);
        const d = !inFs && !out.parts.length && DIR_RE.exec(m[1]);
        inDir = !!d; if (d) { out.serial = SERIAL_RE.test(d[2] || ''); part = null; continue; }
        if (!inFs) { part = { title: m[1], summary: '', eps: [] }; out.parts.push(part); }
        continue;
      }
      if (inDir && !/^###[ \t]/.test(line)) { if (line.trim()) out.direction += (out.direction ? '\n' : '') + line.trim(); continue; }
      if ((m = /^###[ \t]+(?:ep\.?\s*|episode\s*)?(\d+)\s*(?:화)?\s*[·:\-–.]?\s*(.*?)\s*$/i.exec(line))) {
        if (!part) { part = { title: '', summary: '', eps: [] }; out.parts.push(part); }
        inFs = false; inDir = false; multi = ''; ep = newEp(+m[1], m[2]); part.eps.push(ep); continue;
      }
      if (inFs) { if (/^\s*[-*]\s+/.test(line)) out.foreshadow.push(line.replace(/^\s*[-*]\s+/, '').trim()); continue; }
      if (ep) {
        const kv = /^\s*[-*]\s*([^:：]{1,20}?)\s*[:：]\s*(.*)$/.exec(line);
        const key = kv && (EP_KEYS.find(([re]) => re.test(kv[1].trim())) || [])[1];
        if (key) {
          const v = kv[2].trim();
          if (key === 'devices') readDirecting(ep, v);
          else if (key === 'cuts') ep.cuts = parseInt(v, 10) || 0;
          else { ep[key] = v; if (MULTI[key]) multi = key; }
        }
        else if (line.trim() && !ep.summary) ep.summary = line.replace(/^\s*[-*]\s*/, '').trim();
        else if (line.trim()) ep.extra.push(line);
        continue;
      }
      if (part && line.trim() && !/^#/.test(line)) part.summary += (part.summary ? '\n' : '') + line.trim();
    }
    return out;
  }
  // 독자가 읽는 차례대로 화 목록 (no = 보이는 화 번호 = 차례에서 계산)
  function episodes(m) {
    const out = [];
    m.parts.forEach((p, pi) => p.eps.forEach(e => out.push(Object.assign({}, e, { order: out.length + 1, part: pi, label: e.no }))));
    return out;
  }
  // 화 파일 이름의 번호 (나도웹툰_3화.ndc → 3, x_ep3.ndc → 3)
  function fileNo(f) { const m = /_(?:(\d+)화|ep(\d+))\.ndc$/i.exec(f || ''); return m ? +(m[1] || m[2]) : 0; }
  // - 파일: 이 없는 화는 폴더의 *_N화.ndc (N = 제목의 번호) 로 찾는다. 다른 화가 - 파일: 로 이미 가리킨 파일은 빼고.
  // files: 작품 폴더의 .ndc 이름들
  function resolveFiles(m, files) {
    const all = m.parts.flatMap(p => p.eps);
    const claimed = new Set(all.map(e => e.file).filter(Boolean));
    const ndc = (files || []).filter(f => /\.ndc$/i.test(f) && !isMasterName(f) && !claimed.has(f));
    for (const e of all) {
      if (e.file) continue;
      const hit = ndc.find(f => fileNo(f) === e.no);
      if (hit) { e.file = hit; claimed.add(hit); ndc.splice(ndc.indexOf(hit), 1); }
    }
    return m;
  }
  // 새 화 파일 이름에 쓸 번호: 폴더에 없는 번호 (차례 번호가 비어 있으면 그것, 아니면 가장 큰 번호 + 1)
  function freeFileNo(files, want) {
    const used = new Set((files || []).map(fileNo).filter(Boolean));
    if (want && !used.has(want)) return want;
    return Math.max(0, ...used) + 1;
  }

  /* ---------- 쓰기 ---------- */
  function yamlVal(v) { v = String(v == null ? '' : v); return /^[\s"'#&*!|>%@`{[\-?:]|[:#]\s|\s$/.test(v) ? JSON.stringify(v) : v; }
  // 화 번호는 차례대로 다시 매긴다. - 파일: 은 파일 이름의 번호가 차례와 다를 때만 쓴다 (토큰 최소)
  function serialize(m, opt) {
    opt = opt || {};
    const lang = opt.lang || m.lang || 'ko', w = L[lang] || L.ko;
    const out = ['---', `format: ndc-master`, `version: ${VERSION}`, `title: ${yamlVal(m.title)}`, `lang: ${lang}`, '---', '', w.comment];
    if (m.serial || String(m.direction || '').trim()) out.push('', `## ${w.dir}${m.serial ? ' · ' + w.serial : ''}`, ...String(m.direction || '').split('\n').map(x => x.trim()).filter(Boolean));
    let n = 0;
    for (const p of m.parts) {
      if (p.title || n === 0 && !m.parts[0].title && p.eps.length) {
        if (p.title) { out.push('', `## ${p.title}`); if (p.summary) out.push(...p.summary.split('\n')); }
      }
      for (const e of p.eps) {
        n++;
        out.push('', `### ${w.ep(n)}${e.title ? ' · ' + e.title : ''}`);
        if (e.summary) out.push(`- ${w.sum}: ${e.summary}`);
        if (e.hook) out.push(`- ${w.hook}: ${e.hook}`);
        if (e.line) out.push(`- ${w.line}: ${e.line}`);
        if (e.when) out.push(`- ${w.when}: ${e.when}`);
        const multiLine = (k, v) => { v = String(v || '').split('\n').map(s => s.trim()).filter(Boolean); if (v.length) out.push(`- ${w[k]}:`, ...v.map(s => '  ' + s)); };
        multiLine('plot', e.plot);
        if ((e.devices || []).length) out.push(`- ${w.devices}: ${e.devices.join(', ')}`);
        if (e.cuts) out.push(`- ${w.cuts}: ${e.cuts}`);
        if (e.hookStyle) out.push(`- ${w.hookStyle}: ${e.hookStyle}`);
        multiLine('memo', e.memo);
        if (e.file && fileNo(e.file) !== n) out.push(`- ${w.file}: ${e.file}`);
        for (const x of e.extra || []) out.push(x);
      }
    }
    if (m.foreshadow.length) out.push('', `## ${w.fs}`, ...m.foreshadow.map(f => '- ' + f));
    return out.join('\n') + '\n';
  }
  const fileNameFor = lang => (lang === 'en' ? '_master.ndc' : '_마스터.ndc');
  // 예전 구성.md → 마스터. files 를 주면 화 파일 이름을 찾아 둔다 (순서를 바꿔도 파일이 따라가게)
  function fromLegacy(text, files) {
    const m = resolveFiles(parse(text), files);
    if (!m.lang) m.lang = /^##\s+Part\b/m.test(text) ? 'en' : 'ko';
    return { name: fileNameFor(m.lang), text: serialize(m) };
  }

  /* ---------- 화 하나 펼치기 ---------- */
  // 화 하나를 펼칠 때 AI 요청에 넣을 맥락 (토큰 최소: 이 화의 줄거리·연출, 앞뒤 화는 요약·훅만, 관련 복선만)
  // order: 보이는 화 번호(차례). 장치 이름은 그대로 적는다. opt.devices === false 면 뺀다 (나도보드는 고른 장치의 규칙 줄을 따로 붙이므로)
  function episodeBrief(m, order, opt) {
    opt = opt || {};
    if (typeof m === 'string') m = parse(m);
    const eps = episodes(m), i = eps.findIndex(e => e.order === +order);
    if (i < 0) return '';
    const cur = eps[i], prev = eps[i - 1], next = eps[i + 1], part = m.parts[cur.part];
    const one = s => String(s || '').replace(/\s*\n\s*/g, ' ').trim();
    const fs = m.foreshadow.filter(f => new RegExp(`(^|[^0-9])${cur.order}(화|[^0-9]|$)`).test(f));
    const ind = s => String(s).split('\n').map(x => '  ' + x).join('\n');
    return [
      part && part.title ? `- 속한 부: ${part.title}${part.summary ? ` — ${one(part.summary)}` : ''}` : '',
      `- 앞 화: ${prev ? `${prev.order}화 ${prev.title} — ${prev.summary}${prev.hook ? ` (끝 훅: ${prev.hook})` : ''}` : '없음 (첫 화)'}`,
      `- 이 화: ${cur.order}화 ${cur.title}${cur.summary ? ` — ${cur.summary}` : ''}${cur.hook ? ` (끝 훅: ${cur.hook})` : ''}`,
      cur.line ? `- 이 화의 핵심 대사 (이 대사 그대로, 가장 크게 터지는 장면에 꼭 넣는다): ${cur.line}` : '',
      cur.when ? `- 이 화의 때: ${cur.when}` : '',
      cur.plot ? `- 이 화 줄거리 (이 흐름대로 씬·컷을 나눈다):\n${ind(cur.plot)}` : '',
      (cur.devices || []).length && opt.devices !== false ? `- 이 화 연출 장치: ${cur.devices.join(', ')}` : '',
      cur.cuts ? `- 컷 수 목표: ${cur.cuts}` : '',
      cur.hookStyle ? `- 끝 훅 방식: ${cur.hookStyle}` : '',
      cur.memo ? `- 연출 메모:\n${ind(cur.memo)}` : '',
      `- 다음 화: ${next ? `${next.order}화 ${next.title} — ${next.summary}` : m.serial ? '아직 안 정함 (연재 중: 이야기를 마무리 짓지 말고 다음이 궁금하게 끝낸다)' : '없음 (마지막 화)'}`,
      fs.length ? `- 이 화와 관련된 복선:\n${fs.map(f => `  - ${f}`).join('\n')}` : '',
      '- 이 화는 앞 화의 끝 훅에서 이어 시작하고, 이 화의 끝 훅으로 끝낸다.',
    ].filter(Boolean).join('\n');
  }

  /* ---------- 다음 부 이어 쓰기 (연재형·긴 작품) ---------- */
  // 맥락: 큰 방향, 마지막 부 제목·흐름, 마지막 화 last개의 요약·끝 훅, 아직 거두지 않은 복선만 (전체 목차는 보내지 않는다)
  function continueBrief(m, opt) {
    opt = opt || {};
    if (typeof m === 'string') m = parse(m);
    const eps = episodes(m), last = eps[eps.length - 1], n = opt.last || 3;
    const one = s => String(s || '').replace(/\s*\n\s*/g, ' ').trim();
    const lp = m.parts.filter(p => p.eps.length).slice(-1)[0];
    const lastNo = last ? last.order : 0;
    const used = eps.filter(e => e.line);
    const open = m.foreshadow.filter(f => { if (isOpenThread(f)) return true; const pay = /(?:거둘 ?곳|paid off in|payoff)\s*[:：]\s*(\d+)/i.exec(f); return pay ? +pay[1] > lastNo : false; });
    return {
      lastNo, partNo: m.parts.filter(p => p.eps.length).length, used: used.map(e => ({ order: e.order, line: e.line })),
      text: [
        m.direction ? `## 큰 방향${m.serial ? ' (연재 중: 끝을 정하지 않음)' : ''}\n${m.direction}` : m.serial ? '## 큰 방향\n(연재 중: 끝을 정하지 않음)' : '',
        lp ? `## 지금까지 마지막 부: ${lp.title || '(제목 없음)'}${lp.summary ? `\n${lp.summary}` : ''}` : '',
        eps.length ? `## 마지막 ${Math.min(n, eps.length)}화 (요약 · 끝 훅)\n${eps.slice(-n).map(e => `- ${e.order}화 ${e.title}: ${one(e.summary)}${e.hook ? ` (끝 훅: ${one(e.hook)})` : ''}`).join('\n')}` : '',
        open.length ? `## 아직 거두지 않은 복선·열어 둔 실마리\n${open.map(f => '- ' + f).join('\n')}` : '',
        used.length ? `## 이미 넣은 핵심 대사 (다시 넣지 않는다)\n${used.map(e => `- ${e.order}화: ${one(e.line)}`).join('\n')}` : '',
      ].filter(Boolean).join('\n\n'),
    };
  }
  // 이어 쓴 답(새 부·화·복선)을 마스터 뒤에 붙인다. 화 번호는 차례로 다시 매기고(serialize), 복선은 같은 심는 곳이면 고친 것으로 바꾼다
  function appendParts(m, text) {
    if (typeof m === 'string') m = parse(m);
    const add = parse(String(text || '').replace(/^```[\w-]*\s*$/gm, ''));
    const out = clone(m);
    let added = 0;
    for (const p of add.parts) {
      if (!p.eps.length && !p.title) continue;
      added += p.eps.length;
      if (!p.title && out.parts.length) out.parts[out.parts.length - 1].eps.push(...p.eps);
      else out.parts.push(p);
    }
    const key = f => String(f).split(/\s*(?:→|->)\s*/)[0].replace(/\s+/g, ' ').trim();
    for (const f of add.foreshadow) {
      const i = out.foreshadow.findIndex(x => key(x) === key(f));
      if (i >= 0) out.foreshadow[i] = f; else out.foreshadow.push(f);
    }
    if (!out.direction && add.direction) out.direction = add.direction;
    return { master: out, added };
  }

  /* ---------- 순서 바꾸기 ---------- */
  function clone(m) { return JSON.parse(JSON.stringify(m)); }
  // 복선의 화 번호를 새 차례로 (map: 옛 번호 → 새 번호)
  function renumberLine(line, map) {
    const f = n => (map[n] != null ? map[n] : n);
    if (/\d+화/.test(line)) return line.replace(/(\d+)화/g, (_, n) => f(+n) + '화');
    return line.replace(/^(?:ep\.?\s*)?(\d+)(?=\s*:)/i, (_, n) => String(f(+n)))
      .replace(/(:\s*)((?:(?:ep\.?\s*)?\d+\s*,?\s*)+)$/i, (s, a, list) => a + list.replace(/\d+/g, n => f(+n)));
  }
  // from 화를 to 번째 자리로 (둘 다 보이는 화 번호, 1부터). 앞으로 옮기면 to 화의 앞, 뒤로 옮기면 to 화의 뒤.
  // files(작품 폴더의 .ndc 이름들)를 꼭 넘긴다: 이미 있는 화 파일을 찾아 - 파일: 로 따라가게 한다
  // toPart: 넣을 부(0부터). 없으면 옆에 선 화(앞으로면 바로 뒤 화, 뒤로면 바로 앞 화)의 부. 목차 나무에서 끌어 놓을 땐 놓은 부를 넘긴다
  function moveEpisode(m, from, to, files, toPart) {
    m = resolveFiles(clone(m), files);
    const flat = [];
    m.parts.forEach((p, pi) => p.eps.forEach(e => flat.push({ e, pi })));
    const n = flat.length;
    if (!(from >= 1 && from <= n && to >= 1 && to <= n)) throw new Error('화 번호가 범위 밖이에요');
    if (from === to) return m;
    flat.forEach((x, i) => { x.old = i + 1; });
    const [mv] = flat.splice(from - 1, 1);
    const anchor = flat[to - 1 - (to > from ? 1 : 0)];   // 앞으로: 지금 to 화의 앞 / 뒤로: to 화(옮긴 뒤 to-1 자리)의 뒤
    const pi = toPart != null && m.parts[toPart] ? toPart : (anchor ? anchor.pi : mv.pi);
    flat.splice(to - 1, 0, Object.assign(mv, { pi }));
    for (const p of m.parts) p.eps = [];
    const map = {};
    flat.forEach((x, i) => { map[x.old] = i + 1; m.parts[x.pi].eps.push(x.e); });
    // 파일이 아직 없는 화(펼치기 전)는 새 번호로 펼치면 된다. 이미 있는 화는 - 파일: 로 따라간다
    flat.forEach(x => { x.e.no = map[x.old]; });
    // 옛 번호 → 새 번호. 작품설정의 변신 '- 때: 3화부터' 같은 번호도 renumberWhen(글, orderMap)으로 함께 고친다
    Object.defineProperty(m, 'orderMap', { value: map, enumerable: false });
    m.foreshadow = m.foreshadow.map(f => renumberLine(f, map));
    return m;
  }

  /* ---------- 바뀐 점 ---------- */
  // 두 마스터의 화를 짝짓는다: 1) 같은 화 파일 2) 같은 제목 3) 같은 요약 4) 같은 번호(*_N화.ndc)
  const fileKey = e => (e.file ? (fileNo(e.file) ? 'n:' + fileNo(e.file) : 'f:' + e.file) : 'n:' + e.no);
  function pair(ea, eb) {
    const map = new Map(), used = new Set();
    const realFile = e => (e.file ? 'f:' + e.file : '');
    for (const by of [realFile, e => 't:' + e.title, e => 's:' + e.summary, fileKey])
      for (const a of ea) {
        if (map.has(a)) continue;
        const b = eb.find(x => !used.has(x) && by(x) === by(a) && by(a).length > 2);
        if (b) { map.set(a, b); used.add(b); }
      }
    return map;
  }
  // 사람이 읽는 차이 목록 (되돌리기 전에 보여 줌): a = 예전, b = 새것
  // files 를 주면 화 파일을 찾아 더 정확히 짝짓는다
  function diff(aText, bText, lang, files) {
    const a = resolveFiles(typeof aText === 'string' ? parse(aText) : clone(aText), files), b = resolveFiles(typeof bText === 'string' ? parse(bText) : clone(bText), files);
    const en = (lang || b.lang || a.lang) === 'en';
    const ea = episodes(a), eb = episodes(b), out = [];
    const ab = pair(ea, eb), matchedB = new Set(ab.values());
    const ep = n => (en ? `ep${n}` : `${n}화`);
    for (const e of eb) if (!matchedB.has(e)) out.push({ kind: 'add', no: e.order, text: en ? `${ep(e.order)} added: ${e.title}` : `${ep(e.order)} 추가: ${e.title}` });
    for (const e of ea) if (!ab.has(e)) out.push({ kind: 'del', no: e.order, text: en ? `${ep(e.order)} removed: ${e.title}` : `${ep(e.order)} 삭제: ${e.title}` });
    // 짝이 있는 화들의 차례가 바뀌었나
    const common = ea.filter(e => ab.has(e)), commonB = eb.filter(e => matchedB.has(e));
    const same = (xs, ys) => xs.length === ys.length && xs.every((x, i) => ab.get(x) === ys[i]);
    if (!same(common, commonB)) {
      const moved = common.find(k => same(common.filter(x => x !== k), commonB.filter(y => y !== ab.get(k))));
      if (moved) {
        const q = moved.order, p = ab.get(moved).order, ref = ea[p - 1]; // 앞으로면 그 화의 앞, 뒤로면 그 화의 뒤에 섰다
        out.push({ kind: 'move', from: q, to: p, text: en ? `ep${q} moved ${p < q ? 'before' : 'after'} ep${ref.order}` : `${q}화를 ${ref.order}화 ${p < q ? '앞으로' : '뒤로'}` });
      } else out.push({ kind: 'order', text: en ? 'episode order changed' : '화 순서 바뀜' });
    }
    const F = en ? { title: 'title', summary: 'summary', hook: 'hook', when: 'when', plot: 'plot', dir: 'directing' } : { title: '제목', summary: '요약', hook: '끝 훅', when: '때', plot: '줄거리', dir: '연출' };
    const val = (x, f) => (f === 'dir' ? [(x.devices || []).join(','), x.cuts || '', x.hookStyle || '', x.memo || ''].join('|') : x[f] || '');
    for (const o of ea) {
      const e = ab.get(o);
      if (!e) continue;
      const ch = Object.keys(F).filter(f => val(o, f) !== val(e, f));
      if (ch.length) out.push({ kind: 'edit', no: e.order, fields: ch, text: `${ep(e.order)} ${ch.map(f => F[f]).join('·')}${en ? ' edited' : ' 고침'}` });
    }
    const pa = a.parts.map(p => p.title + '\n' + p.summary).join('\n'), pb = b.parts.map(p => p.title + '\n' + p.summary).join('\n');
    if (pa !== pb) out.push({ kind: 'parts', text: en ? 'parts edited' : '부 고침' });
    if (a.foreshadow.join('\n') !== b.foreshadow.join('\n') && !out.some(x => x.kind === 'move'))
      out.push({ kind: 'fs', text: en ? 'foreshadowing edited' : '복선 고침' });
    if (a.title !== b.title) out.push({ kind: 'title', text: en ? 'title edited' : '작품 제목 고침' });
    return out;
  }
  // 백업 이름에 넣을 짧은 말 (예: 3화를-1화-앞으로)
  function describeChange(oldText, newText, lang, files) {
    const d = diff(oldText, newText, lang, files);
    if (!d.length) return '';
    const s = d[0].text + (d.length > 1 ? (lang === 'en' ? ` +${d.length - 1}` : ` 외 ${d.length - 1}`) : '');
    return safeNote(s);
  }
  function safeNote(s) { return String(s || '').replace(/[\\/:*?"<>|_\r\n\t]+/g, '-').replace(/\s+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40); }

  /* ---------- 백업 이름 ---------- */
  const pad = n => String(n).padStart(2, '0');
  function stamp(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`; }
  // 원래 파일 이름 → 백업 이름. 마스터는 시각_바꾼내용_마스터.ndc, 화 파일은 시각_파일이름 (바꾼내용을 주면 시각_바꾼내용_파일이름)
  // taken: 이미 있는 이름인지 묻는 함수 (같은 분에 또 저장하면 시각 뒤에 -2, -3)
  function backupName(file, note, now, taken) {
    now = now || new Date();
    const flat = String(file).split(/[\\/]+/).join('_');
    const tail = isMasterName(flat) ? (flat === '_master.ndc' ? 'master.ndc' : '마스터.ndc') : flat;
    const n = safeNote(note);
    let k = 1, name;
    do { name = `${stamp(now)}${k > 1 ? '-' + k : ''}_${n ? n + '_' : ''}${tail}`; k++; } while (taken && taken(name));
    return name;
  }
  // 백업 이름 → { time(ms), note, target(원래 파일 이름) }. 예전 이름(20261201-143200_x, 2026-12-01T14-32-00-000Z_x)도 읽는다
  function parseBackupName(name) {
    let m, time = 0, rest = '';
    if ((m = /^(\d{4})-(\d{2})-(\d{2})_(\d{2})(\d{2})(?:-(\d+))?_(.+)$/.exec(name))) { time = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], 0, +(m[6] || 1) - 1).getTime(); rest = m[7]; }
    else if ((m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})_(?:(\d+)_)?(.+)$/.exec(name))) { time = new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6], +(m[7] || 1) - 1).getTime(); rest = m[8]; }
    else if ((m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z_(.+)$/.exec(name))) { time = Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7]); rest = m[8]; }
    else return null;
    let note = '', target = rest;
    const mm = /^(?:(.*)_)?(마스터|master)\.ndc$/.exec(rest);
    if (mm) { note = mm[1] || ''; target = mm[2] === 'master' ? '_master.ndc' : '_마스터.ndc'; }
    return { name, time, note, target };
  }
  // 한 파일의 백업 목록 (새것부터). names: .nado-backup 안의 이름들. 마스터는 두 언어 이름을 함께 본다
  function listBackups(names, target) {
    const want = isMasterName(target) ? MASTER_FILES : [target];
    return (names || []).map(parseBackupName).filter(b => b && want.includes(b.target)).sort((a, b) => b.time - a.time || (b.name > a.name ? 1 : -1));
  }
  // 솎아 낼 이름들: 파일마다 최근 50개는 모두, 그보다 오래된 것은 30일 안이면 하루에 1개, 그 뒤로는 한 달에 1개(가장 새것)만 남긴다
  // 이름을 못 읽는 파일은 건드리지 않는다
  function prune(names, now, opt) {
    opt = opt || {};
    const keep = opt.keep || KEEP_RECENT, days = opt.days || DAILY_DAYS;
    now = (now instanceof Date ? now : new Date(now || Date.now())).getTime();
    const groups = {};
    for (const n of names || []) { const b = parseBackupName(n); if (b) (groups[isMasterName(b.target) ? '\0master' : b.target] = groups[isMasterName(b.target) ? '\0master' : b.target] || []).push(b); }
    const del = [];
    for (const list of Object.values(groups)) {
      list.sort((a, b) => b.time - a.time || (b.name > a.name ? 1 : -1));
      const seen = new Set();
      list.forEach((b, i) => {
        if (i < keep) return;
        const d = new Date(b.time);
        const slot = now - b.time <= days * DAY ? `d${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : `m${d.getFullYear()}-${d.getMonth()}`;
        if (seen.has(slot)) del.push(b.name); else seen.add(slot);
      });
    }
    return del;
  }

  /* ---------- 캐릭터 변신(모습) — 규격: NDC-SPEC.md 1절 '변신' ---------- */
  // 작품설정.md 의 ### 캐릭터 아래 '#### 변신: 이름'(영어 '#### Form: name')이 같은 인물의 다른 모습. 개수 제한 없음.
  // 모습의 빈 칸은 기본 모습을 따른다. 컷에서는 '민수(각성 후)'로 가리키고, 표기가 없으면 그 화의 차례·때로 고른다.
  const FIELD = { 외모: 'look', 말투: 'voice', 역할: 'role', 그림체: 'art', 때: 'when', '부르는 이름': 'aka', 호칭: 'aka', look: 'look', voice: 'voice', role: 'role', art: 'art', when: 'when', aka: 'aka', 'called': 'aka' };
  const FW = {
    ko: { form: '변신', when: '때', look: '외모', voice: '말투', art: '그림체', sheet: '시트', base: '기본', aka: '부르는 이름', near: '보일 때만' },
    en: { form: 'Form', when: 'When', look: 'Look', voice: 'Voice', art: 'Art', sheet: 'sheet', base: 'base', aka: 'Called', near: 'only if shown' },
  };
  const BASE_WORDS = ['기본', '기본 모습', 'base', 'default'];
  const FORM_HEAD = /^####[ \t]+(?:(?:변신|모습|form|transformation)[ \t]*[:：][ \t]*)?(.*?)\s*$/i;
  const imgPaths = line => [...String(line).matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/g)].map(x => x[1]);
  function newForm(name) { return { name, when: '', look: '', voice: '', art: '', sheets: [], refs: [], memo: '' }; }
  // 작품설정.md 텍스트 → [{ name, role, look, voice, art, sheets:[경로], refs:[경로], memo, forms:[{ name, when, look, voice, art, sheets, refs, memo }] }]
  function parseCharacters(text) {
    const out = [];
    let inChars = false, ch = null, cur = null;
    for (const line of String(text || '').replace(/\r\n?/g, '\n').split('\n')) {
      let m;
      if ((m = /^##[ \t]+(.*?)\s*$/.exec(line))) { inChars = /^(캐릭터|등장인물|characters?)$/i.test(m[1].trim()); ch = cur = null; continue; }
      if (!inChars) continue;
      if ((m = /^###[ \t]+(.*?)\s*$/.exec(line))) { ch = Object.assign(newForm(m[1]), { role: '', aka: '', forms: [] }); delete ch.when; out.push(ch); cur = ch; continue; }
      if (!ch) continue;
      if ((m = FORM_HEAD.exec(line))) { cur = newForm(m[1]); ch.forms.push(cur); continue; }
      if ((m = /^\s*[-*]\s+([^:：]+?)\s*[:：]\s*(.*)$/.exec(line))) {
        const k = m[1].trim(), key = FIELD[k] || FIELD[k.toLowerCase()];
        const paths = imgPaths(m[2]);
        if (paths.length) { (/^(시트|sheet)$/i.test(k) ? cur.sheets : cur.refs).push(...paths); continue; }
        if (key && key in cur) { cur[key] = m[2].trim(); continue; }
      }
      if (line.trim() && !/^\s*<!--.*-->\s*$/.test(line)) cur.memo += (cur.memo ? '\n' : '') + line;
    }
    return out;
  }
  // 모습 하나 → 작품설정.md 줄들 (빈 칸 생략, 토큰 최소)
  function formLines(f, lang) {
    const w = FW[lang] || FW.ko, out = ['', `#### ${w.form}: ${f.name}`];
    for (const k of ['when', 'look', 'voice', 'art']) if (String(f[k] || '').trim()) out.push(`- ${w[k]}: ${String(f[k]).replace(/\s*\n\s*/g, ' ').trim()}`);
    for (const p of f.sheets || []) out.push(`- ${w.sheet}: ![](${typeof p === 'string' ? p : p.path || p.img || ''})`);
    if (String(f.memo || '').trim()) out.push(f.memo.trim());
    return out;
  }
  // 모습 시트 그림 이름: 캐릭터_민수_각성-후_시트 (영어 char_Minsu_Awakened_sheet)
  function formSheetName(charName, formName, lang) {
    const s = x => String(x || '').trim().replace(/[\\/:*?"<>|_\s]+/g, '-');
    return lang === 'en' ? `char_${s(charName)}_${s(formName)}_sheet` : `캐릭터_${s(charName)}_${s(formName)}_시트`;
  }
  // '- 때:' 읽기 → { from: { ep, cut:[씬,컷]|null } | null, to: 화|null, text }. 번호는 마스터 차례(독자가 읽는 순서)
  function parseWhen(text) {
    const t = String(text || '').trim(), r = { from: null, to: null, text: t };
    let m;
    const cut = (s, c) => (s ? [+s, +c] : null);
    if ((m = /(\d+)\s*화?\s*[~\-–]\s*(\d+)\s*화/.exec(t)) || (m = /ep\.?\s*(\d+)\s*[~\-–]\s*(?:ep\.?\s*)?(\d+)/i.exec(t))) { r.from = { ep: +m[1], cut: null }; r.to = +m[2]; }
    else if ((m = /(\d+)\s*화(?:\s*#(\d+)-(\d+))?\s*(?:부터|이후|~)/.exec(t)) || (m = /(?:from|since)\s*ep\.?\s*(\d+)(?:\s*#(\d+)-(\d+))?/i.exec(t)) || (m = /ep\.?\s*(\d+)(?:\s*#(\d+)-(\d+))?\s*(?:\+|on(?:ward)?s?\b)/i.exec(t))) r.from = { ep: +m[1], cut: cut(m[2], m[3]) };
    else if ((m = /^(\d+)\s*화(?:\s*#(\d+)-(\d+))?$/.exec(t)) || (m = /^ep\.?\s*(\d+)(?:\s*#(\d+)-(\d+))?$/i.exec(t))) { r.from = { ep: +m[1], cut: cut(m[2], m[3]) }; r.to = +m[1]; }
    if ((m = /(\d+)\s*화\s*까지/.exec(t)) || (m = /(?:until|to)\s*ep\.?\s*(\d+)/i.exec(t))) r.to = +m[1];
    return r;
  }
  // 화 번호를 새 차례로 (마스터 순서를 바꿨을 때 모습의 '- 때:'도 따라가게). map: 옛 번호 → 새 번호
  function renumberWhen(text, map) {
    const f = n => (map[n] != null ? map[n] : n);
    return String(text || '').replace(/(\d+)(\s*화)/g, (_, n, a) => f(+n) + a).replace(/\b(ep\.?\s*)(\d+)/gi, (_, a, n) => a + f(+n));
  }
  const cmpPos = (a, b) => a.ep - b.ep || ((a.cut ? a.cut[0] * 1e4 + a.cut[1] : 0) - (b.cut ? b.cut[0] * 1e4 + b.cut[1] : 0));
  const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // 글 안의 '이름(모습)' 표기 → 모습 이름 | '기본' | '' (표기 없음). 괄호 안은 쉼표·가운뎃점으로 여럿 (예: 민수(각성 후, 외침))
  // 이 인물을 부르는 이름들: 이름, '- 부르는 이름:'(쉼표로 여럿), 한글 세·네 글자 이름이면 성을 뺀 이름(강하루 → 하루). 긴 것부터
  function callNames(ch) {
    const name = String((ch && ch.name) || '').trim(), out = name ? [name] : [];
    for (const a of String((ch && ch.aka) || '').split(/\s*[,，、/]\s*/)) if (a.trim()) out.push(a.trim());
    if (/^[가-힣]{3,4}$/.test(name)) out.push(name.slice(1));
    return [...new Set(out)].sort((a, b) => b.length - a.length);
  }
  const mentions = (ch, text) => callNames(ch).some(n => String(text || '').includes(n));
  function formMark(text, ch) {
    const re = new RegExp('(?:' + callNames(ch).map(esc).join('|') + ')\\s*[(（]([^)）]*)[)）]', 'g');
    let m;
    while ((m = re.exec(String(text || '')))) for (const tok of m[1].split(/\s*[,，·/]\s*/)) {
      const k = tok.trim().toLowerCase();
      if (BASE_WORDS.includes(k)) return '기본';
      const f = (ch.forms || []).find(x => x.name.trim().toLowerCase() === k);
      if (f) return f.name;
    }
    return '';
  }
  // 이 컷에서 이 인물의 모습: 1) 글의 표기 2) 화의 '때'(마스터)와 같은 '때'를 가진 모습 3) 화 번호 범위 4) 기본(null)
  // ctx: { ep: 마스터 차례 번호, cut: [씬,컷], when: 마스터의 그 화 '- 때:', text: 컷의 글(장면·연출 의도·대사) }
  // 화에 '- 때:'가 있으면(회상·결과 먼저) 화 번호 범위는 쓰지 않는다: 이야기 속 시간이 차례와 다르기 때문
  function pickForm(ch, ctx) {
    ctx = ctx || {};
    const forms = ch.forms || [];
    if (!forms.length) return null;
    const mark = formMark(ctx.text, ch);
    if (mark) return mark === '기본' ? null : forms.find(f => f.name === mark);
    const when = String(ctx.when || '').trim();
    if (when) {
      const k = when.toLowerCase();
      return forms.find(f => { const w = String(f.when || '').trim().toLowerCase(); return w && (w === k || w.includes(k) || k.includes(w)); }) || null;
    }
    if (!ctx.ep) return null;
    const at = { ep: +ctx.ep, cut: ctx.cut || null };
    let best = null, bestFrom = null;
    for (const f of forms) {
      const w = parseWhen(f.when);
      if (!w.from) continue;
      if (w.to != null && at.ep > w.to) continue;
      if (w.from.ep > at.ep) continue;
      if (w.from.ep === at.ep && w.from.cut && (!at.cut || cmpPos(at, w.from) < 0)) continue;
      if (!bestFrom || cmpPos(w.from, bestFrom) >= 0) { best = f; bestFrom = w.from; }
    }
    return best;
  }
  // 모습을 입힌 인물: 모습의 빈 칸은 기본을 따른다. 모습에 시트가 없으면 기본 시트를 '얼굴만 참고'로 (옷·몸은 외모 글을 따름)
  function applyForm(ch, f) {
    const pick = k => String((f && f[k]) || ch[k] || '').trim();
    const own = f && f.sheets && f.sheets.length;
    return { name: ch.name, form: f ? f.name : '', look: pick('look'), voice: pick('voice'), art: pick('art'), sheets: own ? f.sheets.slice() : (ch.sheets || []).slice(), faceOnly: !!(f && !own && (ch.sheets || []).length) };
  }
  // 이 컷에 나오는 인물들(부르는 이름이 글에 있는 사람)과 그 모습. 그림 AI 에는 이것만 보낸다 (토큰 최소)
  // 이름이 하나도 없는 컷(발 클로즈업 등)은 ctx.near(같은 씬의 가까운 컷 글: 앞 컷부터, 그다음 뒤 컷)에서 처음 찾은 인물을 '보일 때만'(near: true)으로 이어받는다
  function castOf(chars, ctx) {
    ctx = ctx || {};
    const named = c => c.name;
    let who = (chars || []).filter(c => named(c) && mentions(c, ctx.text)), near = false;
    if (!who.length) for (const t of ctx.near || []) { who = (chars || []).filter(c => named(c) && mentions(c, t)); if (who.length) { near = true; break; } }
    return who.map(c => Object.assign(applyForm(c, pickForm(c, near ? Object.assign({}, ctx, { text: '' }) : ctx)), near ? { near: true } : {}));
  }
  // 같은 씬 컷 글 목록에서 i번째 컷의 '가까운 컷' 순서: 앞 컷(가까운 것부터) → 뒤 컷
  function nearTexts(texts, i) {
    const out = [];
    for (let k = i - 1; k >= 0; k--) out.push(texts[k]);
    for (let k = i + 1; k < texts.length; k++) out.push(texts[k]);
    return out;
  }
  // 그림 프롬프트 요청에 넣을 인물 줄: '- 민수(각성 후): 외모 / 그림체 …' (빈 것 생략). 이어받은 인물은 '(보일 때만)'
  function castLines(cast, lang) {
    const w = FW[lang] || FW.ko;
    return cast.filter(c => c.look || c.art).map(c => `- ${c.name}${c.form ? `(${c.form})` : ''}${c.near ? ` (${w.near})` : ''}: ${[c.look, c.art && `${w.art} ${c.art}`].filter(Boolean).join(' / ')}`);
  }
  // 그 컷의 시트 그림과 설명 (첨부용). [{ path, who, faceOnly }]
  function castSheets(cast) {
    const seen = new Set(), out = [];
    for (const c of cast) for (const p of c.sheets) if (!seen.has(p)) { seen.add(p); out.push({ path: p, who: c.form ? `${c.name}(${c.form})` : c.name, faceOnly: c.faceOnly, near: !!c.near }); }
    return out;
  }

  return { VERSION, MASTER_FILES, LEGACY_FILES, BACKUP_DIR, KEEP_RECENT, DAILY_DAYS, isMasterName, isLegacyName, frontMatter, parse, episodes, isOpenThread, continueBrief, appendParts, fileNo, resolveFiles, freeFileNo, serialize, fileNameFor, fromLegacy, episodeBrief, moveEpisode, renumberLine, diff, describeChange, safeNote, stamp, backupName, parseBackupName, listBackups, prune,
    FORM_WORDS: FW, parseCharacters, formLines, formSheetName, parseWhen, renumberWhen, formMark, pickForm, applyForm, castOf, castLines, castSheets, callNames, mentions, nearTexts };
});
