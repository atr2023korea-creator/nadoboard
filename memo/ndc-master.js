/*
  나도콘티 마스터 파일(_마스터.ndc) 공용 엔진 — 규격: NDC-SPEC.md 3절 (v0.3)
  - 마스터 읽기·쓰기, 화 순서 바꾸기(복선 번호도 따라감), 화 파일 찾기, 예전 구성.md 바꾸기
  - 캐릭터 변신(모습): 작품설정의 #### 변신 읽기·쓰기, 컷마다 모습 고르기, 그림 AI에 보낼 외모·시트 (1절)
  - 백업 이름 만들기(시각_바꾼내용_마스터.ndc), 바뀐 점 말하기, 백업 솎아 내기(최근 50개 + 30일은 하루 1개 + 그 뒤는 한 달 1개)
  - 브라우저(나도보드)와 Node(커넥터·데스크톱·시험)에서 함께 쓴다. 의존성 없음. 디스크는 만지지 않는다(순수 함수).
  - 만든 사람: 나도콘티 개발자 (Atrnova). All rights reserved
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
    if (m) for (const line of m[1].split(/\r?\n/)) { const k = /^([\w-]+):\s*(.*)$/.exec(line); if (k) { const v = k[2].trim(); let x = v.replace(/^"(.*)"$/, '$1'); if (/^".*"$/.test(v)) try { x = JSON.parse(v); } catch { } fm[k[1]] = x.trim(); } }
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
    let part = null, ep = null, inFs = false, inDir = false, multi = '', autoSum = '';
    for (const line of body.replace(/\r\n?/g, '\n').split('\n')) {
      let m;
      if (/^<!--.*-->\s*$/.test(line)) continue;
      // 여러 줄 칸(줄거리·연출 메모)의 이어지는 줄: 들여 쓴 줄
      if (ep && multi) {
        const kk = /^\s*[-*]\s*([^:：\s][^:：]{0,20}?)\s*[:：]/.exec(line); // '- 도입: …' 같은 줄도 아는 칸 이름이 아니면 이어지는 줄 (12-06 점검)
        if (/^(\t| {2,})\S/.test(line) && !(kk && EP_KEYS.some(([re]) => re.test(kk[1].trim())))) { ep[multi] += (ep[multi] ? '\n' : '') + line.trim(); continue; }
        if (!line.trim()) continue;
        multi = '';
      }
      if ((m = /^##[ \t]+(.*?)\s*$/.exec(line))) {
        ep = null; inFs = /^(복선|foreshadow(?:ing|s)?)\s*(?:[(（].*)?$/i.test(m[1]); // '## 복선 회수 편'은 부 (12-06 점검)
        const d = !inFs && !out.parts.length && DIR_RE.exec(m[1]);
        inDir = !!d; if (d) { out.serial = SERIAL_RE.test(d[2] || ''); part = null; continue; }
        if (!inFs) { part = { title: m[1], summary: '', eps: [] }; out.parts.push(part); }
        continue;
      }
      if (inDir && !/^###[ \t]/.test(line)) { if (line.trim()) out.direction += (out.direction ? '\n' : '') + line.trim(); continue; }
      if ((m = /^###[ \t]+(?:ep\.?\s*|episode\s*)?(\d+)\s*(?:화)?\s*[·:\-–.]?\s*(.*?)\s*$/i.exec(line))) {
        if (!part) { part = { title: '', summary: '', eps: [] }; out.parts.push(part); }
        inFs = false; inDir = false; multi = ''; autoSum = ''; ep = newEp(+m[1], m[2]); part.eps.push(ep); continue;
      }
      if (inFs) { if (/^\s*[-*]\s+/.test(line)) out.foreshadow.push(line.replace(/^\s*[-*]\s+/, '').trim()); continue; }
      if (ep) {
        const kv = /^\s*[-*]\s*([^:：]{1,20}?)\s*[:：]\s*(.*)$/.exec(line);
        const key = kv && (EP_KEYS.find(([re]) => re.test(kv[1].trim())) || [])[1];
        if (key) {
          const v = kv[2].trim();
          if (key === 'devices') readDirecting(ep, v);
          else if (key === 'cuts') ep.cuts = parseInt(v, 10) || 0;
          else { if (key === 'summary' && autoSum) { ep.extra.push(autoSum); autoSum = ''; } ep[key] = v; if (MULTI[key]) multi = key; } // 요약 자리에 잠시 둔 줄은 나머지로 (12-06 점검)
        }
        else if (line.trim() && !ep.summary) { ep.summary = line.replace(/^\s*[-*]\s*/, '').trim(); autoSum = line; }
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
    // 화 파일 백업의 메모(예: 되살리기전_)는 이름만으로 파일 이름과 갈라지지 않는다 → 찾는 파일 이름으로 끝나면 그 앞을 메모로 본다 (12-10)
    const own = b => { if (!b || want.includes(b.target)) return b; const t = want.find(x => b.target.endsWith('_' + x)); return t ? Object.assign(b, { note: b.target.slice(0, -t.length - 1), target: t }) : b; };
    return (names || []).map(parseBackupName).map(own).filter(b => b && want.includes(b.target)).sort((a, b) => b.time - a.time || (b.name > a.name ? 1 : -1));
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
  // [AI 캐릭터 그림]·[AI 전체 캐릭터 그림]이 만든 시트 한 장 (작품설정.md 에서는 이 이름의 그림 줄). 시트 줄이 비면 이것을 시트로 (철칙 6)
  const AI_PIC_ROLE = /^(AI 캐릭터 그림|AI character image)$/i;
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
        if (paths.length) { (/^(시트|sheet)$/i.test(k) ? cur.sheets : cur.refs).push(...paths); if (AI_PIC_ROLE.test(k) && !cur.aiPic) cur.aiPic = paths[0]; continue; }
        if (key && key in cur) { cur[key] = m[2].trim(); continue; }
      }
      // 12-07 대표님(미로 2-1) "앞에서 생성된 이미지를 레퍼런스로 안주고 있었지?????": 이름표 없는 그림 줄(- ![](assets/캐릭터_미로.webp))을 메모로 읽어 시트가 비어 그림 AI에 인물 그림이 안 갔다 → 캐릭터 그림으로 읽는다
      if ((m = /^\s*[-*]\s+!\[[^\]]*\]\(([^)]+)\)\s*$/.exec(line))) { const ps = imgPaths(line); if (ps.length) { cur.refs.push(...ps); if (!cur.aiPic) cur.aiPic = ps[0]; continue; } }
      if (line.trim() && !/^\s*<!--.*-->\s*$/.test(line)) cur.memo += (cur.memo ? '\n' : '') + line;
    }
    for (const x of out.flatMap(c => [c, ...c.forms])) { if (!x.sheets.length && x.aiPic) x.sheets.push(x.aiPic); delete x.aiPic; }
    return out;
  }
  // 모습 하나 → 작품설정.md 줄들 (빈 칸 생략, 토큰 최소)
  function formLines(f, lang) {
    const w = FW[lang] || FW.ko, out = ['', `#### ${w.form}: ${f.name}`];
    for (const k of ['when', 'look', 'voice', 'art']) if (String(f[k] || '').trim()) out.push(`- ${w[k]}: ${String(f[k]).replace(/\s*\n\s*/g, ' ').trim()}`);
    // 12-15: 변신 시트의 메모(만든 그림 · 외형 xxxxxxxx)도 남긴다 — 예전엔 경로만 써서 다시 열면 앱이 만든 옛 시트(세일러복)가 작가 그림으로 읽혀 변신 시트를 다시 만들 때마다 Figure 1로 붙음
    for (const p of f.sheets || []) out.push(`- ${w.sheet}: ![${typeof p === 'string' ? '' : String(p.note || '').replace(/[\[\]\r\n]+/g, ' ').trim()}](${typeof p === 'string' ? p : p.path || p.img || ''})`);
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
  const KO_SURNAME = /^[김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민진나엄원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용예봉경사부가복태목형피두감음빈동온호범좌팽승간상갈시]/, KO_SURNAME2 = /^(?:남궁|제갈|선우|황보|독고|사공|서문|동방)/;
  const GIVEN = new Set(); // 성을 뗀 이름 (낱말 첫머리에서만 인물로 본다)
  /* 12-17 총괄18(대표님 2화 #3-31~#3-43 "그 이후 컷에는 쿠로가 안나온다는게 중요해"): 인물 이름은 '도적 단원 쿠로'인데 대본은 '쿠로'라고만 불러, 주인공이 컷 인물에서 통째로 빠졌다
     (시트·외모 고정 문구가 안 가고 시선 상대 도윤이 그려짐) → 띄어 쓴 이름은 마지막 낱말(끝 이름)로도 찾는다. 신분·역할 낱말이나 보통 낱말이면 쓰지 않고,
     같은 끝 이름이 둘이거나 다른 인물의 이름과 같으면 어느 쪽에도 잇지 않는다(tailClashes 로 작가에게 알림) */
  const ROLE_TAIL = new Set(('어머니 아버지 엄마 아빠 할머니 할아버지 아주머니 아줌마 아저씨 이모 고모 삼촌 언니 오빠 누나 남동생 여동생 동생 아들 딸 부인 남편 아내 신부 신랑 아이 아기 꼬마 소녀 소년 청년 노인 여자 남자 여인 사내 사람 인물 행인 학생 선생 선생님 교수 조교 강사 교장 반장 직원 점원 알바생 알바 종업원 기사 운전사 주인 사장 사장님 손님 촌장 이장 시장 대장 부대장 단장 대원 단원 요원 경비 경비병 경비원 경비대원 병사 기사단장 졸개 부하 두목 보스 서기관 재상 국왕 왕 여왕 왕자 공주 황제 신관 사제 신부님 마녀 마법사 상인 농부 어부 의사 간호사 경찰 형사 탐정 기자 작가 감독 배우 가수 화가 스태프 유저 회원 친구 선배 후배 이웃 도적 모험가 시인 음유시인 마차꾼 대장장이 점쟁이 약초꾼 요리사 집사 하녀 하인 노비 양반 괴물 로봇 고양이 강아지 늑대 고블린 드래곤 슬라임 요정 정령 유령 그림자 대리 과장 부장 차장 팀장 실장 이사 대표 회장 비서 매니저 '
    + '하나 하루 둘 셋 모두 우리 그녀 사이 처음 마음 시간 이름 목소리').split(' '));
  const TAILS = new Set(); let TAIL_NO = new Map(); // 끝 이름으로 쓰는 낱말 / 겹쳐서 못 쓰는 끝 이름 → 인물 이름들
  const tailName = ch => { const n = String((ch && ch.name) || '').replace(/\s*[(（][^)）]*[)）]\s*$/, '').trim(), m = /\s([가-힣]{2,})$/.exec(n); return m && !ROLE_TAIL.has(m[1]) && !COMMON_NAMES.has(m[1]) ? m[1] : ''; };
  function noteTails(chars) { // 인물 목록을 볼 때마다 겹치는 끝 이름을 다시 센다
    const by = new Map(), own = new Map(), list = (chars || []).filter(c => c && c.name);
    for (const c of list) { const t = tailName(c); if (t) by.set(t, [...(by.get(t) || []), c.name]); }
    if (by.size) for (const c of list) for (const x of ownNames(c)) if (by.has(x)) own.set(x, [...(own.get(x) || []), c.name]);
    TAIL_NO = new Map([...by].map(([t, ns]) => [t, [...new Set([...ns, ...(own.get(t) || [])])]]).filter(([t, ns]) => ns.length > 1));
    return TAIL_NO;
  }
  // 같은 끝 이름을 나눠 가진 인물들: [[끝 이름, [인물 이름들]]] (부르는 이름 칸이나 이름으로 주인이 정해진 것은 뺀다)
  function tailClashes(chars) { const no = noteTails(chars), list = (chars || []).filter(c => c && c.name); return [...no].filter(([t]) => !list.some(c => ownNames(c).includes(t))); }
  function callNames(ch) {
    const out = ownNames(ch), t = tailName(ch);
    if (t && !TAIL_NO.has(t) && !out.includes(t)) { TAILS.add(t); out.push(t); if (/^[김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노곽성차주우구민][가-힣]{2}$/.test(t)) { const g = t.slice(1); GIVEN.add(g); out.push(g); } } // 학과 조교 박서진 → 서진
    return [...new Set(out)].sort((a, b) => b.length - a.length);
  }
  function ownNames(ch) {
    const name = String((ch && ch.name) || '').trim(), out = name ? [name] : [];
    for (const a of String((ch && ch.aka) || '').split(/\s*[,，、/]\s*/)) if (a.trim()) out.push(a.trim());
    // 12-13 대표님 25화 영상 #1-10: 이름 '웹툰 작가'를 대본에 '웹툰작가'로 붙여 써서 컷 인물이 비고, 프리비즈가 다른 인물(나도리)을 화면 주인공으로 잡음 → 띄어 쓴 이름은 붙여 쓴 꼴로도 찾는다
    for (const n of [...out]) if (/\s/.test(n)) out.push(n.replace(/\s+/g, ''));
    // '철민 (가칭)'·'민수(17세)'처럼 이름 뒤 괄호 메모는 대본에 쓰지 않는다 → 괄호를 뗀 이름으로도 찾는다 (12-06 그림판 점검: 대본의 '철민'이 컷 인물에서 빠짐)
    const bare = name.replace(/\s*[(（][^)）]*[)）]\s*$/, '').trim();
    if (bare && bare !== name) out.push(bare);
    // 12-13 대표님 '세이라'(1화에 안 나오는데 씬 등장인물에 들어감): 성으로 쓰는 글자일 때만 떼고('세'는 성이 아님 → '이라'가 '컷이라'에 걸렸다), 뗀 이름은 낱말 첫머리에서만 찾는다
    for (const n of [name, bare]) if (/^[가-힣]{3,4}$/.test(n) && KO_SURNAME.test(n)) { const g = n.slice(n.length === 4 && KO_SURNAME2.test(n) ? 2 : 1); GIVEN.add(g); out.push(g); }
    return [...new Set(out)].sort((a, b) => b.length - a.length);
  }
  /* 보통 낱말과 같은 이름(새벽·하늘·봄·바다…)은 사람을 가리킬 때만 그 인물로 본다 (2026-12-06 대표님 5번:
     분위기를 '새벽'이라고 썼더니 상관없는 캐릭터 새벽이 그려짐). 사람 표시: 새벽아·새벽씨·새벽에게·새벽이가·'새벽:' 대사·새벽(모습),
     또는 조사 뒤 곧 사람 동작(새벽이 웃는다). '이른 새벽'·'새벽녘'·'새벽 공기'·'새벽이 밝았다'는 시간·분위기 */
  const COMMON_NAMES = new Set('새벽 아침 저녁 밤 낮 한낮 오후 오전 정오 자정 하늘 바다 별 달 해 봄 여름 가을 겨울 바람 구름 노을 이슬 안개 서리 눈 비 단비 햇살 햇빛 달빛 별빛 미소 사랑 소망 희망 기쁨 슬픔 보라 초록 하양 마루 숲 강 산 빛 샘 솔 꽃 나비 은하 그늘 파도 물결 가람 여울 들 온'.split(' '));
  const PERSON_AFTER = /^(?:아(?![가-힣])|야(?![가-힣])|씨|님|에게|한테|께서|이(?:가|는|를|의|도|와|랑|한테|에게|만|야|아|씨)(?![가-힣])|(?:이)?랑(?![가-힣])|\s*[(（:：])/;
  const PERSON_ACT = /^[이가은는와과도의]?\s{0,2}(?:[가-힣]{0,6}\s)?(?:말했|말한|말하|웃|울[었며고음]|운다|외쳤|외친|대답|물었|묻는|소리치|소리쳤|고개|속삭|중얼|한숨|바라보|바라본|쳐다|다가|달려|일어|앉|섰|선다|걸어|돌아보|돌아본|미소 ?짓|눈을|손을|입을|얼굴|표정|머리를|어깨|뒤돌|노려|끄덕|입술|열고|열었|연다|들어[와온간갔오]|나[가간왔온와]|잡[고았는은]|본다|보며|보고|봤|안[고았는]|쥐|던[졌진지]|건[넨넸네]|먹[고었는]|마[시셨신]|읽|썼|쓴다|적[고었는]|불렀|부른|따라|쫓|기다[려렸리]|숨[었는어]|떨[었며고리]|주저앉|일어섰|누[웠워운]|잠들|깨어났)/;
  const TIME_BEFORE = /(?:이른|깊은|늦은|고요한|조용한|어느|오늘|그날|매일|맑은|흐린|푸른|파란|밝은|어두운|차가운|따뜻한|새|첫|한|그|이|온|밤|어젯|오늘의)\s$/;
  // 글의 그 자리가 정말 이름인가: 성 뗀 이름·끝 이름은 낱말 첫머리에서만('컷이라'의 '이라', '스카이'의 '카이' 아님), 끝 이름은 뒤도 조사나 낱말 끝일 때만('올가미'의 '올가' 아님)
  const TAIL_NEXT = /^(?![가-힣])|^(?:이|가|은|는|을|를|의|도|만|과|와|랑|하고|에게|한테|께|로|야|아|씨|님|에|부터|까지|처럼|보다|네|들|라는|라고|였|입|다)/;
  function nameAt(n, s, i) {
    if (COMMON_NAMES.has(n) || !(GIVEN.has(n) || TAILS.has(n))) return true;
    if (i > 0 && /[가-힣]/.test(s[i - 1])) return false;
    return !TAILS.has(n) || TAIL_NEXT.test(s.slice(i + n.length));
  }
  function mentionOne(n, s) {
    if ((GIVEN.has(n) || TAILS.has(n)) && !COMMON_NAMES.has(n)) { for (let i = s.indexOf(n); i >= 0; i = s.indexOf(n, i + 1)) if (nameAt(n, s, i)) return true; return false; }
    if (!COMMON_NAMES.has(n)) return s.includes(n);
    for (let i = s.indexOf(n); i >= 0; i = s.indexOf(n, i + 1)) {
      if (i > 0 && /[가-힣]/.test(s[i - 1])) continue; // 첫새벽·한밤 처럼 다른 낱말의 일부
      if (TIME_BEFORE.test(s.slice(Math.max(0, i - 6), i))) continue;
      const after = s.slice(i + n.length);
      if (PERSON_AFTER.test(after)) return true;
      if (/^[가-힣]/.test(after) && !/^[이가은는을를와과도의만에]/.test(after)) continue; // 새벽녘·새벽빛
      if (PERSON_ACT.test(after)) return true;
    }
    return false;
  }
  const mentions = (ch, text) => callNames(ch).some(n => mentionOne(n, String(text || '')));
  // 12-08 대표님 "캐릭터 시트에서 별명이나 불리는 이름 넣는칸에 별명이나 이름 넣었더니 편집기가 인식을 못하네":
  // 한 인물의 부르는 이름이 다른 인물 이름의 앞부분이면(나도·나도리) 글에서 그 긴 이름을 먼저 지우고 찾는다
  function mentionsAmong(ch, text, chars) {
    let s = String(text || ''); noteTails(chars);
    const mine = callNames(ch), longer = [];
    for (const o of chars || []) if (o !== ch) for (const n of callNames(o)) if (!mine.includes(n) && mine.some(m => n.length > m.length && n.includes(m))) longer.push(n);
    for (const n of longer.sort((a, b) => b.length - a.length)) s = s.split(n).join(' ');
    return mine.some(n => mentionOne(n, s));
  }
  // 대사의 말하는 이름 → 인물 (이름·성 뺀 이름·부르는 이름 칸). 부르는 이름 칸에 그대로 적힌 인물이 먼저
  function whoCalled(chars, name) {
    const n = String(name || '').trim().replace(/\s*[(（][^)）]*[)）]\s*$/, ''); if (!n) return null;
    const list = (chars || []).filter(c => c && c.name); noteTails(list);
    return list.find(c => String(c.name).trim() === n) || list.find(c => String(c.aka || '').split(/\s*[,，、/]\s*/).map(x => x.trim()).includes(n)) || list.find(c => callNames(c).includes(n)) || null;
  }
  // 낱말 단위·긴 이름 먼저 (12-08 총괄9): 나도AI의 부르는 이름 '나도'가 '나도리'·'나도희' 속 글자에 걸려 엉뚱한 시트가 붙던 것.
  // 이 인물 이름을 품은 다른 인물의 더 긴 이름 자리는 지우고 찾는다 ('나도리가 웃는다'에서 '나도'는 나도AI가 아님)
  function maskLonger(chars, ch, text) {
    let s = String(text || ''); const mine = callNames(ch);
    const longer = [];
    for (const o of chars || []) if (o !== ch && o && o.name && o.name !== ch.name) for (const n of callNames(o)) if (mine.some(m => n.length > m.length && n.includes(m))) longer.push(n);
    for (const n of longer.sort((a, b) => b.length - a.length)) s = s.split(n).join(' '.repeat(n.length));
    return s;
  }
  function formMark(text, ch) {
    const re = new RegExp('(?:' + callNames(ch).map(esc).join('|') + ')\\s*[(（]([^)）]*)[)）]', 'g');
    let m;
    while ((m = re.exec(String(text || '')))) for (const tok of m[1].split(/\s*[,，·/]\s*/)) {
      const k = tok.trim().toLowerCase();
      if (BASE_WORDS.includes(k)) return '기본';
      const same = x => x.trim().toLowerCase().replace(/[\s\-_]+/g, ''), f = (ch.forms || []).find(x => x.name.trim().toLowerCase() === k) || (same(k) && (ch.forms || []).find(x => same(x.name) === same(k))); // 띄어쓰기 차이는 같은 이름
      if (f) return f.name;
    }
    return '';
  }
  // 이 컷에서 이 인물의 모습: 1) 글의 표기 2) 화의 '때'(마스터)와 같은 '때'를 가진 모습 3) 화 번호 범위 4) 기본(null)
  // ctx: { ep: 마스터 차례 번호, cut: [씬,컷], when: 마스터의 그 화 '- 때:', text: 컷의 글(장면·연출 의도·대사) }
  // 화에 '- 때:'가 있으면(회상·결과 먼저) 화 번호 범위는 쓰지 않는다: 이야기 속 시간이 차례와 다르기 때문
  // ctx.named(ch): 편집기가 주는 '장면·연출 칸에 나온 시트 이름' 고르기(12-15). 표기 다음, 때·화 번호(자동)보다 먼저 = 대본에 적힌 글이 이긴다(철칙 20)
  function pickForm(ch, ctx) {
    ctx = ctx || {};
    const forms = ch.forms || [];
    const mark = forms.length ? formMark(ctx.text, ch) : '';
    if (mark) return mark === '기본' ? null : forms.find(f => f.name === mark);
    return (typeof ctx.named === 'function' ? ctx.named(ch) : null) || (forms.length ? pickWhen(ch, ctx) : null) || null;
  }
  function pickWhen(ch, ctx) {
    const forms = ch.forms || [];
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
  /* 12-15 대표님 "변신기능 안된다. 기본 캐릭터시트 영향은 너무 심하게 받는다"(총괄16): 변신 외모가 기본 외모 뒤에 덧붙기만 해서(12-12) 기본 옷(빨간 원피스)과 변신 옷이
     한 요청에 둘 다 들어가 변신 시트가 기본 옷으로 그려졌다 → 변신 외모에 옷이 있으면 기본 외모에서 옷 마디를 빼고(나이·성별·체형·머리·얼굴·장신구는 그대로) 변신 외모를 붙인다.
     시트 요청(편집기 formProxy)에만 쓴다. 컷 외모 줄은 그 모습의 외모만(applyForm, 기본의 안경·눈 색이 섞이지 않게) */
  const WEAR_WORD = /옷|원피스|드레스|치마|스커트|바지|셔츠|블라우스|재킷|자켓|코트|점퍼|후드|니트|스웨터|가디건|카디건|조끼|베스트|교복|정장|양복|수트|슈트|제복|군복|갑옷|속옷|브래지어|팬티|란제리|잠옷|파자마|운동복|트레이닝|츄리닝|추리닝|유니폼|한복|기모노|앞치마|신발|구두|운동화|부츠|샌들|하이힐|슬리퍼|양말|스타킹|망토|로브|가운(?!데)|비키니|마이크로키니|모노키니|탱키니|투피스|수영복|래시가드|수건|타올|타월|담요|이불|침대\s*시트|(?:몸|가슴|알몸)(?:을|만)?\s*(?:감싼|감싸|감쌌|가린|가리|가렸)|두른|둘렀|걸친|걸쳤|티팬티|T팬티|끈팬티|브라렛|바디수트|보디수트|레깅스|나시|민소매|맨투맨|과잠|야상|남방|슬랙스|오버올|멜빵|상의|하의|세일러|스카프|목도리|넥타이|에코백|가방|백팩|배낭|숄더백|크로스백|핸드백|로퍼|장갑|입은|입고|입었|차림|의상|복장|\b(?:towel|bath towel|bathrobe|blanket|bedsheet|apron|wrapped in|microkini|micro ?bikini|string bikini|bikini|monokini|tankini|swimsuit|swimwear|thong|g-string|bodysuit|sailor|scarf|necktie|bag|backpack|tote|loafers|gloves|dress|skirt|shirt|t-shirt|blouse|jacket|coat|hoodie|sweater|cardigan|vest|uniform|suit|pants|trousers|jeans|shorts|armou?r|lingerie|underwear|bra|panties|pajamas|robe|gown|outfit|clothes|clothing|shoes|boots|sneakers|heels|sandals|socks|stockings|tracksuit|leggings|slacks|collars?|sleeved|muffler|neckerchief|hanbok|kimono|wearing|wears|dressed)\b/i;
  const hasWear = s => WEAR_WORD.test(String(s || ''));
  const HELD_WORD = /손에\s*(?:는|늘|항상|든|쥔)|(?:들고|쥐고)\s*(?:있|다)|\bholding\b|\bin (?:her|his|their|one) hands?\b/i;
  // 12-15 대표님 "결과물이 나와도 옷을 바꾸지는 못한다"(나도리 변신 '캘빈클라인 속옷'): 기본 외모의 '세일러 상의·스카프·에코백' 마디가 옷 낱말에 안 걸려 변신 시트에 세일러복이 그려짐
  //   → 옷 낱말 넓힘. 변신 글이 머리 모양·눈 색을 말하면 기본 외모의 머리·눈 마디도 뺀다(변신 글이 이김, 철칙 20)
  const HAIR_WORD = /단발|장발|숏컷|커트 ?머리|레이어드|앞머리|시스루 ?뱅|가르마|포니테일|양갈래|땋|올림머리|웨이브|곱슬|생머리|머리카락|머리결|머릿결|머리색|머리 색|염색|\b(?:hair|hairstyle|bob|bangs|ponytail|braids?)\b/i;
  const EYE_WORD = /(?:^|[^가-힣])눈(?=동자|빛|은|이|에|을|[,.。]|\s*$)|[가-힣]+ ?눈(?=동자|[은이에을,.。]|\s*$)|\beyes\b/i;
  const hasHair = s => HAIR_WORD.test(String(s || '')), hasEye = s => EYE_WORD.test(String(s || ''));
  const SAME_WEAR = /같은\s*(?:옷|차림|복장)|(?:옷|차림|복장)(?:은|도|을)?\s*(?:그대로|같|평소)|평소\s*(?:옷|차림)|기본\s*(?:옷|차림)|원래\s*(?:옷|차림)|\bsame (?:clothes|outfit)\b/i;
  const ACC_WORD = /안경|귀걸이|목걸이|반지|팔찌|시계|머리핀|머리띠|헤어핀|곱창|리본|모자|비니|캡|명찰|이름표|사원증|출입증|장신구|액세서리|펜|담배|\b(?:glasses|earrings?|necklace|ring|bracelet|watch|wristwatch|hairpin|headband|ribbon|hat|cap|badge|lanyard|pen)\b/i;
  const BODY_WORD = /\d+\s*(?:살|세)|남성|여성|남자|여자|소녀|소년|청년|중년|노인|성인|키|체형|체격|몸매|몸집|마른|날씬|통통|근육|덩치|등신|피부|얼굴|이목구비|눈썹|속눈썹|코|입술|입매|턱|광대|주근깨|흉터|보조개|화장|인상|미인|미남|머리|\b(?:man|woman|girl|boy|tall|short|slim|skinny|chubby|muscular|skin|face|freckles?|scar|lips|makeup|years? old)\b/i;
  // 12-18 총괄18(대표님 '옷 사진을 넣고 옷을 바꿔' → 아이보리·세일러복이 섞임): 변신 글 없이 복장 사진만 넣으면 기본 외모가 통째로 와서 기본 옷·목도리가 시트 글에 남았다
  //   → wear(복장 사진이 켜짐)이면 변신 글이 비어도 기본 외모에서 옷·소품 마디를 뺀다(얼굴·머리·체형만). 영어 외모 글의 slacks·top·collar·sleeved·pen도 옷·소품으로 센다
  function formLook(base, v, name, wear) {
    base = String(base || '').trim(); v = String(v || '').trim();
    if (!v && !wear || v && base.includes(v)) return base;
    if (!base) return v;
    // 12-15 총괄16 결정(마이크로키니·수건 다음에 또 빠짐): 낱말을 못 찾아도 변신 글이 옷이다. 기본에서 남기는 것은 얼굴·머리·체형뿐,
    //   변신 글이 '같은 옷'처럼 기본 옷을 이어 쓴다고 분명히 말할 때만 기본 옷·소품을 남긴다. 옷 낱말 목록은 영어로 옮길 때만 쓴다
    const same = SAME_WEAR.test(v), hr = hasHair(v), ey = hasEye(v);
    const isBody = x => BODY_WORD.test(x) || hasHair(x) || hasEye(x), isWorn = x => hasWear(x) || ACC_WORD.test(x);
    // 12-18 총괄18(윤하린 '손에는 늘 스마트폰 짐벌'): 손에 늘 드는 소품은 옷이 아니라 변신에도 남긴다(옷·몸에 걸친 소품만 뺌)
    const held = x => HELD_WORD.test(x) && !hasWear(x);
    const ok1 = x => !(hr && hasHair(x)) && !(ey && hasEye(x)) && (same || held(x) || (isBody(x) && !isWorn(x)));
    const part = x => !(isWorn(x) && isBody(x)) ? [x] : x.split(/(?<=[가-힣])(?:에|와|과|하고|이며|이고|에다)\s+/).map(y => y.trim()); // '갈색 단발에 흰 세일러 상의' → 머리만 남김
    const keep = base.split(/\n+/).map(line => line.split(/\s*[,，]\s*|(?<=[.。!?])\s*(?=[^\s.。!?,])/).map(x => x.replace(/[.。]+$/, '').trim()).flatMap(part).filter(x => x && ok1(x)).join(', ')).filter(Boolean).join('\n');
    return keep ? (v ? `${keep}\n(${name || '변신'}) ${v}` : keep) : v;
  }
  function applyForm(ch, f) {
    const pick = k => String((f && f[k]) || ch[k] || '').trim();
    const own = f && f.sheets && f.sheets.length;
    return { name: ch.name, form: f ? f.name : '', look: pick('look'), voice: pick('voice'), art: pick('art'), sheets: own ? f.sheets.slice() : (ch.sheets || []).slice(), faceOnly: !!(f && !own && (ch.sheets || []).length), ...(f && f.virtual ? { wear: true } : {}) };
  }
  // 이 컷에 나오는 인물들(부르는 이름이 글에 있는 사람)과 그 모습. 그림 AI 에는 이것만 보낸다 (토큰 최소)
  // 이름이 하나도 없는 컷(발 클로즈업 등)은 ctx.near(같은 씬의 가까운 컷 글: 앞 컷부터, 그다음 뒤 컷)에서 처음 찾은 인물을 '보일 때만'(near: true)으로 이어받는다
  function castOf(chars, ctx) {
    ctx = ctx || {}; noteTails(chars);
    const named = c => c.name;
    const hit = (c, t) => mentions(c, maskLonger(chars, c, t));
    let who = (chars || []).filter(c => named(c) && hit(c, ctx.text)), near = false;
    if (!who.length) for (const t of ctx.near || []) { who = (chars || []).filter(c => named(c) && hit(c, t)); if (who.length) { near = true; break; } }
    return who.map(c => Object.assign(applyForm(c, pickForm(c, near ? Object.assign({}, ctx, { text: '', named: null }) : ctx)), near ? { near: true } : {}));
  }
  // 이어지는 앞뒤 컷 (2026-12-07 대표님 "이미지 만들 때는 이어지는 장면들을 앞뒤로 5컷씩 확인해서 등장인물을 넣어야 한다").
  // 화 전체 컷 순서(씬을 넘어도)에서 i번째 컷의 앞뒤 k컷 번호, 가까운 것부터 [앞1, 뒤1, 앞2, 뒤2 …]
  function aroundIdx(n, i, k) {
    k = k == null ? 5 : k; const out = [];
    for (let d = 1; d <= k; d++) { if (i - d >= 0) out.push(i - d); if (i + d < n) out.push(i + d); }
    return out;
  }
  // 두루뭉술한 사람 말: 두 사람·둘이·그들·그녀·남자·여자·누군가 (확성기처럼 다른 낱말 속 글자는 앞뒤 한글 검사로 거름)
  const VAGUE_PEOPLE = /(?<![가-힣])(?:두|세|네|여러) ?(?:사람|남자|여자|명|남녀)|(?<![가-힣])둘(?:이서|이|은|의|만|도| 다)?(?![가-힣])|(?<![가-힣])(?:그들|그녀|그 ?남자|그 ?여자|남자|여자|남녀|커플|연인|누군가|사람들|일행|두 ?사람)|\b(?:two|three|both|they|them|couple|someone|people|man|woman|men|women)\b/i;
  const vaguePeople = text => VAGUE_PEOPLE.test(String(text || ''));
  // 그림 프롬프트용 인물: 이 컷에 이름이 나오면 그 인물. 이름이 없거나 '두 사람'처럼 두루뭉술하면 앞뒤 5컷(가까운 것부터)에 나오는 인물을 '보일 때만'으로 더한다
  // texts: 화 전체 컷 글, i: 이 컷 번호. 앞뒤 5컷에도 없으면 예전처럼 같은 씬 가까운 컷(ctx.near)
  function castAround(chars, ctx, texts, i, k) {
    ctx = ctx || {};
    const cast = castOf(chars, ctx), named = cast.filter(c => !c.near);
    if (!vaguePeople(ctx.text)) return cast;
    const have = new Set(named.map(c => c.name)), out = named.slice();
    for (const j of aroundIdx((texts || []).length, i, k))
      for (const c of castOf(chars, Object.assign({}, ctx, { text: '', near: [texts[j]] }))) if (!have.has(c.name)) { have.add(c.name); out.push(c); }
    return out.length > named.length ? out : cast;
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
    for (const c of cast) for (const p of c.sheets) if (!seen.has(p)) { seen.add(p); out.push({ path: p, who: c.form ? `${c.name}(${c.form})` : c.name, faceOnly: c.faceOnly, form: !!c.form, name: c.name, look: c.look, hair: !!(c.faceOnly && hasHair(c.look)), near: !!c.near, ...(c.wear ? { wear: true } : {}) }); } // hair: 변신 글이 머리를 바꿈 (12-15)
    return out;
  }

  return { VERSION, MASTER_FILES, LEGACY_FILES, BACKUP_DIR, KEEP_RECENT, DAILY_DAYS, isMasterName, isLegacyName, frontMatter, parse, episodes, isOpenThread, continueBrief, appendParts, fileNo, resolveFiles, freeFileNo, serialize, fileNameFor, fromLegacy, episodeBrief, moveEpisode, renumberLine, diff, describeChange, safeNote, stamp, backupName, parseBackupName, listBackups, prune,
    FORM_WORDS: FW, AI_PIC_ROLE, formLook, hasWear, hasHair, keepsWear: v => SAME_WEAR.test(String(v || '')), parseCharacters, isCommonName: n => COMMON_NAMES.has(String(n || '').trim()), whoCalled, mentionsAmong, formLines, formSheetName, parseWhen, renumberWhen, formMark, pickForm, applyForm, castOf, castLines, castSheets, callNames, nameAt, tailClashes, mentions, nearTexts, aroundIdx, vaguePeople, castAround };
});
