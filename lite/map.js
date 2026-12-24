// 나도보드 라이트 노드 지도 (라이트 자체판, 12-24 총괄23 결정)
// 공용 그리기 파일(map-core.js·map-view.js)의 웹 공개 허락이 나면 갈아끼운다. 그래서 '모델 만들기'와 '그리기'를 나눠 둔다.
// 노드·선 규칙은 리뉴얼 지도 3장·노드 지도 설계 1-2·1-3·7-0을 따른다:
//  노드: 작품 work · 화 ep · 씬 scene · 컷 cut · 캐릭터 시트 char · 공간 place (라이트에는 사물·결과 노드 없음, 7-0-3)
//  선: 흐름 flow(작품→화→씬→컷) · 등장 cast(시트→그 인물이 나오는 컷/씬, 철칙 10-1) · 공간 place(공간→씬) · 이음 link(앞 컷 그림→다음 컷)
//  복선선·작가선은 라이트에서 뺀다(7-0-3). 저절로 생긴 선은 지울 수 없고, 노드 자리는 저절로 정렬한다(3-5).
//  보는 높이 3개: 작품(화 줄) · 화(씬 + 그 씬의 캐릭터·공간) · 씬(컷 + 등장선·이음선)
'use strict';
(function (root) {
  const W = 136, H = 68;
  const placeOf = heading => String(heading || '').split('·')[0].trim();

  // 모델: { nodes:[{key,kind,label,sub,state}], lines:[{from,to,kind,why}] } — 화면을 모르는 순수 계산
  function model(work, level, ep, t) {
    const nodes = [], lines = [], has = new Set();
    const add = n => { if (!has.has(n.key)) { has.add(n.key); nodes.push(n); } };
    const people = work.people || [], e = work.episodes[ep] || { scenes: [] };
    const inCut = (c, i) => (c.who || []).includes(people[i].name);
    if (level === 0) {
      add({ key: 'work', kind: 'work', tag: t('map.work'), label: work.title });
      work.episodes.forEach((x, i) => { add({ key: 'ep' + i, kind: 'ep', tag: t('map.ep', { n: i + 1 }), label: x.title }); lines.push({ from: 'work', to: 'ep' + i, kind: 'flow' }); });
    } else if (level === 1 || work.mode === 1) {
      add({ key: 'ep' + ep, kind: 'ep', tag: t('map.ep', { n: ep + 1 }), label: e.title });
      if (work.mode === 1) {
        add({ key: 'novel' + ep, kind: 'novel', tag: t('map.novel'), label: e.novel ? t('map.novelText') : t('map.novelNone') });
        lines.push({ from: 'ep' + ep, to: 'novel' + ep, kind: 'flow' });
      } else {
        (e.scenes || []).forEach((s, si) => {
          add({ key: 'scene' + si, kind: 'scene', tag: t('map.scene', { n: si + 1 }), label: s.heading, sub: t('map.cuts', { n: s.cuts.length }) });
          lines.push({ from: 'ep' + ep, to: 'scene' + si, kind: 'flow' });
          people.forEach((p, i) => { if (s.cuts.some(c => inCut(c, i))) { add({ key: 'char' + i, kind: 'char', tag: p.sheet ? t('map.sheet') : t('map.noSheet'), label: p.name }); lines.push({ from: 'char' + i, to: 'scene' + si, kind: 'cast', off: !p.sheet }); } });
          const pl = placeOf(s.heading);
          if (pl) { const k = 'place' + pl; add({ key: k, kind: 'place', tag: t('map.place'), label: pl }); lines.push({ from: k, to: 'scene' + si, kind: 'place' }); }
        });
      }
    } else {
      (e.scenes || []).forEach((s, si) => {
        add({ key: 'scene' + si, kind: 'scene', tag: t('map.scene', { n: si + 1 }), label: s.heading });
        s.cuts.forEach((c, ci) => {
          const k = 'cut' + si + '-' + ci;
          add({ key: k, kind: 'cut', tag: t('map.cut', { n: ci + 1 }) + (c.img ? ' · ' + t('map.hasImg') : ''), label: c.text || c.line || '', state: c.img ? 'image' : c.text ? 'text' : 'empty' });
          lines.push({ from: 'scene' + si, to: k, kind: 'flow' });
          people.forEach((p, i) => { if (inCut(c, i)) { add({ key: 'char' + i, kind: 'char', tag: p.sheet ? t('map.sheet') : t('map.noSheet'), label: p.name }); lines.push({ from: 'char' + i, to: k, kind: 'cast', off: !p.sheet }); } });
          // 이음선: 같은 씬 앞 컷 중 같은 인물이 나오고 그림이 있는 가장 가까운 컷 (설계 1-3 '이음선')
          for (let j = ci - 1; j >= 0; j--) { const pc = s.cuts[j]; if (pc.img && (pc.who || []).some(n => (c.who || []).includes(n))) { lines.push({ from: 'cut' + si + '-' + j, to: k, kind: 'link' }); break; } }
        });
      });
    }
    return { nodes, lines };
  }

  // 자리: 왼쪽(부모) · 가운데(캐릭터·공간) · 오른쪽(자식) 세 줄, 폰(좁음)은 두 줄
  function layout(m, narrow) {
    const col = n => n.kind === 'work' || (n.kind === 'ep' && m.nodes[0] === n) ? 0 : n.kind === 'char' || n.kind === 'place' ? 1 : n.kind === 'scene' && m.nodes.some(x => x.kind === 'cut') ? 0 : 2;
    const xs = narrow ? [10, 10, 175] : [26, 265, 520], gap = narrow ? 104 : 100;
    const groups = [[], [], []];
    m.nodes.forEach(n => groups[col(n)].push(n));
    if (narrow) { // 폰: 왼쪽 줄에 부모와 캐릭터·공간을 위에서 아래로, 오른쪽 줄에 자식
      const left = [...groups[0], ...groups[1]], right = groups[2], rows = Math.max(left.length, right.length, 1);
      const height = Math.max(425, rows * gap + 40);
      const step = (list, i) => list.length === 1 ? (height - H) / 2 : 20 + i * (height - 40 - H) / Math.max(1, list.length - 1);
      left.forEach((n, i) => { n.x = 10; n.y = step(left, i); }); right.forEach((n, i) => { n.x = 175; n.y = step(right, i); });
      return { width: 321, height };
    }
    const rows = Math.max(...groups.map(g => g.length), 1), height = Math.max(425, rows * gap + 40);
    const spread = (g, top, bottom) => g.forEach((n, i) => { n.y = g.length === 1 ? (top + bottom) / 2 : top + i * (bottom - top) / (g.length - 1); });
    groups.forEach((g, c) => g.forEach(n => { n.x = xs[c]; }));
    spread(groups[2], 20, height - 20 - H);
    if (groups[0].length && groups[1].length) { // 시안처럼 부모는 왼쪽 위, 캐릭터·공간은 그 아래 조금 오른쪽 (흐름 선과 겹치지 않게)
      groups[0].forEach(n => { n.x = 70; }); groups[1].forEach(n => { n.x = 200; });
      spread(groups[0], 40, height * .3); spread(groups[1], height * .5, height - 40 - H);
    } else { spread(groups[0], 20, height - 20 - H); spread(groups[1], 20, height - 20 - H); }
    return { width: 690, height };
  }

  const STYLE = { flow: ['#71cdbb', '0', 2], cast: ['#c39cf7', '6 5', 2], place: ['#e6c07b', '2 4', 1.6], link: ['#8fb8ff', '1 5', 2] };
  function render(work, view, t, esc) {
    const narrow = root.innerWidth < 760, m = model(work, view.level, view.ep, t), size = layout(m, narrow), at = k => m.nodes.find(n => n.key === k);
    let svg = '';
    for (const l of m.lines) {
      const a = at(l.from), b = at(l.to); if (!a || !b) continue;
      const [c, dash, w] = STYLE[l.kind], back = b.x <= a.x;
      const x = back ? a.x + W / 2 : a.x + W, y = a.y + H / 2, X = back ? b.x + W / 2 : b.x, Y = back ? b.y : b.y + H / 2;
      const d = l.kind === 'link' ? 'M' + (a.x + W) + ' ' + y + ' C' + (a.x + W + 40) + ' ' + y + ' ' + (b.x + W + 40) + ' ' + Y + ' ' + (b.x + W) + ' ' + (b.y + H / 2)
        : back ? 'M' + x + ' ' + (a.y + H) + ' C' + x + ' ' + (a.y + H + 30) + ' ' + X + ' ' + (Y - 30) + ' ' + X + ' ' + Y : 'M' + x + ' ' + y + ' C' + (x + X) / 2 + ' ' + y + ' ' + (x + X) / 2 + ' ' + Y + ' ' + X + ' ' + Y;
      svg += '<path stroke="' + c + '" stroke-dasharray="' + dash + '" stroke-width="' + w + '" fill="none" opacity="' + (l.off ? .45 : 1) + '" d="' + d + '" data-tip="' + esc(t('line.' + l.kind + (l.off ? 'Off' : ''))) + '"></path>';
    }
    const nodes = m.nodes.map(n => '<button class="node ' + (view.selected === n.key ? 'on' : '') + '" style="left:' + n.x + 'px;top:' + n.y + 'px" data-tip="' + esc(n.tag + '\n' + (n.label || '') + '\n' + t('tip.node')) + '" data-action="node:' + esc(n.key) + '"><small>' + esc(n.tag) + '</small>' + esc(n.label || t('map.empty')) + '</button>').join('');
    return { html: '<div class="map" style="width:' + size.width + 'px;height:' + size.height + 'px"><svg width="' + size.width + '" height="' + size.height + '">' + svg + '</svg>' + nodes + '</div>', first: m.nodes[0] && m.nodes[0].key, keys: m.nodes.map(n => n.key) };
  }

  root.LiteMap = { model, layout, render, placeOf };
})(window);
