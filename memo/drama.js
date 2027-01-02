'use strict';

(() => {
  const labels = memoLabel;
  const $id = id => document.getElementById(id);
  const state = { key: '', draft: null, busy: false, mode: false, urls: [], output: null };
  const fields = ['place', 'who', 'situation', 'act', 'cam', 'mood', 'line'];
  const editorOrder = ['who', 'mood', 'place', 'situation', 'act', 'cam', 'line'];
  const artOf = scene => RL_ARTS.find(([key]) => key === scene.art)?.[1] || rlArt();
  function fit(input) {
    if (window.CSS?.supports?.('field-sizing', 'content') || !input.clientWidth) return; // 01-02 크기 재기(clientWidth)는 꼭 필요할 때만: 글자마다 화면 배치를 한 번 더 시켰다
    input.style.height = 'auto';
    input.style.height = (input.scrollHeight + input.offsetHeight - input.clientHeight) + 'px';
  }
  const fitDrama = () => $id('dr-panel').querySelectorAll('textarea').forEach(fit);
  window.addEventListener('resize', fitDrama);
  $id('dr-panel').addEventListener('input', e => { if (e.target.tagName === 'TEXTAREA') fit(e.target); });
  const draftKey = () => 'memo-drama:' + (prefs.email || 'local').toLowerCase();
  const empty = () => ({ idea: '', count: 4, cast: [], suggestions: [], scenes: [], cap: MemoFx.fresh() });
  const say = message => { $id('dr-status').textContent = message; $id('dr-status').hidden = !message; };
  const button = (text, run, disabled = false, cls) => el('button', { text, class: cls, disabled, on: { click: run } });
  const clipKey = (key, scene) => `${key}:clip:${scene.id}`;
  const activeClip = (key,s) => clipKey(key,s)+(s.useDub ? ':dub' : '');
  const cleanupClip = (key,s) => Promise.all(['',':dub',':dub0'].map(end=>kv.del(clipKey(key,s)+end)));
  // 12-21 입맞춤 다시: 지금 더빙본을 '이전 더빙본'(:dub0, 하나만)으로 남긴 뒤 새 더빙본을 넣는다. 원본(clipKey)은 늘 그대로
  async function keepDub(key,s) { const cur=await kv.get(clipKey(key,s)+':dub'); if (cur) { await kv.persist(clipKey(key,s)+':dub0',cur); s.prevDub=true; } }
  async function dropDubs(key,s) { await kv.del(clipKey(key,s)+':dub'); await kv.del(clipKey(key,s)+':dub0'); delete s.prevDub; }
  // Each script keeps its own joined video. Legacy scripts keep their original storage key.
  const outputKey = (key,draft=state.draft) => key+':output'+(draft?.outputId ? ':'+draft.outputId : '');
  const active = () => state.key === draftKey();
  const save = () => kv.set(state.key, state.draft);
  const trimValue = (value, fallback) => Number.isFinite(Number(value)) && value !== '' && value != null ? Math.max(0, Number(value)) : fallback;
  const countValue = x => Math.max(1, Math.min(10, Math.round(Number(x)) || 3));

  const validDraft = draft => draft && Array.isArray(draft.scenes) && Array.isArray(draft.cast) &&
    typeof draft.idea==='string' && Array.isArray(draft.suggestions) && draft.cast.every(c=>c?.sid) &&
    draft.scenes.every(s=>s?.id && s.fields && Array.isArray(s.cast) &&
      fields.every(k=>s.fields[k]==null || typeof s.fields[k]==='string')) &&
    new Set(draft.scenes.map(s=>s.id)).size===draft.scenes.length;
  /* 12-22 대표님 "숏폼드라마는 만들어 지면 저장소에서 안보여": 이어 붙인 합본을 이 초안 자리(:output)에만 두고 저장소 목록(my-reels)에는 넣지 않았다.
     → 합본을 저장소에도 (종류 drama). 같은 합본은 한 번만(초안에 표시) */
  /* RENAME-START 12-22 대표님 "차라리 들어간 시트 꾹 눌러서 바꾸기 버튼 뜨는 건 어때??"(시트를 바꾸면 이름도): 예전 인물 이름 → 새 시트 인물 이름.
     온이름(한서진)과 성 뺀 이름(서진)을 함께 바꾸고, 앞은 한글이 아닌 글자(다른 낱말 속 글자는 건드리지 않음), 뒤는 끝·한글 아닌 글자 또는 조사(은·는·이·가·을·를·아·야·씨…).
     받침이 달라지면 조사도 맞춤(서진은 → 민아는, 서진아 → 민아야, 서진이가 → 민아가) */
  const HANGUL = c => !!c && c >= '가' && c <= '힣';
  const batchim = w => { const c = w.at(-1); return HANGUL(c) ? (c.charCodeAt(0) - 0xAC00) % 28 : -1; }; // 0 없음, 8 ㄹ, -1 한글 아님
  const SHORT = n => /^[가-힣]{3}$/.test(n) ? n.slice(1) : ''; // 세 글자 한국 이름 → 성 뺀 두 글자
  const JOSA = ['에게서','한테서','이에요','이었다','이랑','이가','이는','이를','이도','이야','이와','이의','이한테','이에게','에게','한테','까지','부터','처럼','보다','하고','마저','조차','예요','였다','으로',
    '은','는','이','가','을','를','과','와','아','야','의','에','께','도','만','씨','님','랑','로','들','다'].sort((a, b) => b.length - a.length);
  const SWAP = { '은':'는','는':'은','이':'가','가':'이','을':'를','를':'을','과':'와','와':'과','아':'야','야':'아','이랑':'랑','랑':'이랑','예요':'이에요','이에요':'예요','였다':'이었다','이었다':'였다','으로':'로','로':'으로' };
  function fitJosa(name, j) { // name 뒤에 맞는 조사 꼴
    const b = batchim(name);
    if (b < 0 || !j) return j;
    if (b === 0) { // 받침 없음
      if (/^이(가|는|를|도|야|와|의|한테|에게|랑)$/.test(j)) return j.slice(1); // 서진이가 → 민아가 (부르는 '이' 뺌)
      return { '은':'는','이':'가','을':'를','과':'와','아':'야','이랑':'랑','이에요':'예요','이었다':'였다','으로':'로' }[j] || j;
    }
    if (j === '로' || j === '으로') return b === 8 ? '로' : '으로';
    return { '는':'은','가':'이','를':'을','와':'과','야':'아','랑':'이랑','예요':'이에요','였다':'이었다' }[j] || j;
  }
  function renameText(text, pairs) { // pairs: [[예전 온이름, 새 온이름], …]
    let s = String(text ?? '');
    const list = [];
    for (const [from, to] of pairs) {
      if (!from || !to || from === to) continue;
      list.push([from, to]);
      const a = SHORT(from), b = SHORT(to) || to;
      if (a && a !== b) list.push([a, b]);
    }
    list.sort((x, y) => y[0].length - x[0].length);
    if (!list.length) return s;
    let out = '', i = 0;
    outer: while (i < s.length) {
      if (!HANGUL(s[i - 1]) && !(/[A-Za-z0-9]/.test(s[i - 1] || ''))) for (const [from, to] of list) {
        if (!s.startsWith(from, i)) continue;
        const rest = s.slice(i + from.length), korean = HANGUL(from.at(-1));
        let j = '';
        if (korean) { j = JOSA.find(x => rest.startsWith(x)) || '';
          const after = rest.slice(j.length), j2 = j ? (JOSA.find(x => after.startsWith(x)) || '') : '';
          const tail = rest[j.length + j2.length];
          if (HANGUL(tail)) continue; // 뒤에 낱말이 이어짐 → 다른 낱말
          const first = j2 && j === '이' ? (batchim(to) === 0 ? '' : '이') + j2 : fitJosa(to, j) + j2;
          out += to + first; i += from.length + j.length + j2.length; continue outer;
        }
        if (/[A-Za-z0-9]/.test(rest[0] || '')) continue;
        out += to; i += from.length; continue outer;
      }
      out += s[i++];
    }
    return out;
  }
  /* RENAME-END */
  /* 12-22 대표님(총괄): 이전 대본은 버리지 않는다 → 한 칸(draft.previous)이던 것을 여러 개 목록(key:history, 최근 것이 앞)으로.
     저절로 지우지 않고, 사람이 [지우기]를 누를 때만 그 대본과 그 장면 영상(저장소 영상은 따로라 그대로)을 지움 */
  const histKey = key => key + ':history';
  const histList = async key => (await kv.get(histKey(key))) || [];
  async function histPush(key, draft) {
    if (!draft?.scenes?.length) return;
    const list = await histList(key);
    list.unshift({ id: rlRid(), at: Date.now(), draft: snapshot(draft) });
    await kv.persist(histKey(key), list); state.histN = list.length;
  }
  async function keepOutput(key, draft, blob) {
    const mark = outputKey(key, draft) + ':' + blob.size;
    if (draft.myKept === mark || typeof window.memoMyKeep !== 'function') return;
    if (!(await window.memoMyKeep(blob, { kind: 'drama', text: String(draft.idea || '').slice(0, 2000), scenes: draft.scenes.length }))) return;
    draft.myKept = mark;
    if (state.draft === draft) await save(); else await kv.set(key, draft);
  }
  /* 12-22 대표님 "숏폼 드라마 저장소에는 이어 붙이기 해야만 올릴 수 있어??": 장면 영상은 초안 자리(clipKey)에만 있었다 → 장면이 끝날 때마다(지금 고른 원본·더빙·입맞춤본)
     저장소 [숏폼 드라마] 탭에 '작품 · 장면 N'으로 새로 더함(다시 만들면 새 것을 더하고 옛 것은 그대로) */
  async function keepScene(draft, s, blob, asset) { // asset: 완성 번호가 있으면 같은 이름으로 (다시 받아도 한 줄). 못 넣었으면 false
    try {
      const n = draft.scenes.indexOf(s) + 1, w = String(draft.idea || '').replace(/\s+/g, ' ').trim().slice(0, 30);
      if (!n || !blob || typeof window.memoMyKeep !== 'function') return;
      return await window.memoMyKeep(blob, { ...(asset ? { id: 'dub-' + asset } : {}), kind: 'drama', part: 'scene', scene: n, dubbed: !!s.useDub, line: s.fields.line || '', cap: draft.cap || null, title: t('dr.sceneTitle', { w: w || labels('숏폼 드라마', 'Short drama'), n }) });
    } catch { return false; }
  }
  async function load() {
    const key = draftKey();
    if (state.key === key) { if (state.draft.scenes.some(s=>s.pending)) void bgCheck(); return; }
    const took = state.took || 0, draft = (await kv.get(key)) ?? empty();
    const output = await kv.get(outputKey(key,draft));
    if (draftKey() !== key) return;
    if (!validDraft(draft)) throw new Error('Invalid script');
    if (draft.previous) { // 예전 판의 '이전 대본' 한 칸 → 목록으로 옮김 (잃지 않게)
      const list = await histList(key);
      if (validDraft(draft.previous)) { list.push({ id: rlRid(), at: 0, draft: { ...draft.previous, previous: undefined } }); await kv.persist(histKey(key), list); }
      delete draft.previous; await kv.persist(key, draft);
      if (draftKey() !== key) return;
    }
    state.histN = (await histList(key)).length;
    if (draftKey() !== key) return;
    if ((state.took || 0) !== took) return load(); // 여는 사이 뒤에서 받은 장면이 들어왔으면 다시 읽음 (01-02)
    if (draft.scenes.length) draft.input ??= inputOf(draft);
    for (const scene of draft.scenes) if (scene.ready) scene.rendered ??= version(scene);
    state.key = key; state.draft = draft; state.output = output && draft.scenes.length && !draft.scenes.some(needsWork) ? output : null;
    if (state.output) void keepOutput(key, draft, state.output); // 저장소에 넣기 전에 만든 합본도 한 번 넣음
    for (const scene of draft.scenes) if (scene.pending) {
      await bgRemember({ jobId: scene.pending, at: Date.now(), info: { kind: 'reels', drama: {key, id: scene.id} } });
    }
    if (draft.scenes.some(s => s.pending)) { void bgCheck(); }
  }

  /* 12-22 시트 정체(PC와 공통, 총괄22 승인): 캐릭터 하나 = 클라우드 '<인물>/' 시트 하나. 드라마를 열 때 옛 핀(작품 안 'w:'·옛 보관함 '<작품>/<인물>/')을 그 하나로 잇는다.
     같은 그림이면 조용히, 다르면 가운데 창 세 가지(① 클라우드 판을 따르기 ② 이 작품 판을 원본으로 올리기 ③ 이름 바꿔 새 인물로). 어느 쪽이든 파일은 지우지 않음.
     폰 안 초안만 바꾸고, 올리기는 ②·③을 누를 때만. 이미 만든 영상은 그대로(장면 판을 새 시트 번호로 맞춤, 만들 때 쓴 시트 판도 옮겨 '시트 새 판' 표시가 이어짐) */
  const canonSid = sid => /^v:[^/:]+\/[^/]+$/.test(sid);
  function relinkPin(c, n, pairs = []) {
    const draft = state.draft, nc = rlPin(n);
    draft.cast = draft.cast.map(x => x.sid === c.sid ? nc : x);
    for (const s of draft.scenes) {
      const kept = s.ready && !stale(s);
      if (s.cast.includes(c.sid)) {
        s.cast = s.cast.map(id => id === c.sid ? nc.sid : id);
        if (s.sheetH && c.sid in s.sheetH) { s.sheetH[nc.sid] = s.sheetH[c.sid]; delete s.sheetH[c.sid]; }
      }
      if (pairs.length) for (const k of fields) if (s.fields[k]) s.fields[k] = renameText(s.fields[k], pairs);
      if (kept) s.rendered = version(s); // 영상은 그대로
    }
  }
  let linking = false;
  async function linkCloud() {
    const draft = state.draft, key = state.key;
    if (linking || !draft?.cast?.some(c => !canonSid(c.sid) && !c.late) || state.busy || draft.scenes.some(locked)) return;
    linking = true;
    try {
      let list; try { list = await rlSheetList(); } catch { return; }
      const ok = () => active() && state.key === key && state.draft === draft && !state.busy;
      let changed = false;
      for (const c of draft.cast.filter(c => !canonSid(c.sid) && !c.late)) { // late: 작가가 목록에서 직접 고른 옛 자리 시트는 그대로 (01-02)
        if (!ok()) return;
        const cur = list.find(y => y.sid === c.sid), who = String(c.who || cur?.who || '').trim();
        const h = cur?.h || c.h, gone = !cur && rlWhole(list), cands = who && (cur || gone || h) ? rlSeat(list, who, cur, h, gone) : []; // gone: 못 읽은 곳이나 옛 판 없이 다 읽었는데 없음 = 정말 없어진 자리. 다 못 읽었고 그림도 모르면 잇지 않음
        if (!cands.length) continue; // 아직 '<인물>/'로 옮기지 않은 인물은 옛 길 그대로. 01-02 이을 자리가 하나로 분명하지 않거나 그림체가 다르면 지금 연결 그대로
        const target = cands.find(y => h && y.h === h) || cands.find(y => cur ? (y.title || '') === (cur.title || '') : y.tag === c.tag) || cands.find(y => y.base) || cands[0];
        if (!cur || (target.h && target.h === cur.h)) { relinkPin(c, target); changed = true; continue; }
        const name = el('input', { type: 'text', maxlength: '50', placeholder: t('chd.newPh'), 'aria-label': t('dr.link.nameL') });
        const r = await dialog({ title: t('dr.link.t', { who }), why: t('dr.link.why', { who }), extra: el('label', {}, t('dr.link.nameL'), name),
          buttons: [{ key: 'dr.link.cloud', tip: 'tip.drLinkCloud', value: 'cloud' }, { key: 'dr.link.rename', tip: 'tip.drLinkRename', value: 'rename' }, { key: 'dr.link.mine', tip: 'tip.drLinkMine', value: 'mine' }] });
        if (!ok() || !draft.cast.includes(c)) return;
        if (r === 'cloud') { relinkPin(c, target); changed = true; }
        else if (r === 'mine' || r === 'rename') {
          const ch = cur.src ? NadoMaster.parseCharacters(await fileText(cur.id, cur.src)).find(x => x.name === cur.who) : null;
          if (r === 'mine') {
            const look = String(ch?.look || '').replace(/\s*\n\s*/g, ' ').trim();
            const up = await chdUpload(target, { look: look || undefined, vox: cur.vox || undefined, img: await rlBytes(cur) }, true); if (!up) continue; // 그사이 그 자리의 시트가 바뀌었거나 충돌함: 지금 연결 그대로
            list = await rlSheetList(); const n = list.find(y => y.id === target.id && y.path === target.path && y.h === up.h); // 다시 읽은 그림이 방금 올린 그림일 때만 이음
            if (n && ok()) { relinkPin(c, n); changed = true; }
          } else {
            const nm = chdSafe(name.value);
            const up = await chdCopy(cur, ch || { memo: '', look: '' }, { name: nm, look: String(ch?.look || '').replace(/\s*\n\s*/g, ' ').trim(), vox: cur.vox || '', img: null });
            list = await rlSheetList(); const n = up?.h && list.find(y => y.canon && y.who === nm && y.id === up.id && y.path === up.path && y.h === up.h);
            if (n && ok()) { relinkPin(c, n, who !== nm ? [[who, nm]] : []); changed = true; }
          }
        } // 창을 그냥 닫으면 이번에는 옛 길 그대로, 다음에 열 때 다시 물음
      }
      if (changed && ok()) { await save(); paint(); }
    } catch (e) { if (active()) await problem(e); }
    finally { linking = false; }
  }
  async function selectMode(drama) {
    state.mode = drama;
    $id('b-rl-single').setAttribute('aria-pressed', String(!drama));
    $id('b-rl-drama').setAttribute('aria-pressed', String(drama));
    $id('rl-single-form').hidden = drama;
    $id('rl-out').style.display = drama ? 'none' : '';
    $id('dr-panel').hidden = !drama;
    if (!drama) return;
    if (!active()) {
      window.MemoDramaUI?.reset?.();
      state.key=''; state.draft=null; state.output=null;
      for (const url of state.urls.splice(0)) URL.revokeObjectURL(url);
      for (const id of ['dr-scenes','dr-cast','dr-batch']) $id(id).replaceChildren();
      $id('dr-idea').value=''; $id('dr-suggestion').hidden=true;
      $id('dr-progress').hidden=true; say(''); paintOutput();
    }
    try { await load(); }
    catch {
      say(labels('대본을 열지 못해 저장된 자료를 그대로 두었어요. 다시 열어 주세요.', 'Could not open this script. Your data is unchanged. Please reopen it.'));
      return;
    }
    if (!state.mode || !active()) return;
    $id('dr-idea').value = state.draft.idea;
    $id('dr-count').value = state.draft.count;
    paint();
    void linkCloud(); // 옛 시트 핀을 클라우드 시트 하나로 (12-22)
  }

  const invalidateOutput = () => {
    if (state.output) { state.output = null; $id('dr-output').hidden = true; void kv.del(outputKey(state.key)); }
    render();
  };
  function paintOutput() {
    const video = $id('dr-vid');
    if (video.src.startsWith('blob:')) URL.revokeObjectURL(video.src);
    if (state.output) video.src = URL.createObjectURL(state.output);
    else { video.removeAttribute('src'); video.load(); }
    $id('dr-output').hidden = !state.output;
  }

  function paint() {
    if (!state.mode || !active() || !state.draft) return;
    const { scenes, cast, suggestions } = state.draft;
    const freeze = state.busy || scenes.some(locked);
    const focus = document.activeElement, focused = focus?.closest('.dr-scene');
    const slot = focused ? [...focused.querySelectorAll('textarea,input')].indexOf(focus) : -1;
    const open = new Set([...$id('dr-scenes').querySelectorAll('details[open]')].map(x => x.dataset.id));
    for (const url of state.urls.splice(0)) URL.revokeObjectURL(url);
    $id('dr-cast').replaceChildren(...cast.map(c => castCard(c, button(labels('빼기', 'Remove'), async () => {
      if (scenes.some(s => s.request && s.cast.includes(c.sid))) return say(labels('이 시트를 사용한 이전 영상 요청을 먼저 확인해 주세요.', 'Resume the previous video request for this sheet first.'));
      state.draft.cast = cast.filter(x => x.sid !== c.sid);
      for (const scene of scenes) if (scene.cast.includes(c.sid)) {
        scene.cast = scene.cast.filter(id => id !== c.sid); whoDrop(scene, c); edited(scene);
      }
      await save(); paint();
    }, freeze, 'ghost dr-card-del'), freeze)));
    if (MK) { // 12-27 메이크업: 넣은 시트마다 [메이크업] → 아래에 고르기 판
      if (state.mkOpen && !cast.some(c => c.sid === state.mkOpen)) state.mkOpen = '';
      [...$id('dr-cast').children].forEach((card, i) => { const c = cast[i], b = button(c.mk && MK.BY[c.mk.k] ? t('mk.btnOn', { w: MK.name(MK.BY[c.mk.k], uiLang === 'ko' ? 'ko' : 'en') }) : t('mk.btn'), () => { state.mkOpen = state.mkOpen === c.sid ? '' : c.sid; paint(); }, false, 'ghost dr-card-mk'); b.dataset.tipKey = 'tip.mk.btn'; b.setAttribute('aria-expanded', String(state.mkOpen === c.sid)); card.append(b); });
      $id('dr-mk')?.remove(); const oc = cast.find(c => c.sid === state.mkOpen); if (oc) $id('dr-cast').after(mkPanel(oc));
    }
    const latest = suggestions.at(-1) || '';
    $id('dr-suggestion').hidden = !latest || latest === state.draft.idea || latest === state.dropped; // 12-22 [버리기]로 닫은 추천은 숨김
    $id('dr-suggested').textContent = latest;
    $id('dr-scenes').replaceChildren(...scenes.map((scene, i) => sceneEditor(scene, i, open.has(scene.id))));
    fitDrama();
    if (slot >= 0) {
      const group = [...$id('dr-scenes').children].find(g => g.dataset.id === focused.dataset.id);
      const next = group?.querySelectorAll('textarea,input')[slot];
      if (next && !next.disabled) {
        next.focus({preventScroll:true});
        if (next.tagName === 'TEXTAREA') next.setSelectionRange(focus.selectionStart, focus.selectionEnd);
      }
    }
    $id('dr-tools').hidden = !scenes.length; trPaint();
    $id('b-dr-add').disabled = freeze || scenes.length >= 10;
    const all = $id('b-dr-all');
    const remaining = scenes.filter(s => needsWork(s) && !locked(s)).length;
    all.disabled = state.busy || !remaining;
    all.textContent = (remaining === scenes.length ? labels('모든 장면 만들기', 'Generate all scenes') : t('dr.all')) + ' (' + remaining + ')';
    /* 12-22 대표님 "숏드라마 상단에다가 모든 장면 한번에 만드는 버튼 추가하자": 아래쪽 [모든 장면 만들기·남은 장면 만들기](b-dr-all)를 제목 줄로 꺼냄.
       같은 함수(runScenes → MemoDub.run): 안 만든 장면만, 비용 창으로 장면 수·크레딧 확인, 서버 한도 안에서 동시 2개까지 보내고 아래 [멈추기]·진행 줄 그대로 */
    const top = $id('du-all');
    top.hidden = !scenes.length; top.disabled = all.disabled;
    top.textContent = t('dr.allAi', { n: remaining });
    $id('dr-batch').hidden = !scenes.length;
    $id('dr-batch').replaceChildren(button(all.textContent, () => all.click(), all.disabled, 'pri'));

    if (scenes.length && !MemoDub.off) $id('dr-batch').append(el('p',{class:'muted',text:t('dub.tip')})); // 12-29 더빙엔진 뺌: 더빙 안내 줄 숨김
    $id('b-dr-export').disabled = freeze || !scenes.length || scenes.some(needsWork);
    $id('b-dr-write').disabled = freeze;
    $id('b-dr-cast').disabled = freeze;
    for (const id of ['b-dr-idea', 'b-dr-accept', 'b-dr-drop', 'dr-idea', 'dr-count']) $id(id).disabled = state.busy; // 12-22 장면이 돌아도 추천 설정은 살림
    paintOutput(); progress(); render();
  }

  /* 12-27 메이크업 모드(대표님 "메이크업 모드는 라이트랑 메모에도 넣자… 연출에서 메이크업 고르기 넣어서 프롬프트가 알아서 넣을 수 있게… 씬 중간에 기본으로 나오다가 메이크업으로도", 총괄26·영상·새해 담당 1227):
     넣은 시트 인물마다 c.mk = { k, from: 장면 번호(0부터) | 'word' }. 'word' = 그 인물이 든 장면 가운데 글에 화장·메이크업 낱말이 처음 나온 장면부터. 그 앞 장면은 기본 얼굴.
     걸린 장면에서 그 인물을 시트로 보낼 때만 영상 글 요청에 화장 줄(Codex 적용문, {{character}} = 그 인물 이름 → 글 AI가 인물 묘사로). 68종·적용문은 라이트와 같은 ../lite/makeup.js. 크레딧 없음 */
  const MK = window.NadoMakeup || null;
  const mkWho = c => c ? String(c.who || '').trim() || c.tag : '';
  const mkCtx = draft => ({ scenes: draft.scenes.map(s => ({ cuts: [{ text: fields.map(k => s.fields[k] || '').join(' '), who: s.cast.map(id => mkWho(draft.cast.find(c => c.sid === id))).filter(Boolean) }] })), people: draft.cast.map(c => ({ name: mkWho(c), mk: c.mk })) });
  const mkLineOf = (draft, s) => { const i = MK && draft ? draft.scenes.indexOf(s) : -1; if (i < 0 || !draft.cast.some(c => c.mk)) return ''; const x = mkCtx(draft); return MK.line(x.scenes, x.people, i, 0); };
  const mkVer = (s, draft = state.draft) => { const v = mkLineOf(draft, s); return v ? [v] : []; };
  if (MK) for (const x of MK.LIST) for (const l of ['ko', 'en']) I18N[l]['tip.mk.c.' + x.k] = String(I18N[l]['tip.mk.card'] || '').replace('{w}', MK.name(x, l === 'ko' ? 'ko' : 'en')).replace('{l}', x.loc).replace('{d}', MK.desc(x, l === 'ko' ? 'ko' : 'en')); // 카드 말풍선(이름·현지 이름·적용 글)
  function mkPanel(c) {
    const draft = state.draft, mk = c.mk && MK.BY[c.mk.k] ? c.mk : null, L = uiLang === 'ko' ? 'ko' : 'en', freeze = state.busy || draft.scenes.some(locked);
    const set = v => { if (v) c.mk = v; else delete c.mk; for (const s of draft.scenes) if (s.cast.includes(c.sid)) { delete s.reuseOriginal; } invalidateOutput(); void save(); paint(); };
    const card = x => { const on = !!mk && mk.k === x.k, img = el('img', { src: '../lite/img/makeup/makeup-' + x.k + '.webp', alt: '', loading: 'lazy' }); img.addEventListener('error', () => img.remove(), { once: true });
      return el('button', { type: 'button', class: 'mk-card' + (on ? ' on' : ''), 'aria-pressed': String(on), 'data-tip-key': 'tip.mk.c.' + x.k, disabled: freeze, on: { click: () => set(on ? null : { k: x.k, from: mk ? mk.from : 'word' }) } }, img, el('span', { text: MK.name(x, L) })); };
    const base = el('button', { type: 'button', class: 'mk-card' + (mk ? '' : ' on'), 'aria-pressed': String(!mk), 'data-tip-key': 'tip.mk.base', disabled: freeze, on: { click: () => set(null) } }, el('i', { class: 'mk-none' }), el('span', { text: t('mk.base') }));
    const groups = MK.GROUPS.map(g => { const all = MK.LIST.filter(x => x.g === g), top = all.filter(x => !x.p), has = xs => !!mk && xs.some(x => x.k === mk.k);
      const d = el('details', { class: 'mk-group' }, el('summary', { 'data-tip-key': 'tip.mk.g.' + g, text: t('mk.g.' + g) + ' ' + all.length }), el('div', { class: 'mk-grid' }, ...top.map(card)),
        ...top.filter(x => all.some(y => y.p === x.k)).map(x => { const kids = all.filter(y => y.p === x.k), s2 = el('details', { class: 'mk-group mk-sub' }, el('summary', { 'data-tip-key': 'tip.mk.sub', text: t('mk.sub', { w: MK.name(x, L), n: kids.length }) }), el('div', { class: 'mk-grid' }, ...kids.map(card))); s2.open = has(kids); return s2; }));
      d.open = has(all); return d; });
    const from = el('select', { disabled: freeze || !mk, 'data-tip-key': 'tip.mk.from', on: { change: e => set({ ...c.mk, from: e.target.value === 'word' ? 'word' : +e.target.value }) } },
      el('option', { value: 'word', text: t('mk.fromWord') }), ...draft.scenes.map((s, i) => el('option', { value: String(i), text: t('mk.fromScene', { n: i + 1 }) })));
    from.value = mk ? String(mk.from) : 'word';
    const x = mk ? mkCtx(draft) : null, at = mk ? MK.startOf(x.scenes, x.people.find(p => p.name === mkWho(c))) : null;
    const now = el('p', { class: mk && !at ? 'mk-warn' : 'muted', role: 'status', text: !mk ? t('mk.atBase') : at ? t('mk.at', { s: at.si + 1 }) : t(mk.from === 'word' ? 'mk.atNone' : 'mk.atNoScene') });
    return el('div', { class: 'mk-panel', id: 'dr-mk' }, el('div', { class: 'row' }, el('b', { 'data-tip-key': 'tip.mk.title', tabindex: '0', text: t('mk.h', { name: c.tag }) + (mk ? ' · ' + MK.name(MK.BY[mk.k], L) : '') }),
      el('button', { type: 'button', class: 'ghost', 'data-tip-key': 'tip.mk.close', text: t('mk.close'), on: { click: () => { state.mkOpen = ''; paint(); } } })),
      el('label', {}, t('mk.from'), from), now, el('div', { class: 'mk-grid' }, base), ...groups);
  }
  function sceneAsk(text, seconds, refs, art) {
    // A named alternate sheet can share a character's default outfit description.
    // Keep the selected photo authoritative instead of injecting that default.
    const sceneRefs = refs.map(rlNamedSheet);
    const base = rlAsk(text, seconds, sceneRefs, art);
    if (!refs.length) return base;
    // Scene-local order can differ from the global cast order.
    return base + '\n이 장면의 시트 번호만 사용한다. 인물별 얼굴·머리·의상은 지정된 시트와 일치시킨다. 기본 의상으로 바꾸지 않는다.\n'
      + refs.map((ref,i) => ref.who + ' = [sheet ' + (i+1) + '] ' + ref.tag).join('\n');
  }
  function sceneRefs(scene, cast, choices) {
    const refs = scene.cast.map(sid => rlCheckSheet(cast.find(r => r.sid === sid), choices.get(sid)));
    if (refs.length > REELS.maxSheets) throw rlSheetError();
    const script = fields.map(k => scene.fields[k] || '').join('\n');
    for (const pin of cast) {
      if (script.includes(pin.tag) && !refs.some(r => r.tag === pin.tag))
        throw {code:'sheet_changed',message:pin.tag + labels(' · 장면에 적힌 시트와 선택이 달라요. 장면의 체크 표시를 확인해 주세요.', ' · The written sheet and scene selection differ. Check this scene’s selection.')};
    }
    return refs;
  }
  function sheetSummary(scene, cast) {
    const chosen = scene.cast.map(id => cast.find(c => c.sid === id)).filter(Boolean);
    const names = new Set(chosen.map(c => c.who));
    const missing = [...new Set(cast.filter(c => c.who && !names.has(c.who) && [scene.fields.who,scene.fields.situation,scene.fields.act].some(v=>v?.includes(c.who))).map(c => c.who))];
    return rlSheetNote(chosen)
      + (missing.length ? labels(' / 등장인물 중 시트 없음 · ', ' / No sheet for · ') + missing.join(', ') : '');
  }
  function sceneEditor(scene, i, open) {
    const { cast, scenes } = state.draft;
    const disabled = state.busy || locked(scene), editingDisabled = disabled || !!scene.request, freeze = state.busy || scenes.some(locked);
    const heading = `${labels('장면', 'Scene')} ${i + 1}${scene.pending ? ' · ' + labels('만드는 중', 'Generating') : scene.ready ? ' · ' + labels('영상 있음', 'Video ready') : ''}`;
    const note = el('p',{class:'muted',text:sheetSummary(scene, cast)});
    /* 12-22 총괄22 '시트 새 판' 표시: 클라우드 시트가 원본이라 만든 뒤 시트가 고쳐질 수 있다. 이미 만든 영상은 그대로 두고, 만들 때 쓴 시트 판과 지금 클라우드 판이 다르면 한 줄만 알림(다시 만들기는 사람이 고름) */
    if (scene.ready && scene.sheetH) {
      sheetsP ??= rlSheetList().catch(() => { sheetsP = null; return []; });
      sheetsP.then(list => {
        if (Object.entries(scene.sheetH).some(([sid, h]) => { const r = list.find(y => y.sid === sid); return h && r && r.h && r.h !== h; })) note.textContent += ' · ' + t('dr.sheetNew');
      });
    }
    const auto = el('p', {class:'dr-auto', role:'status'});
    const showDub = () => {
      const line = scene.fields.line?.trim() ? MemoDub.dialogue(scene.fields.line) : null;
      auto.textContent = t(!line ? 'rl.auto' : line.multi || line.narration ? 'rl.singleSpeaker' : line.text ? 'rl.speaking' : 'rl.silent');
    };
    showDub();
    const art = el('select', {disabled:editingDisabled}, ...Array.from($id('rl-art').options, o => el('option',{value:o.value,text:o.textContent})));
    art.value = RL_ARTS.some(([k])=>k===scene.art) ? scene.art : $id('rl-art').value;
    art.onchange = () => { scene.art = art.value; edited(scene); };
    const inputs = {};
    const form = el('div', { class: 'dr-fields' },
      el('label', {}, t('reels.art'), art),
      el('label', {}, t('rl.language'), el('select', {disabled:true}, el('option',{text:t('rl.korean')}))),
      el('small',{class:'muted',text:t('rl.sketchHint')}),
      ...editorOrder.map(key => {
      const input = inputs[key] = el('textarea', { rows: 1, placeholder:t('reels.ph.'+key), maxlength: 800, disabled: editingDisabled });
      input.value = scene.fields[key] || '';
      input.addEventListener('input', () => { scene.fields[key] = input.value; if (key === 'line') showDub(); if (key === 'who' || key === 'act') note.textContent = sheetSummary(scene, cast); edited(scene); });
      if (key === 'cam') return el('label', {}, t('reels.f.' + key) + ' *', input, el('button', { type: 'button', class: 'ghost rl-cp', 'data-tip-key': 'tip.cpOpen', text: t('cp.open'), disabled: editingDisabled, on: { click: e => { e.preventDefault(); campPick(input, { texts: ['who','place','situation','act'].map(f => scene.fields[f]), n: new Set(scene.cast).size }); } } })); // 12-27 시작 구도 무리별 고르기(index.html campPick)
      return el('label', {}, t('reels.f.' + key) + (['place','act','cam'].includes(key) ? ' *' : ''), input);
    }));
    const duration = el('input', { type: 'number', min: 4, max: 10, value: scene.seconds, disabled: editingDisabled, on: { change: e => {
      scene.seconds = Math.min(10, Math.max(4, Math.round(Number(e.target.value)) || 6)); e.target.value = scene.seconds; edited(scene);
    } } });
    const selected = el('div', { class: 'dr-cards' }, ...cast.map(c => castCard(c, el('input', {
      type: 'checkbox', checked: scene.cast.includes(c.sid), disabled: editingDisabled, 'data-tip-key': 'tip.drCastSend', 'aria-label': c.tag,
      on: { change: e => { scene.cast = e.target.checked ? [...scene.cast, c.sid] : scene.cast.filter(id => id !== c.sid);
        if (e.target.checked ? whoAdd(scene, c) : whoDrop(scene, c)) { if (inputs.who) inputs.who.value = scene.fields.who || ''; }
        note.textContent = sheetSummary(scene, cast); edited(scene); } },
    }), freeze, true)));
    const move = delta => { const dest = i + delta; [scenes[i], scenes[dest]] = [scenes[dest], scenes[i]]; invalidateOutput(); void save(); paint(); };
    const actions = el('div', { class: 'row dr-actions' },
      button(labels('위로', 'Move up'), () => move(-1), freeze || !i),
      button(labels('아래로', 'Move down'), () => move(1), freeze || i === scenes.length - 1),
      button(labels('장면 빼기', 'Remove scene'), async () => {
        if (!(await confirm(labels('이 장면과 저장된 영상을 숏드라마에서 뺄까요?', 'Remove this scene and its saved clip from the drama?')))) return;
        state.draft.scenes = scenes.filter(x => x !== scene);
        invalidateOutput(); await save(); await cleanupClip(state.key, scene); paint();
      }, freeze || scenes.length < 2),
      button(locked(scene) ? labelOf(scene) : scene.failed || scene.request || scene.queued ? labels('이 장면 재시도', 'Retry scene') : scene.ready ? labels('이 장면 다시 만들기', 'Regenerate scene') : labels('이 장면 만들기', 'Generate scene'), () => runScenes([scene]), disabled, 'pri'));
    const sheets = button(labels('시트 넣기','Sheets'), () => {
      if (!cast.length) return pickCast(scene);
      selected.hidden = !selected.hidden;
      sheets.setAttribute('aria-expanded', String(!selected.hidden));
    }, editingDisabled || (!cast.length && freeze));
    selected.hidden = !scene.cast.length;
    sheets.setAttribute('aria-expanded', String(!selected.hidden));
    const reset = button(t('reels.reset'), async () => {
      if (!await confirm(labels('이 장면의 글, 시트 선택, 그림체와 길이를 초기화할까요? 저장된 영상은 남아요.', 'Clear this scene’s text, sheet selection, style and length? Saved video will remain.'))) return;
      if (!active() || !state.draft.scenes.includes(scene) || state.busy || locked(scene) || scene.request) return;
      scene.fields = Object.fromEntries(fields.map(key=>[key,'']));
      scene.cast = []; scene.seconds = 6; scene.art = 'real'; edited(scene);
      await save(); paint();
    }, editingDisabled);
    const step = delta => {
      const b = button(t(delta > 0 ? 'rl.longer' : 'rl.shorter'), () => {
        duration.value = Number(duration.value) + delta;
        duration.dispatchEvent(new Event('change'));
      }, editingDisabled);
      b.setAttribute('aria-label', t(delta > 0 ? 'rl.upSec' : 'rl.downSec'));
      return b;
    };
    const controls = el('div',{class:'dr-options'},sheets, el('div',{class:'dr-time'},
      el('label',{},labels('길이(초)','Sec'),duration), el('div',{},step(1),step(-1))),reset);
    const group = el('details', { class: 'dr-scene', 'data-id': scene.id, open }, el('summary', { text: heading }), controls, selected, note, form, MemoDub.off ? null : auto, actions);
    group.addEventListener('toggle', () => { if (group.open) form.querySelectorAll('textarea').forEach(fit); });
    if (scene.request && !locked(scene)) group.append(el('p', { class: 'muted', text: labels('이전 요청을 같은 작업 번호로 다시 확인해요.', 'Retry to recover the previous request using its original ID.') }));
    if (scene.failed && !locked(scene)) group.append(button(labels('실패 원인 보기 · ', 'View error · ') + scene.failed, () => rlFail({ code: scene.failed, message: scene.failureMessage })));
    if (scene.ready && !MemoDub.off) actions.append(el('label',{},el('input',{ // 12-29 더빙엔진 뺌: 영상 다시 쓰기·원본/더빙본·입맞춤 다시·이전 더빙본 단추 숨김
      type:'checkbox', class:'dr-reuse', checked:reuseClip(scene), disabled:disabled || visualChanged(scene),
      on:{change:e=>{scene.reuseOriginal=e.target.checked;void save();}}
    }),t('dub.reuse')));
    if (scene.dubbed && !MemoDub.off) actions.append(button(scene.useDub ? labels('원본 사용','Use original') : labels('더빙본 사용','Use dub'),()=>{
      scene.useDub = !scene.useDub; delete scene.start; delete scene.end; invalidateOutput(); void save(); paint();
    },freeze));
    if (scene.ready && scene.dubbed && !MemoDub.off) {
      const tip = (text,key,run) => el('button',{text,'data-tip-key':key,disabled,on:{click:run}});
      actions.append(tip(t('relip.btn'),'tip.relip',()=>relipScene(scene)), tip(t('redub.btn'),'tip.redub',()=>redubScene(scene)));
      if (scene.prevDub) actions.append(tip(t('dub.prev'),'tip.dub.prev',()=>swapDub(scene)));
    }
    if (scene.ready) addPreview(group, scene, disabled);
    return group;
  }

  /* 12-21 대표님 "나도메모에서 숏폼 드라마!! 입 맞춤 다시하기!!!": 이미 만든 영상은 다시 만들지 않고
     [AI 입맞춤 다시] = 지금 더빙 소리 그대로 원본 영상에 입만, [AI 더빙·입맞춤 다시] = 대사·감정 고쳐 목소리부터 (원본 영상 다시 쓰기 길) */
  async function relipScene(scene) {
    if (!sceneFree(scene) || !scene.ready || !scene.dubbed || scene.request) return;
    if (!prefs.token) return loginFail({code:'no_auth'});
    const key=state.key, draft=state.draft, token=prefs.token, label=labels('장면 ','Scene ')+(draft.scenes.indexOf(scene)+1);
    const valid = () => active() && state.draft===draft && token===prefs.token && draft.scenes.includes(scene);
    const original=await kv.get(clipKey(key,scene)), dub=await kv.get(clipKey(key,scene)+':dub');
    if (!original) return say(label+' · '+t('relip.noSrc'));
    if (!dub) return say(label+' · '+t('relip.noDub'));
    if (!sceneFree(scene)) return;
    work.set(scene,{phase:labels('입 맞춤 준비 중','Preparing sync'),running:true}); paint(); // 이 장면만 잠금 (다른 장면 버튼은 그대로)
    try {
      await MemoDub.relip({
        id:scene.id, making:'relip', makingTitle:[dramaTitle(),label].filter(Boolean).join(' · '), original:new Uint8Array(await original.arrayBuffer()), dub:new Uint8Array(await dub.arrayBuffer()),
        phase:m=>{ if (valid()) { work.set(scene,{phase:m,running:true}); progress(); } },
        store:async bytes=>{
          if (!valid()) throw {code:'account_changed'};
          await keepDub(key,scene);
          await kv.persist(clipKey(key,scene)+':dub',new Blob([bytes],{type:'video/mp4'}));
          scene.dubbed=scene.useDub=true; delete scene.failed; delete scene.failureMessage; delete scene.start; delete scene.end;
          void keepScene(draft,scene,new Blob([bytes],{type:'video/mp4'})); // 입맞춤 다시 끝 → 저장소에도
          invalidateOutput(); await kv.persist(key,draft);
        }
      }, m=>say(label+' · '+m), valid);
    } finally { work.delete(scene); if (active()) paint(); }
  }
  /* 12-22 대표님 "뭐하고 있는지 안뜨는데??": 다시 하기가 비용 확인 창을 띄우기 전까지(가격·시트 읽기) 아무 표시가 없었고,
     끝나거나 실패한 한 줄은 맨 위 줄에서 바로 지워졌다 → 누르자마자 '비용 확인 중'을 띄우고 마지막 결과를 남김 + 한 줄 알림 */
  function redoResult(scene,label) {
    if (!state.draft?.scenes.includes(scene)) return;
    if (scene.failed) rlFail({ code: scene.failed, message: scene.failureMessage }); // 12-28 실패는 나도보드처럼 가운데 창(작은 알림 X)
    else if (scene.dubbed && !stale(scene) && !scene.queued) toast(t('redo.done',{s:label}));
  }
  // 플레이어 아래 버튼(12-22): 쓸 수 없으면 까닭 한 줄(크레딧 안 씀). 빈 글이면 쓸 수 있음
  async function redoWhy(scene, kind) {
    if (!scene) return t('relip.why.notReady');
    if (locked(scene)) return t('relip.why.sceneBusy'); // 이 장면만 도는 중
    if (!idle()) return t('relip.why.busy');
    if (kind==='drop') return scene.ready ? '' : t('dr.drop.none');
    if (scene.request) return t('relip.why.pending');
    if (!scene.ready) return t('relip.why.notReady');
    if (inputChanged(state.draft)) return t('redo.inputChanged'); // 예전엔 눌러도 runScenes 가 말없이 돌아감
    if (kind!=='relip' && visualChanged(scene)) return t('redo.visual');
    if (kind==='relip' && !scene.dubbed) return t('relip.why.noDub');
    if (!(await kv.get(clipKey(state.key,scene)))) return t('relip.noSrc');
    if (kind==='relip' && !(await kv.get(clipKey(state.key,scene)+':dub'))) return t('relip.noDub');
    return '';
  }
  async function redubScene(scene) {
    if (!sceneFree(scene) || !scene.ready || scene.request) return;
    const key=state.key, label=labels('장면 ','Scene ')+(state.draft.scenes.indexOf(scene)+1);
    if (!(await kv.get(clipKey(key,scene)))) return say(label+' · '+t('relip.noSrc'));
    const line=el('textarea',{rows:3,maxlength:800}); line.value=scene.fields.line || '';
    const emo=el('select',{},...['','happy','sad','angry','fearful','disgusted','surprised','neutral'].map(k=>el('option',{value:k,text:t('redub.emo.'+k)})));
    emo.value=scene.emotion || '';
    const r=await dialog({title:t('redub.t'),why:t('redub.w'),extra:el('div',{class:'dub-panel'},el('label',{},t('reels.f.line'),line),el('label',{},t('redub.emo'),emo)),
      buttons:[{key:'dlg.cancel',tip:'tip.cancel'},{key:'redub.next',tip:'tip.redub.next',value:'go'}]});
    if (r!=='go' || !sceneFree(scene) || state.key!==key) return;
    const old=scene.fields.line;
    scene.fields.line=line.value;
    if (visualChanged(scene)) { scene.fields.line=old; return say(label+' · '+t('redub.speaker')); } // 말하는 사람이 바뀌면 영상부터 다시 → 이 길에서는 하지 않음
    if (emo.value) scene.emotion=emo.value; else delete scene.emotion;
    edited(scene); scene.reuseOriginal=true; await save(); paint();
    if (!reuseClip(scene)) return say(label+' · '+t('redub.speaker'));
    const id='dub:'+prefs.token+':'+scene.id, title=[dramaTitle(),label].filter(Boolean).join(' · ');
    window.memoMaking?.(id,{kind:'redub',title,step:t('redo.check')});
    try { await runScenes([scene],false,'redub'); }
    finally { const v=window.memoMakingGet?.(id); if (v && !v.end) window.memoMaking?.(id,null); } // 확인 창에서 그만두면 거둠, 결과 한 줄은 남김
    redoResult(scene,label);
  }
  async function swapDub(scene) {
    if (!sceneFree(scene) || !scene.prevDub) return;
    const k=clipKey(state.key,scene), a=await kv.get(k+':dub'), b=await kv.get(k+':dub0');
    if (!a || !b) return;
    await kv.persist(k+':dub',b); await kv.persist(k+':dub0',a);
    scene.useDub=true; delete scene.start; delete scene.end; invalidateOutput(); await save(); paint();
  }

  async function addPreview(group, scene, disabled) {
    const clip = await kv.get(activeClip(state.key, scene));
    if (!group.isConnected || !clip) return;
    const url = URL.createObjectURL(clip);
    state.urls.push(url);
    const video = el('video', { class: 'dr-player', src: url, controls: true, playsinline: true, preload: 'metadata' });
    const start = el('input', { type: 'number', step: '.1', min: 0, value: scene.start || 0, disabled });
    const end = el('input', { type: 'number', step: '.1', min: '.1', value: scene.end ?? '', disabled });
    video.addEventListener('loadedmetadata', () => { if (end.value === '') end.value = video.duration.toFixed(1); });
    const setTrim = () => {
      const a = trimValue(start.value, 0), b = trimValue(end.value, video.duration);
      if (b - a < 0.1 || !Number.isFinite(video.duration) || b > video.duration + 0.05) {
        say(labels('영상 안에서 시작과 끝을 0.1초 이상 떨어뜨려 정해 주세요.', 'Set a range at least 0.1 seconds long inside the clip.'));
        start.value = scene.start || 0; end.value = scene.end ?? video.duration.toFixed(1); return;
      }
      scene.start = a; scene.end = b; invalidateOutput(); void save(); say('');
    };
    start.onchange = end.onchange = setTrim;
    video.addEventListener('play', () => { if (video.currentTime < (scene.start || 0) || video.currentTime >= (scene.end ?? Infinity)) video.currentTime = scene.start || 0; });
    video.addEventListener('timeupdate', () => { if (video.currentTime >= (scene.end ?? Infinity)) video.pause(); });
    group.append(video, el('div', { class: 'dr-trim' }, el('label', {}, labels('쓸 구간 시작(초)', 'Trim start (sec)'), start), el('label', {}, labels('쓸 구간 끝(초)', 'Trim end (sec)'), end)));
  }

  async function confirm(why, key='dlg.ok') {
    return (await dialog({ title: t('dr.title'), why, buttons: [{ key: 'dlg.cancel' }, { key, value: 'go' }] })) === 'go';
  }
  const dramaTitle = () => String(state.draft?.idea || '').replace(/\s+/g, ' ').trim().slice(0, 30);
  async function busy(message, run, onError) {
    if (state.busy || !active()) return;
    if (!prefs.token) return loginFail({ code: 'no_auth' });
    state.busy = true; say(message); paint();
    window.memoMaking?.('drama:busy', { kind: 'drama', title: dramaTitle(), step: message }); // 맨 위 '만드는 중' 줄 (12-22)
    try { await run(); }
    catch (e) { say(''); await onError(e); }
    finally { state.busy = false; window.memoMaking?.('drama:busy', null); paint(); }
  }

  $id('b-rl-single').onclick = () => selectMode(false);
  $id('b-rl-drama').onclick = () => selectMode(true);
  $id('b-syn-drama').onclick = async () => {
    const text = $id('syn-text').value.trim().slice(0, 2000);
    openReels(); await selectMode(true);
    if (text && active() && state.mode && !state.busy && !state.draft.scenes.some(locked)) {
      $id('dr-idea').value = text; $id('dr-idea').dispatchEvent(new Event('input', {bubbles:true})); fitDrama();
    }
  };
  /* 12-22 대표님 "드라마 만들기 밑에 릴스 만들기 버튼도 넣자": 숏드라마 버튼과 같은 방식으로 메모 글을 일반 릴스로(행동 칸, 바꾸기 전 글은 이전 대본 목록에) */
  $id('b-syn-reel').onclick = async () => {
    const text = $id('syn-text').value.trim().slice(0, 2000);
    openReels(); await selectMode(false);
    if (text && typeof window.memoReelFromMemo === 'function') window.memoReelFromMemo(text);
  };
  $id('dr-idea').oninput = e => { if (!active()) return; state.draft.idea = e.target.value; void save(); render(); };
  $id('dr-count').onchange = e => { if (!active()) return; state.draft.count = countValue(e.target.value); e.target.value = state.draft.count; void save(); render(); };
  $id('b-dr-cast').onclick = () => pickCast();
  /* 12-22 대표님 "차라리 들어간 시트 꾹 눌러서 바꾸기 버튼 뜨는 건 어때??": 시트를 꾹(오른쪽 클릭) → [바꾸기] → 시트 목록에서 하나 → 그 인물만 새 시트로.
     장면 글(장소·인물·상황·행동·카메라·분위기·대사)의 예전 이름도 새 이름으로(renameText). 그 인물이 나오는 장면은 시트가 바뀌어 '수정됨'(예전 영상·대표 장면을 다시 쓰지 않음),
     안 나오는 장면 영상은 그대로. 바꾸기 전 대본은 이전 대본 목록에. 영상은 지우지 않음. 크레딧 없음 */
  /* 12-22 대표님 "어디 이름을 눌러야 바꾸기가 뜨지?? 이름 중 하나는 카드로 만들어야 되지 않겠어??": 꾹 누르기가 접힌 드라마 설정의 시트 줄에만 있어 안 보였다.
     → 설정·장면 안 모두 카드(작은 시트 그림·이름·장면에서는 체크) + 오른쪽에 보이는 [바꾸기]. 꾹 누르기도 그대로. 장면 안에서 바꿔도 작품 전체에서 바뀜 */
  const thumbs = new Map(); let sheetsP = null;
  /* 12-22 대표님 "시트넣기 했는데 입력칸이 안 채워 진다": 드라마 장면의 [시트 넣기]·체크·[바꾸기]는 scene.cast(보낼 시트)만 바꾸고 등장인물 칸(fields.who)은 한 번도 건드리지 않았다
     (등장인물 칸은 Claude가 대본을 쓸 때만 채워짐). → 시트가 장면에 들어가면 그 인물 이름(시트 제목 괄호 앞)을 칸에 더하고, 빠지면 그 이름만 뺌. 사람이 적은 다른 이름은 그대로 */
  const personOf = c => String(c?.who || '').trim() || String(c?.tag || '').replace(/\s*[(（].*$/, '').trim();
  const whoParts = v => String(v || '').split(/\s*[,，、]\s*/).map(x => x.trim()).filter(Boolean);
  const samePerson = (part, name) => part === name || part.replace(/\s*[(（].*$/, '').trim() === name;
  function whoAdd(scene, c) {
    const name = personOf(c); if (!name) return false;
    const parts = whoParts(scene.fields.who);
    if (parts.some(p => samePerson(p, name))) return false;
    scene.fields.who = [...parts, name].join(', '); return true;
  }
  function whoDrop(scene, c) {
    const name = personOf(c); if (!name) return false;
    const parts = whoParts(scene.fields.who), keep = parts.filter(p => !samePerson(p, name));
    if (keep.length === parts.length) return false;
    scene.fields.who = keep.join(', '); return true;
  }
  /* 12-22 대표님 "나도리 시트가 안먹힌 영상이 계속 만들어 지는데": 장면에 보낼 시트는 장면의 시트 체크(scene.cast)뿐이라, 체크가 비어 있으면
     대본(등장인물·상황·행동·대사)에 '나도리'가 적혀 있어도 시트 없이 영상을 요청했다(sceneRefs 는 '이름(시트 제목)' 글자만 확인, 아래 회색 줄만 띄움).
     → 만들기 전에 대본에 이름(성 뺀 이름 포함)이 나오는 연결 인물은 장면 시트에 함께 넣는다(철칙 10-1). 같은 인물 시트가 이미 있으면 그대로 */
  const NAMED = ['who', 'situation', 'act', 'line'];
  function mentions(scene, c) {
    const name = personOf(c), text = NAMED.map(k => scene.fields[k] || '').join('\n');
    return !!name && (text.includes(c.tag) || renameText(text, [[name, '\uE000']]) !== text);
  }
  async function attachNamed(list) {
    const draft = state.draft, notes = [];
    for (const s of list) {
      const have = new Set(s.cast.map(id => personOf(draft.cast.find(x => x.sid === id))).filter(Boolean)), add = [];
      for (const c of draft.cast) if (!s.cast.includes(c.sid) && !have.has(personOf(c)) && mentions(s, c)) { have.add(personOf(c)); add.push(c); }
      if (!add.length) continue;
      const label = labels('장면 ', 'Scene ') + (draft.scenes.indexOf(s) + 1);
      if (s.cast.length + add.length > REELS.maxSheets) { say(label + ' · ' + labels('대본에 나온 인물이 보낼 수 있는 시트 수보다 많아요. 장면의 시트 체크를 확인해 주세요 · ', 'More characters are named than sheets allowed. Check this scene’s sheets · ') + add.map(personOf).join(', ')); return false; }
      s.cast = [...s.cast, ...add.map(c => c.sid)]; delete s.reuseOriginal;
      notes.push(label + ' · ' + add.map(personOf).join(', '));
    }
    /* 12-22 대표님 "시트 들어 간거 확인하고 만들었는데 나중에 보니까 시트 빠져 있다": 대본 AI가 장면의 인물 번호(cast)를 비워 주고 대본에도 이름이 없으면
       (예: '한 여성이…') 그 장면은 시트 체크가 비어 시트 없이 영상을 요청했다 → 철칙 10-1(시트 무조건 첨부): 체크가 빈 장면에는 이 드라마에 고른 시트를 모두 넣음 */
    for (const s of list) {
      if (s.cast.length || !draft.cast.length) continue;
      const seen = new Set(), all = [];
      for (const c of draft.cast) { const p = personOf(c) || c.sid; if (!seen.has(p)) { seen.add(p); all.push(c); } }
      const label = labels('장면 ', 'Scene ') + (draft.scenes.indexOf(s) + 1);
      if (all.length > REELS.maxSheets) { void dialog({ title: t('sheet.missT'), why: t('sheet.tooMany', { s: label, n: REELS.maxSheets }), bad: true }); say(label + ' · ' + t('sheet.missT')); return false; }
      s.cast = all.map(c => c.sid); delete s.reuseOriginal;
      notes.push(label + ' · ' + all.map(personOf).join(', '));
    }
    if (notes.length) { invalidateOutput(); await save(); paint(); toast(labels('대본에 나온 인물의 시트를 함께 보내요 · ', 'Also sending sheets for named characters · ') + notes.join(' / ')); }
    return true;
  }
  function thumb(c) {
    const img = el('img', { class: 'dr-thumb', alt: '' });
    const put = () => { const u = thumbs.get(c.sid); if (u) img.src = u; return !!u; };
    if (!put()) {
      sheetsP ??= rlSheetList().catch(() => { sheetsP = null; return []; });
      sheetsP.then(async list => {
        if (thumbs.has(c.sid)) return put();
        const x = list.find(r => r.sid === c.sid); if (!x) return;
        const bs = await rlBytes(x);
        thumbs.set(c.sid, URL.createObjectURL(new Blob([bs], { type: x.type || 'image/jpeg' }))); put();
      }).catch(() => { });
    }
    return img;
  }
  function castCard(c, side, freeze, inScene) {
    const swap = button(t('dr.swap'), () => swapCast(c), freeze, 'ghost dr-card-swap');
    swap.dataset.tipKey = 'tip.drSwap';
    const body = inScene ? el('label', { class: 'dr-card-main' }, side, thumb(c), el('span', { class: 'dr-card-name', text: c.tag }))
      : el('span', { class: 'dr-card-main' }, thumb(c), el('span', { class: 'dr-card-name', text: c.tag }));
    if (!inScene) side.dataset.tipKey = 'tip.drCastDel';
    const card = el('div', { class: 'dr-card', 'data-tip-key': 'tip.drCastChip' }, body, swap, inScene ? null : side);
    if (typeof window.myHold === 'function') window.myHold(card, () => { if (!swap.disabled) void swapCast(c); });
    return card;
  }
  async function swapCast(c) {
    if (!available() || state.busy) return;
    const draft = state.draft, key = state.key, token = prefs.token;
    const busyWith = () => draft.scenes.some(s => (locked(s) || s.request) && s.cast.includes(c.sid));
    if (busyWith()) return say(labels('이 시트를 사용한 이전 영상 요청을 먼저 확인해 주세요.', 'Resume the previous video request for this sheet first.'));
    const r = await dialog({ title: c.tag, why: t('dr.swap.all', { from: String(c.who || '').trim() || c.tag }) + '\n' + t('dr.swap.why'), buttons: [{ key: 'dlg.cancel', tip: 'tip.cancel' }, { key: 'dr.swap', tip: 'tip.drSwap', value: 'swap' }] });
    if (r !== 'swap' || !available() || draft !== state.draft) return;
    const picked = await rlPickSheets($id('b-dr-cast'), REELS.maxSheets - 1, REELS.maxSheets, false, true);
    if (!picked || !active() || draft !== state.draft || token !== prefs.token || state.busy || busyWith() || !draft.cast.some(x => x.sid === c.sid)) return;
    const n = picked.find(x => memoDramaSheet(x) && !draft.cast.some(y => y.sid === x.sid));
    if (!n) return say(t('dr.swap.same'));
    if (draft.cast.some(y => y.sid !== c.sid && y.tag === n.tag)) return say(labels('같은 이름의 시트가 있어요. 먼저 기존 시트를 빼고 다시 선택해 주세요.', 'A sheet has the same name. Remove the old one before selecting its replacement.'));
    await histPush(key, draft); // 바꾸기 전 대본은 이전 대본 목록에
    if (!active() || draft !== state.draft) return;
    const nc = rlPin(n), from = String(c.who || '').trim(), to = String(nc.who || '').trim(), pairs = from && to && from !== to ? [[from, to]] : [];
    draft.cast = draft.cast.map(x => x.sid === c.sid ? nc : x);
    for (const s of draft.scenes) {
      let changed = false;
      if (s.cast.includes(c.sid)) { s.cast = s.cast.map(id => id === c.sid ? nc.sid : id); changed = true; }
      if (pairs.length) for (const k of fields) if (s.fields[k]) { const v = renameText(s.fields[k], pairs); if (v !== s.fields[k]) { s.fields[k] = v; changed = true; } }
      if (s.cast.includes(nc.sid) && whoAdd(s, nc)) changed = true; // 등장인물 칸에 새 이름이 없으면 더함
      if (changed) edited(s);
    }
    await save(); paint();
    say(t('dr.swap.done', { from: c.tag, to: nc.tag }) + (pairs.length ? ' · ' + from + ' → ' + to : ''));
  }
  async function pickCast(scene) {
    const draft = state.draft, token = prefs.token, cast = draft.cast;
    if (cast.length >= REELS.maxSheets) return say(labels('캐릭터는 최대 3명까지 연결할 수 있어요.', 'Choose up to three characters.'));
    const picked = await rlPickSheets($id('b-dr-cast'), cast.length, REELS.maxSheets, false, true);
    if (!picked || !active() || draft !== state.draft || token !== prefs.token) return;
    const newCast = picked.filter(x => memoDramaSheet(x) && !cast.some(c => c.sid === x.sid));
    if (new Set([...cast, ...newCast].map(r=>r.tag)).size !== cast.length + newCast.length)
      return say(labels('같은 이름의 시트가 있어요. 먼저 기존 시트를 빼고 다시 선택해 주세요.', 'A sheet has the same name. Remove the old one before selecting its replacement.'));
    if (scene && (!draft.scenes.includes(scene) || locked(scene) || scene.request || state.busy)) return;
    state.draft.cast = [...cast, ...newCast.map(rlPin)].slice(0, REELS.maxSheets);
    if (scene) { scene.cast = state.draft.cast.map(c=>c.sid); for (const c of state.draft.cast) whoAdd(scene, c); edited(scene); }
    await save(); paint();
  };
  $id('b-dr-idea').onclick = () => busy(labels('Claude가 아이디어를 쓰는 중…', 'Claude is suggesting an idea…'), async () => {
    const draft=state.draft, token=prefs.token;
    if (!await confirm(labels('아이디어 추천에 글 AI 크레딧을 사용해요.', 'An idea suggestion uses text AI credits.'),'ri.ask') ||
        !active() || draft!==state.draft || token!==prefs.token) return say('');
    const { cast, suggestions } = state.draft;
    const input = JSON.stringify({ language: prefs.lang === 'en' ? 'English' : 'Korean', characters: cast.map(x => x.who), previous: suggestions.slice(-5) });
    const answer = await aiCall('POST', '/v1/ai/text', { requestId: rlRid(), task: 'memo-drama-idea', input, maxTokens: 300 });
    if (!active() || draft!==state.draft || token!==prefs.token) return;
    state.draft.suggestions = [...suggestions.slice(-4), answer.text.trim().slice(0, 500)];
    await save(); say('');
  }, e => rlFail(e, 'text'));
  /* 12-22 대표님 "추천 장면 버리기가 없다": 추천 아이디어 칸만 닫음. 적은 시놉시스는 그대로, 6초 되돌리기 */
  $id('b-dr-drop').onclick = () => {
    const latest = state.draft?.suggestions.at(-1), draft = state.draft; if (!latest) return;
    state.dropped = latest; paint();
    window.undoBar?.(t('ri.dropped'), 'tip.riUndo', () => { if (state.draft === draft && state.dropped === latest) { state.dropped = null; paint(); } });
  };
  $id('b-dr-accept').onclick = async () => {
    const idea = state.draft.suggestions.at(-1);
    if (!idea) return;
    $id('dr-idea').value = state.draft.idea = idea;
    await save(); paint(); $id('dr-idea').focus();
  };
  $id('b-dr-write').onclick = () => writeScript(false);
  async function writeScript(sample, auto=false) { // auto: [끝까지 AI로 만들기] 안에서 (확인 창은 이미 한 번 띄움) → 쓴 대본을 돌려줌
    if (!available()) return;
    const draft = state.draft, token = prefs.token, key = state.key;
    const { idea, cast, scenes } = draft;
    const inputState = inputOf(draft), server = apiOf();
    let written;
    const currentDraft = () => active() && state.draft === draft && draft.scenes === scenes && prefs.token === token &&
      apiOf() === server && !inputChanged(draft, inputState) && draft.cast === cast;
    if (!idea.trim()) { say(labels('아이디어를 쓰거나 제안을 골라 주세요.', 'Write an idea or accept a suggestion.')); $id('dr-idea').focus(); return; }
    const warning = scenes.length ? labels('현재 대본과 영상은 이전 버전으로 보관해요. ', 'The current script and clips will be kept as the previous version. ') : '';
    const detail=sample ? labels(' 대표 장면 영상은 별도 비용 확인 후 만들어요.', ' The sample video requires a separate cost confirmation.') : '';
    if (!auto && !(await confirm(warning + labels('Claude가 대본을 쓰고 글 AI 크레딧을 사용해요.', 'Claude will write the script and use text AI credits.') + detail,'dr.write'))) return;
    if (!available() || !currentDraft()) return;
    await busy(labels('Claude가 대본을 쓰는 중…', 'Claude is writing the script…'), async () => {
      if (!currentDraft()) return;
      const sceneCount = inputState.count;
      const input = JSON.stringify({ idea, cast: cast.map(({ who, tag }, i) => ({ number: i + 1, who, sheet: tag })) });
      const answer = await aiCall('POST', '/v1/ai/text', { requestId: rlRid(), task: 'memo-drama', input, sceneCount, maxTokens: 450 + 190 * sceneCount });
      if (!currentDraft()) return;
      const parsed = JSON.parse(answer.text);
      if (!Array.isArray(parsed) || parsed.length !== sceneCount || parsed.some(s => !s ||
          fields.some(k => s[k] != null && (typeof s[k] !== 'string' || s[k].length > 800)) ||
          !['place','act','cam'].every(k => s[k]?.trim()))) {
        return say(labels('장면 수 또는 필수 내용이 맞지 않아 이전 대본을 유지했어요. 영상은 만들지 않았어요.', 'Scene count or required fields do not match. Your previous script was kept. No video was generated.'));
      }
      if (parsed.some(s => !Array.isArray(s.cast) || s.cast.length>REELS.maxSheets || s.cast.some(n => !Number.isInteger(n) || !cast[n-1]))) {
        return say(labels('대본의 인물 번호가 연결된 시트와 달라 기존 장면을 유지했어요.', 'A cast number did not match the linked sheets. Your scenes were kept.'));
      }
      const next = parsed.map(({ cast: slots, ...sceneFields }) => ({ id: rlRid(), fields: rlSceneFields(sceneFields), art: $id('rl-art').value, cast: [...new Set(slots.map(n => cast[n - 1].sid))], seconds: 6 }));
      const replacement = {...draft, input:inputState, scenes:next, leadId:next[recommend(next)].id, outputId:next[0].id, cap:draft.cap || MemoFx.fresh()}; // cap: 자막 모양(01-01). 새 대본은 마지막에 고른 것에서 시작
      if (scenes.length) await histPush(key, draft); // 지금 대본은 이전 대본 목록으로 (저절로 지우지 않음)
      // Keep the old clips until the complete replacement has been committed locally.
      if (!currentDraft()) return;
      await kv.persist(key, replacement);
      if (!currentDraft()) return;
      state.output=null; state.draft = written = replacement;
      if (!auto) say(labels('장면별 대본과 캐릭터를 확인한 뒤 영상을 만들어 주세요.', 'Review each scene and its characters before generating video.'));
    }, e => { if (auto) state.autoErr = true; return rlFail(e, 'text'); });
    if (sample && written && written === state.draft && available() && token === prefs.token && apiOf() === server) {
      await makeSample(leadIndex());
    }
    return written;
  }

  // One confirmed batch may join another while its videos are running.
  const work = new Map();
  const inputOf = draft => ({idea:draft.idea.trim(),count:countValue(draft.count)});
  const snapshot = draft => ({...draft,...draft.input,previous:undefined});
  const inputChanged = (draft, base=draft.input) => !!base && (draft.idea.trim() !== base.idea || countValue(draft.count) !== base.count);
  const version = (s, draft = state.draft) => ({
    visual: JSON.stringify([s.art,s.seconds,s.cast,MemoDub.dialogue(s.fields.line).speaker,...fields.filter(k=>k!=='line').map(k=>s.fields[k]?.trim() || ''),...mkVer(s, draft)]), // 12-27 메이크업이 걸린 장면만 판에 더함(예전 영상은 그대로)
    line: s.fields.line?.trim() || ''
  });
  const visualChanged = s => !!s.rendered && s.rendered.visual !== version(s).visual;
  const stale = s => !!s.ready && !!s.rendered && (visualChanged(s) || s.rendered.line !== version(s).line);
  const reuseClip = s => !!s.ready && !s.request && !visualChanged(s) && (s.reuseOriginal ?? (!s.dubbed || stale(s))) && !!MemoDub.dialogue(s.fields.line).text;
  const needsWork = s => !s.ready || stale(s) || !!s.queued || !!s.failed || !!s.request || (!s.dubbed && !!MemoDub.dialogue(s.fields.line).text);
  const locked = scene => !!scene.pending || work.has(scene);
  const available = () => active() && state.mode && !!state.draft && !state.busy && !state.draft.scenes.some(locked); // 드라마 전체를 바꾸는 일(대본 쓰기·이어 붙이기·이전 대본)
  /* 12-22 대표님 "ai 돌아갈 때 다른 작업 버튼 안 살아 난다": 한 장면만 도는데도 available()(어느 장면이든 돌면 false)로 모든 장면의 [AI 입맞춤 다시]·[AI 더빙·입맞춤 다시]·
     [영상 버리기]·대표 고르기·남은 장면 만들기를 막았고, [AI 입맞춤 다시]는 끝날 때까지 state.busy(드라마 전체)를 잡았다 → 장면 단위: 도는 장면만 막음 */
  const idle = () => active() && state.mode && !!state.draft && !state.busy;
  const sceneFree = s => idle() && !!s && state.draft.scenes.includes(s) && !locked(s);
  function recommend(scenes) {
    const speaker = s => MemoDub.parse(s.fields.line).text; // 대표 장면 고르기는 대사 원문으로 (더빙을 빼도 같은 장면)
    const i = scenes.findIndex(s=>s.cast.length===1 && speaker(s));
    return i>=0 ? i : Math.max(0, scenes.findIndex(speaker));
  }
  function leadIndex() {
    const {scenes,leadId} = state.draft, i = scenes.findIndex(s=>s.id===leadId);
    return i>=0 ? i : recommend(scenes);
  }
  function edited(scene) {
    delete scene.reuseOriginal;
    const i = state.draft.scenes.indexOf(scene);
    const box = $id('dr-scenes').children[i]?.querySelector('.dr-reuse');
    if (box) { box.disabled=visualChanged(scene); box.checked=reuseClip(scene); }
    invalidateOutput(); void save(); progress();
  }
  function render() {
    if (!active() || !state.mode || !state.draft) return;
    const {draft,busy} = state, {scenes} = draft, lead=leadIndex(), changed=!!scenes.length && inputChanged(draft);
    // 12-22 장면 단위 잠금: freeze 는 드라마 전체 일(비용 확인·대본 쓰기·이어 붙이기)만, 도는 장면은 running 목록으로 화면이 그 장면만 막음
    const running=scenes.some(locked), freeze=busy, remaining=scenes.filter(s=>needsWork(s)&&!locked(s)).length;
    const ready=!!scenes.length && !scenes.some(needsWork) && !changed && !running;
    const output=ready && !!state.output;
    const phase = changed || !scenes.length ? 'draft' : output ? 'save' :
      needsWork(scenes[lead]) ? 'sample' : 'review';
    $id('b-dr-export').disabled = !ready || freeze;
    $id('b-dr-all').disabled = changed || busy || !scenes.some(s=>needsWork(s)&&!locked(s));
    const ctls=[...(state.ctls || [])], canPause=ctls.some(c=>!c.halted); // 12-22: 만드는 중이면 언제나 [멈추기] (예전엔 대기 장면이 있을 때만)
    const paused=!canPause && (ctls.some(c=>c.halted) || scenes.some(s=>work.get(s)?.pause));
    window.MemoDramaUI?.render({draft,scenes,busy,locked:running,freeze,lead,remaining,ready,output,phase,changed,canPause,paused,hasPrevious:state.histN>0,histN:state.histN||0,
      stale:scenes.flatMap((s,i)=>stale(s)?[i]:[]),running:scenes.flatMap((s,i)=>locked(s)?[i]:[]),steps:scenes.map(s=>locked(s)?labelOf(s):'')});
  }
  const labelOf = scene => {
    if (scene.pending) return labels('영상 생성 중', 'Generating video');
    if (work.has(scene)) return work.get(scene).phase;
    if (scene.queued && !scene.request) return labels('대기 중단 · 다시 시작', 'Queue paused · restart');
    if (scene.failed || scene.request) return labels('다시 시도 가능', 'Retry available');
    if (stale(scene)) return labels('수정됨 · 이전 영상', 'Edited · previous clip');
    return scene.ready ? labels('영상 있음', 'Video ready') : '';
  };
  function progress() {
    if (!state.mode || !active() || !state.draft) return;
    const scenes = state.draft.scenes;
    let queued = 0, running = 0, done = 0, failed = 0;
    scenes.forEach((s,i) => {
      if (s.pending || work.get(s)?.running) running++;
      else if (work.has(s)) queued++;
      else if (s.failed || s.request || s.queued) failed++;
      else if (!needsWork(s)) done++;
      const group = $id('dr-scenes').children[i];
      const h = group?.querySelector('.dr-scene-name') || group?.querySelector('summary');
      const action = group?.querySelector('button.pri');
      if (locked(s) && action) action.textContent = labelOf(s);
      const name = [labels('장면 ', 'Scene ') + (i+1), labelOf(s)].filter(Boolean).join(' · ');
      if (h && h.textContent !== name) h.textContent = name; // 01-02 바뀐 줄만 다시 적음
    });
    $id('dr-progress').hidden = !(running || queued || failed || done);
    const sum = t('ui.623', {n0:done, n1:scenes.length, n2:running, n3:queued, n4:failed});
    if ($id('dr-progress').textContent !== sum) $id('dr-progress').textContent = sum;
    if (state.auto && state.auto === state.key && !state.autoJoin && scenes.length) { // 12-23 [끝까지 AI로 만들기] 진행: 대본 10% · 장면 80%(도는 장면은 반) · 이어 붙이기 10%
      const run = scenes.find(s => work.get(s)?.running);
      autoBar(10 + 80 * (done + running / 2) / scenes.length, t('dr.auto.scenes', { d: done, n: scenes.length }) + (run ? ' · ' + labelOf(run) : ''));
    }
  }
  async function runScenes(scenes, checkScript=false, making='drama', auto=false) { // auto: 처음 창에서 확인함 → 비용 창 없이 (12-23). 돌려줌: ctl (went = 실제로 보냄, halted = 멈춤)
    if (!active()) return;
    if (state.busy) return say(t('relip.why.busy'));
    if (inputChanged(state.draft)) return say(t('redo.inputChanged'));
    if (!prefs.token) return loginFail({code:'no_auth'});
    const key = state.key, draft = state.draft, token = prefs.token;
    scenes = scenes.filter(s=>draft.scenes.includes(s) && !locked(s));
    if (!scenes.length) return;
    if (!(await attachNamed(scenes.filter(s=>!reuseClip(s)))) || !active() || state.draft!==draft || token!==prefs.token) return;
    const checking=checkScript ? draft.scenes.filter(needsWork) : scenes;
    const server=apiOf(), inputs=checking.map(s=>JSON.stringify(version(s)));
    let released = false;
    const valid = () => active() && state.draft === draft && token === prefs.token && server===apiOf() &&
      checking.every((s,i)=>(released && !scenes.includes(s)) || (draft.scenes.includes(s) && inputs[i]===JSON.stringify(version(s))));
    function release() {
      if (!released) { released=true; state.busy=false; }
    }
    /* 12-22 대표님 "메모에 멈추기가 없다": 맨 위 줄 [멈추기]·화면의 [다음 장면부터 멈추기]가 같은 ctl.stop. 멈춘 뒤 [이어서 만들기] = 남은 장면 만들기 */
    const ctl = {auto, onStop:()=>pauseTasks(), resume:()=>{ if (!idle()) return toast(t('stop.openDrama')); return state.auto ? makeAuto(true) : makeRemaining(); }};
    (state.ctls ??= new Set()).add(ctl); // 장면마다 따로 도는 실행이 여럿일 수 있음
    state.busy=true;
    say(labels('영상 제작 비용 확인 중…','Checking production costs…')); paint();
    try {
      const items = [];
      const reuse = reuseClip, at = Date.now(); // at: 이 실행을 시작한 때. 나중에 만든 장면을 늦게 온 예전 영상이 덮지 않게 (01-02)
      const choices = new Map((checking.some(s=>s.cast.length) ? await rlSheetList() : []).filter(memoDramaSheet).map(r=>[r.sid,r])); // 12-22: 원본 다시 쓰기 장면도 시트 목소리를 읽게
      if(!valid()) return;
      for(const s of checking) {
        const label = labels('장면 ','Scene ')+(draft.scenes.indexOf(s)+1);
        const use = reuse(s), art = artOf(s);
        let refs;
        try { refs=use ? [] : sceneRefs(s,draft.cast,choices); }
        catch(e) { return say(label+' · '+e.message); }
        if (new Set(refs.map(x=>x?.who)).size !== refs.length) return say(label+labels(' · 같은 인물의 시트는 하나만 선택하세요.', ' · Choose one sheet per person.'));
        if (!scenes.includes(s)) continue;
        // 12-22 철칙 10-1: 고른 시트가 있는데 이 장면 요청에 시트가 하나도 안 붙으면 보내지 않고 가운데 창
        if (!use && draft.cast.length && !refs.length) { void dialog({title:t('sheet.missT'),why:t('sheet.miss',{s:label}),bad:true}); return say(label+' · '+t('sheet.missT')); }
        const blob = use ? await kv.get(clipKey(key,s)) : null;
        if (use && !blob) return say(label+' · '+t('my.gone'));
        if (!use && ['place','act','cam'].some(k=>!s.fields[k]?.trim()))
          return say(label+' · '+labels('장소·행동·카메라와 시트를 확인하세요.', 'Check place, action, camera and sheets.'));
        const text=fields.filter(k=>s.fields[k]?.trim()).map(k=>t('reels.f.'+k)+': '+(k==='cam' ? campAutoCam(s.fields[k].trim(),['who','place','situation','act'].map(f=>s.fields[f]),new Set(refs.map(r=>r?.who)).size) : s.fields[k].trim())).join('\n') + (use ? '' : (x => x ? '\n' + x : '')(mkLineOf(draft, s))); // 12-27 인물 구성 자동 · 메이크업 줄
        items.push({
          bgInfo:{dramaScene:[dramaTitle(),label].filter(Boolean).join(' · '), // drScene: 앱을 나갔다 와서 받을 때 넣을 장면 (01-02)
            ...(use ? {} : {drScene:{key,id:s.id,at,ver:JSON.stringify(version(s)),sheetH:Object.fromEntries(refs.map(r=>[r.sid,r.h||''])),row:{scene:draft.scenes.indexOf(s)+1,line:s.fields.line||'',cap:draft.cap||null}}})},
          keepOld:async (bytes,kind,assetId)=>{ // 입력이 다른 지난 요청의 다 된 결과: 입 맞춤은 장면의 [이전 더빙]으로 고를 수 있게, 영상은 저장소에
            const blob=new Blob([bytes],{type:'video/mp4'});
            if (kind==='lipsync' && valid()) { await kv.persist(clipKey(key,s)+':dub0',blob); s.prevDub=true; await kv.persist(key,draft); return; }
            return await window.memoMyKeep?.(blob,{id:'dub-'+assetId,kind:'drama',title:[dramaTitle(),label].filter(Boolean).join(' · ')});
          },
          id:s.id, sourceId:use ? s.sourceId || s.id : undefined, legacyRequest:s.request, label, making, makingTitle:[dramaTitle(),label].filter(Boolean).join(' · '), fields:{...s.fields}, refs, text, art,
          needSheet:!use && draft.cast.length>0,
          voiceRefs:s.cast.map(sid=>choices.get(sid)).filter(Boolean), // 12-22 목소리는 지금 클라우드 시트의 '- AI 목소리:' 줄 (원본 다시 쓰기에도) // dubbing.js 가 실제로 붙인 시트를 보내기 전에 다시 확인
          sheetNote:use ? labels('저장한 원본 영상 사용 · 시트 변경은 적용되지 않아요.', 'Existing video · sheet changes do not apply.') : sheetSummary(s,refs.concat(draft.cast)),
          who:s.cast.length===1 ? draft.cast.find(c=>c.sid===s.cast[0])?.who : '',
          seconds:s.seconds, emotion:s.emotion, original:blob && new Uint8Array(await blob.arrayBuffer()),
          ask:n=>sceneAsk(text,n,refs,art),
          paused:()=>!!work.get(s)?.pause,
          phase:message=>{
            if (!valid()) return;
            work.set(s,{phase:message,running:true}); progress(); render();
          },
          failed:async (message,code)=>{
            if(!valid()) return;
            s.failed=code || 'ai_failed'; s.failureMessage=message;
            await kv.persist(key,draft);
          },
          store:async (bytes,dubbed,id)=>{
            if (!valid()) throw {code:'account_changed'};
            if (dubbed) await keepDub(key,s);
            await kv.persist(clipKey(key,s)+(dubbed?':dub':''),new Blob([bytes],{type:'video/mp4'}));
            if (!valid()) throw {code:'account_changed'};
            s.ready=true; s.dubbed=s.useDub=dubbed; s.rendered=version(s); s.madeAt=at;
            if (!use) s.sheetH=Object.fromEntries(refs.map(r=>[r.sid,r.h||''])); // 12-22: 만들 때 쓴 시트 판 (클라우드 시트가 새 판이면 장면에 '시트 새 판')
            if (!dubbed) {
              s.sourceId=id;
              delete s.request;
              await dropDubs(key,s);
            }
            delete s.reuseOriginal;
            delete s.failed; delete s.failureMessage; delete s.start; delete s.end;
            if (dubbed || !MemoDub.dialogue(s.fields.line).text) delete s.queued;
            invalidateOutput(); await kv.persist(key,draft);
            paint();
            if (dubbed || !MemoDub.dialogue(s.fields.line).text) return keepScene(draft,s,new Blob([bytes],{type:'video/mp4'}),id); // 장면이 끝남 → 저장소에도. false면 dubbing.js가 대기표를 남겨 다시 받음 (01-02)
          }
        });
      }
      if (!valid()) return;
      say('');
      await MemoDub.run(items,say,valid,async ()=>{
        if (!valid()) throw {code:'account_changed'};
        for (const scene of scenes) {
          scene.queued=true; delete scene.failed; delete scene.failureMessage;
          work.set(scene,{running:false,phase:labels('대기 중','Queued')});
        }
        await kv.persist(key,draft);
        ctl.went = true; release(); paint();
      },ctl);
    } catch(e) { if(valid()) say(e.message || e.code || 'network'); }
    finally {
      state.ctls?.delete(ctl); render();
      for(const s of scenes) work.delete(s);
      release(); if(active()) paint();
    }
    return ctl;
  }

  window.memoDramaFinished = async (job, bytes) => {
    const { key, id } = job.info.drama;
    const draft = state.key === key ? state.draft : await kv.get(key);
    const scene = draft?.scenes.find(x => x.id === id && x.pending === job.jobId);
    if (!scene) return;
    if (bytes) {
      await kv.put(clipKey(key, scene), new Blob([bytes], { type: 'video/mp4' }));
      if (!(await kv.get(clipKey(key, scene)))) throw new Error('Could not save the scene');
      scene.ready = true; scene.dubbed = scene.useDub = false; scene.sourceId = job.jobId; scene.rendered=version(scene); scene.madeAt = Date.now();
      if (!MemoDub.dialogue(scene.fields.line).text) void keepScene(draft, scene, new Blob([bytes], { type: 'video/mp4' }));
      await dropDubs(key,scene); delete scene.failed; delete scene.failureMessage;
      delete scene.start; delete scene.end;
      if (state.key === key) invalidateOutput();
      else await kv.del(outputKey(key,draft));
    }
    if (!bytes) scene.failed = 'video';
    delete scene.queued;
    delete scene.pending;
    await kv.set(key, draft);
    if (state.key === key) paint();
    if (state.auto === key && state.key === key) void autoFinish(draft, key, prefs.token); // 12-23 서버에서 늦게 끝난 장면까지 받으면 이어 붙이기
  };
  /* 01-02 대표님 "됐다는데 영상 없음": 화면 밖에서 다 된 장면(index.html bgFinishDub)을 그 장면에 넣음.
     그사이 글을 고쳤거나, 지금 만드는 중이거나, 더 나중에 만든 영상이 이미 있으면 영상도 더빙도 건드리지 않음(false, 영상은 저장소에 있음) */
  window.memoDramaTake = async (d, blob, asset) => {
    const find = draft => draft?.scenes?.find(x => x.id === d.id), has = draft => { const s = find(draft); return !!s?.ready && s.sourceId === asset; };
    const free = draft => { const s = find(draft); return s && !has(draft) && !locked(s) && !((s.madeAt || 0) > d.at) ? s : null; }; // 지금 만드는 중이거나 더 나중에 만든 장면이 아님
    const fit = draft => { const s = free(draft); return s && JSON.stringify(version(s, draft)) === d.ver ? s : null; };
    const fill = s => {
      Object.assign(s, { ready: true, dubbed: false, useDub: false, sourceId: asset, sheetH: d.sheetH, rendered: JSON.parse(d.ver), madeAt: d.at });
      for (const k of ['request', 'reuseOriginal', 'failed', 'failureMessage', 'start', 'end', 'prevDub']) delete s[k];
      if (!MemoDub.dialogue(s.fields.line).text) delete s.queued;
    };
    let there = false, next = null; // 폰에 적힌 초안과 열어 둔 화면의 초안이 모두 맞을 때만. 화면 것은 폰에 다 적힌 뒤에 고침
    const put = await kv.putScene(d.key, clipKey(d.key, { id: d.id }), blob, disk => {
      if (there = has(disk)) return null;
      const s = fit(disk); if (!s || (state.key === d.key && !fit(state.draft))) return null;
      fill(s); return next = disk;
    });
    if (!put && !there) return false;
    state.took = (state.took || 0) + 1; // 여는 중이던 화면(load)은 다시 읽음
    if (state.key !== d.key) { if (put) await kv.del(outputKey(d.key, next)); return true; }
    const s = put ? free(state.draft) : fit(state.draft); // 적는 사이 새로 만들기 시작했거나 더 나중 것이 들어왔으면 화면은 그대로
    if (!s) return true;
    fill(s); invalidateOutput(); paint();
    await kv.update(d.key, disk => { const x = free(disk); if (!x) return undefined; fill(x); return disk; }); // 화면의 옛 초안이 그 사이 적혔으면 이 장면만 다시 합침. 초안 전체를 쓰지 않아 다른 창에서 고친 장면이 남음
    if (state.auto === d.key) void autoFinish(state.draft, d.key, prefs.token);
    return true;
  };
  window.memoDramaOwns = key => key === draftKey();
  /* 12-22 대표님 "숏드라마 화면에 새로고침 버튼이 없다": 이 화면(릴스 화면 안)은 글을 쓰는 화면이라 당겨서 새로고침이 막혀 있다.
     → [새로고침]은 앱을 다시 읽지 않고 서버에 만드는 중인 작업을 다시 묻고(bgCheck, 다 된 장면은 받아 옴) 시트 목록을 새로 받아 화면만 다시 그린다. 쓰던 글은 그대로 */
  /* 12-26 대표님 결정(총괄24, "숏드라마 대본 새로고침 안된다"): 눌러도 화면이 그대로라 안 되는 것처럼 보였다 → 받은 뒤 '최신으로 받았어요(만드는 중인 장면 N개)' 한 줄,
     서버에 새 판(index.html의 drama.js?v=…)이 올라와 있으면 쓰던 대본을 저장한 뒤 앱을 다시 읽는다. 이 화면에서 기다리는 일이 있으면 끊지 않게 다시 읽지 않고 한 줄로 알림 */
  const myVer = () => (/[?&]v=([\w.-]+)/.exec(document.querySelector('script[src^="drama.js?"]')?.getAttribute('src') || '') || [])[1] || '';
  async function newerVer() {
    try {
      const r = await fetch('index.html?fresh=' + Date.now(), { cache: 'no-store', credentials: 'same-origin' });
      if (!r.ok) return '';
      const v = (/drama\.js\?v=([\w.-]+)/.exec(await r.text()) || [])[1] || '';
      return v && myVer() && v !== myVer() ? v : '';
    } catch { return ''; }
  }
  let refreshing = false;
  $id('du-refresh').onclick = async () => {
    if (refreshing || !state.mode || !active()) return;
    refreshing = true; $id('du-refresh').disabled = true;
    try {
      sheetsP = null; await bgCheck(); paint();
      const n = state.draft ? state.draft.scenes.filter(s => s.pending || locked(s)).length : 0;
      if (!await newerVer()) return toast(t('dr.refreshed', { n }));
      if (state.busy || work.size || (typeof BG !== 'undefined' && BG.live.size)) return toast(t('dr.refreshBusy'));
      if (state.draft && active()) await save();
      toast(t('dr.refreshNew')); setTimeout(() => location.reload(), 600);
    } finally { refreshing = false; $id('du-refresh').disabled = false; }
  };
  $id('b-dr-all').onclick = () => runScenes(state.draft.scenes.filter(x => needsWork(x) && !locked(x)));
  $id('du-all').onclick = () => $id('b-dr-all').click();
  $id('b-dr-add').onclick = async () => {
    state.draft.input ??= inputOf(state.draft);
    const scene = { id: rlRid(), art:$id('rl-art').value, fields: Object.fromEntries(fields.map(key => [key, ''])), cast: [], seconds: 6 };
    state.draft.scenes.push(scene); invalidateOutput(); await save(); paint();
    const editor = $id('dr-scenes').lastElementChild;
    editor.open = true; editor.querySelector('textarea').focus();
  };

  function mediaEvent(video, event, change) {
    return new Promise((resolve, reject) => {
      const finish = error => {
        clearTimeout(timer);
        video.removeEventListener(event, done); video.removeEventListener('error', fail);
        error ? reject(error) : resolve();
      };
      const done = () => finish(), fail = () => finish(new Error('Could not read a scene video'));
      const timer = setTimeout(fail, 10000);
      video.addEventListener(event, done); video.addEventListener('error', fail);
      try { change(); } catch (e) { finish(e); }
    });
  }

  function pauseTasks() {
    if (!active() || !state.mode || !state.draft) return;
    for (const s of state.draft.scenes) {
      const task=work.get(s);
      if (task && !task.running) {
        task.pause=true;
        task.phase=labels('대기 중단 · 다시 시작','Queue paused · restart');
      }
    }
    progress(); render();
  }
  /* 12-29 나도메모 자막·장면 전환(총괄28): 그리기·글꼴·모양·.srt·전환은 memo-fx.js(MemoFx, 릴스와 같이 씀). 여기서는 단추만 잇는다. 크레딧 없음 */
  $id('dr-subs').checked = MemoFx.on();
  $id('dr-subs').onchange = e => { MemoFx.setOn(e.target.checked); const r = document.getElementById('rl-subs'); if (r) r.checked = e.target.checked; };
  function trPaint() { const x = MemoFx.trOf(state.draft?.tr); $id('b-dr-tr').textContent = t('tr.btn', { w: t('tr.' + x.k) }); }
  // [장면 전환]: 이 드라마의 장면 사이 전환(기본 없음 = 예전과 같음). 고르면 다음 이어 붙이기부터
  $id('b-dr-tr').onclick = async () => {
    if (!state.draft || state.busy) return;
    const draft = state.draft, pick = await MemoFx.trPanel(draft.tr);
    if (!pick || state.draft !== draft) return;
    draft.tr = pick; await save(); trPaint();
  };
  // [자막 모양]: 움직임·글꼴·자리와 크기(caption-panel.js). 이 드라마의 모든 장면에 쓰고 draft.cap에 적는다. 미리보기는 대사가 있는 첫 장면의 영상(만든 장면이 없으면 글만)
  $id('b-dr-capstyle').onclick = async () => {
    if (!state.draft || state.busy) return;
    const key = state.key, draft = state.draft, rowsOf = s => MemoFx.rows(s.fields.line), made = draft.scenes.filter(s => s.ready), s0 = made.find(s => rowsOf(s).length) || made[0];
    let blob = null; try { blob = s0 && await kv.get(activeClip(key, s0)); } catch { }
    const rows = blob ? rowsOf(s0) : draft.scenes.map(rowsOf).find(r => r.length)?.slice(0, 1) || [];
    await MemoCap.panel({ ui: { el, t, dialog }, clip: blob ? { blob, start: s0.start || 0, end: s0.end } : null, rows, value: draft.cap || null, note: t('cap.note'),
      change: v => { draft.cap = v; if (state.draft === draft) void save(); else void kv.set(key, draft); } });
  };
  // [자막 파일]: 합본과 같은 장면 영상·자른 구간·그때 고른 전환(검은 화면이면 그만큼 뒤로)으로 시간을 다시 잰다. 켬·끔과 상관없이 대사가 있으면 만든다
  $id('b-dr-srt').onclick = async () => {
    if (!state.output || !state.draft || state.busy) return;
    const key = state.key, draft = state.draft, parts = [];
    try {
      for (const s of draft.scenes) {
        const blob = await kv.get(activeClip(key, s)); if (!blob) throw new Error('Missing clip');
        const { duration } = await MemoFx.probe(blob, 0), start = s.start || 0, dur = Math.min(duration, s.end ?? duration) - start;
        if (!Number.isFinite(dur) || dur <= 0) throw new Error('Invalid trim range');
        parts.push({ rows: MemoFx.rows(s.fields.line), dur });
      }
    } catch { return say(labels('자막 파일을 만들지 못했어요. 장면 이어 붙이기를 다시 해 주세요.', 'Could not make the subtitle file. Join the scenes again.')); }
    if (state.draft !== draft) return;
    if (!parts.some(x => x.rows.length)) return say(labels('자막으로 쓸 대사가 없어요.', 'There is no dialogue to use as subtitles.'));
    const tr = MemoFx.trOf(draft.joinTr);
    MemoFx.saveText(MemoFx.srt(parts, MemoFx.gapLen(tr.k, tr.d)), 'nado-short-drama.srt');
  };

  // ctl (12-22 [멈추기]): ctl.halted 면 다음 장면으로 가지 않고, ctl.stop() 은 지금 장면도 바로 끊음 → Error('stopped')
  // fx (12-29): { tr: { k, d } 장면 전환, style: 자막 모양 } — 없으면 예전처럼 바로 이어 붙임. clips[i].cap: 그 장면 자막 줄(MemoFx.rows)
  async function joinClips(clips, audio, step, ctl, fx = {}) {
    const canvas = el('canvas', { width: 720, height: 1280 });
    const ctx = canvas.getContext('2d');
    const video = el('video', { playsinline: true, preload: 'auto' });
    const outputAudio = audio.createMediaStreamDestination();
    const source = audio.createMediaElementSource(video);
    source.connect(outputAudio);
    const stream = canvas.captureStream(30);
    for (const track of outputAudio.stream.getAudioTracks()) stream.addTrack(track);
    let tape, objectUrl, cleanup;
    try {
      const types = ['video/mp4;codecs=avc1.42001f,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];
      const mimeType = types.find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error('Video recording is unavailable');
      tape = MemoJoin.tape({ stream, ctx, mimeType }); // 01-01 녹화기가 준비된 뒤에 재생을 시작한다(예전에는 켜지는 동안 앞쪽 그림이 비었음). 까닭은 join.js tape
      // 12-22: 숨겨지면 requestAnimationFrame이 멈춰 녹화가 매달렸다 → 숨김 즉시 'hidden'으로 끝냄(재생기는 index.html memoStopAll이 멈춤)
      let left; const gone = new Promise((_, reject) => { left = () => { if (document.hidden) reject(new Error('hidden')); }; if (ctl) ctl.stop = () => reject(new Error('stopped')); document.addEventListener('visibilitychange', left); addEventListener('pagehide', left); });
      gone.catch(() => {}); cleanup = () => { document.removeEventListener('visibilitychange', left); removeEventListener('pagehide', left); };
      if (document.hidden) throw new Error('hidden');
      const tr = MemoFx.trOf(fx.tr), st = fx.style || MemoFx.style();
      const snap = el('canvas', { width: 720, height: 1280 }), sctx = snap.getContext('2d'); let hasSnap = false; // 앞 장면 마지막 그림(디졸브·슬라이드)
      for (const [i, { blob, start, end, cap }] of clips.entries()) {
        if (ctl?.halted) throw new Error('stopped');
        step?.(i);
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = URL.createObjectURL(blob);
        await Promise.race([mediaEvent(video, 'loadeddata', () => { video.src = objectUrl; }), gone]);
        const stop = Math.min(video.duration, end ?? video.duration);
        if (!Number.isFinite(stop) || stop - start < 0.08) throw new Error('Invalid trim range');
        if (start > 0) await Promise.race([mediaEvent(video, 'seeked', () => { video.currentTime = start; }), gone]);
        const cues = cap && cap.length ? MemoFx.cues(cap, stop - start) : [];
        const last = i === clips.length - 1, oL = last ? 0 : MemoFx.outLen(tr.k, tr.d), iL = i ? MemoFx.inLen(tr.k, tr.d) : 0;
        const frame = () => { // 12-29 장면 전환 → 자막
          const tt = video.currentTime - start, rem = stop - video.currentTime;
          if (iL && tt < iL) MemoFx.trIn(ctx, tr.k, tt / iL, 720, 1280, video, hasSnap ? snap : null);
          else ctx.drawImage(video, 0, 0, 720, 1280);
          if (oL && rem < oL) MemoFx.trOut(ctx, tr.k, 1 - rem / oL, 720, 1280);
          MemoFx.paint(ctx, cues, tt, 720, 1280, st);
        };
        frame();
        await Promise.race([tape.go(), gone, tape.fault]);
        await Promise.race([video.play(), gone]);
        await Promise.race([gone, new Promise((resolve, reject) => {
          const deadline = performance.now() + (stop - start + 8) * 1000;
          const draw = () => {
            if (document.hidden) { reject(new Error('hidden')); return; }
            if (performance.now() > deadline || video.error) { reject(new Error('Clip playback was interrupted')); return; }
            frame();
            if (video.currentTime >= stop || video.ended) { video.pause(); resolve(); }
            else requestAnimationFrame(draw);
          };
          requestAnimationFrame(draw);
        })]);
        if (!last && tr.k !== 'none') { sctx.drawImage(video, 0, 0, 720, 1280); hasSnap = true; }
        const gap = last ? 0 : MemoFx.gapLen(tr.k, tr.d);
        if (gap) await Promise.race([gone, new Promise(resolve => { const until = performance.now() + gap * 1000; const tick = () => { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 720, 1280); if (performance.now() >= until) resolve(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); })]); // 검은 화면 전환
        tape.hold();
      }
      const blob = await tape.stop();
      if (!blob.size) throw new Error('Empty video');
      return blob;
    } finally {
      cleanup?.();
      tape?.end();
      video.pause(); video.removeAttribute('src'); video.load();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      for (const track of stream.getTracks()) track.stop();
    }
  }

  $id('b-dr-export').onclick = exportMovie;
  async function exportMovie() {
    if (!available() || !state.draft.scenes.length || state.draft.scenes.some(needsWork) || inputChanged(state.draft)) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || !window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return say(labels('이 브라우저에서 영상 합치기를 지원하지 않아요. 최신 Chrome에서 열어 주세요.', 'This browser cannot join video clips. Open Memo in a recent Chrome browser.'));
    const draft=state.draft, token=prefs.token, key=state.key;
    let audio;
    const ctl = {};
    try {
      await busy(labels('영상을 이어 붙이는 중이에요. 이 화면을 열어 두세요.', 'Joining video clips. Keep this screen open.'), async () => {
        window.memoMakingStop?.('drama:busy', () => { ctl.halted = true; ctl.stop?.(); }); // 12-22 맨 위 줄 [멈추기] (폰 안에서 하는 일이라 크레딧 없음)
        audio = new Audio();
        await Promise.race([audio.resume(),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Gesture required')),2500))]);
        const clips = await Promise.all(state.draft.scenes.map(async scene => ({ blob: await kv.get(activeClip(key, scene)), start: scene.start || 0, end: scene.end, cap: MemoFx.on() ? MemoFx.rows(scene.fields.line) : null })));
        if (clips.some(x => !x.blob) || state.draft!==draft || !active()) throw new Error('Missing clip');
        if (ctl.halted) throw new Error('stopped');
        const style = MemoFx.styleOf(draft.cap), tr = MemoFx.trOf(draft.tr);
        const miss = clips.some(x => x.cap && x.cap.length) ? await MemoFx.fontReady(style) : [];
        const result = await joinClips(clips, audio, undefined, ctl, { tr, style });
        if (!active() || state.draft!==draft || token!==prefs.token) return;
        draft.joinTr = tr; // [자막 파일]이 같은 전환으로 시간을 잼
        state.output = result; await kv.put(outputKey(key), result); await save();
        await keepOutput(key, draft, result);
        if (miss.length) toast(t('cap.fontUsed'));
        say(result.type.startsWith('video/mp4') ? labels('세로 영상이 준비됐어요.', 'Your portrait video is ready.') : labels('이 브라우저에서 WebM 영상으로 저장했어요.', 'This browser exported a WebM video.'));
      }, e => say(e?.message === 'stopped' || ctl.halted ? t('stop.joinT') : e?.message === 'hidden' ? labels('화면을 나가 멈췄어요, 다시 눌러 주세요.', 'Stopped because you left the screen. Tap again.') : labels('영상을 합치지 못했어요. 각 장면을 재생해 보고 화면을 열어 둔 채 다시 시도해 주세요.', 'Could not join the clips. Check that each plays, then retry with this screen open.')));
    } finally { if (audio) await audio.close().catch(()=>{}); }
  }

  // Each action retains the provider's own consent. A cancelled script or sample never starts another stage.
  function setLead(index) {
    if (!idle() || !Number.isInteger(index) || !state.draft.scenes[index]) return;
    state.draft.leadId = state.draft.scenes[index].id; void save(); render();
  }
  async function makeSample(index=leadIndex()) {
    if (!idle() || inputChanged(state.draft) || locked(state.draft.scenes[index] || {})) return;
    const { scenes } = state.draft, scene=scenes[index];
    if (!scene) return;
    setLead(index);
    if (!needsWork(scene)) return;
    for (const [i,s] of scenes.entries()) {
      const parsed=MemoDub.dialogue(s.fields.line);
      if (parsed.multi || parsed.narration || !['place','act','cam'].every(k=>s.fields[k]?.trim())) {
        const group=$id('dr-scenes').children[i];
        if (group) group.open=true;
        return say(labels('장면 ','Scene ')+(i+1)+ ' · '+ (parsed.multi || parsed.narration ? t('rl.singleSpeaker') :
          labels('장소·행동·카메라를 확인하세요.', 'Check place, action and camera.')));
      }
    }
    return runScenes([scene],true);
  }
  async function makeRemaining() {
    if (!idle() || inputChanged(state.draft)) return;
    const draft=state.draft, token=prefs.token, key=state.key, {scenes}=draft;
    if (!scenes.length || needsWork(scenes[leadIndex()])) return;
    if (!(await attachNamed(scenes.filter(s=>needsWork(s) && !locked(s) && !reuseClip(s)))) || !idle() || draft!==state.draft) return; // 시트를 넣은 뒤 아래 확인 기준을 잡음
    const snapshot=JSON.stringify(scenes.map(s=>[s.id,version(s)]));
    const current=()=>idle() && draft===state.draft && token===prefs.token && !inputChanged(draft) &&
      snapshot===JSON.stringify(draft.scenes.map(s=>[s.id,version(s)]));
    // Check each retained clip before asking for a single additional credit.
    for (const s of scenes) if (!needsWork(s)) {
      const blob=await kv.get(activeClip(key,s));
      if (!current()) return;
      if (!blob?.size) {
        s.failed='missing_clip'; s.failureMessage=t('my.gone'); s.reuseOriginal=false;
        invalidateOutput(); await save(); paint(); return say(t('my.gone'));
      }
    }
    if (!current()) return;
    const rest=scenes.filter(s=>needsWork(s) && !locked(s)); // 도는 장면은 그대로 두고 나머지만
    if (rest.length) await runScenes(rest);
    if (current() && !scenes.some(needsWork) && !state.output && !document.hidden) await exportMovie();
  }
  /* 12-23 대표님 "나도메모에서도 확인창 때문에 짜증나던데 / 나도메모도 처음에 한번 클릭만 하면 끝까지 한번에 만드는걸로 하자":
     [끝까지 AI로 만들기] = 확인 창 한 번(끝까지 드는 예상 합계·단계별 내역·남은 크레딧, 모자라면 시작 전에 알림) → 대본 → 모든 장면(목소리·영상·입 맞춤) → 이어 붙이기까지 멈추지 않음.
     진행은 맨 위 '만드는 중' 줄에 단계와 %. 중간에 실패하면 가운데 창, 만든 것은 그대로 두고 [이어서 만들기]로 남은 단계만(제작 기록으로 이미 만든 단계는 다시 안 보냄) */
  const autoBar = (pct, step) => window.memoMaking?.('drama:auto', { kind: 'drama', title: dramaTitle() || t('dr.title'), step: step + ' · ' + Math.max(0, Math.min(100, Math.round(pct))) + '%' });
  function autoEnd(done) {
    state.auto = null; state.autoJoin = false;
    window.memoMaking?.('drama:auto', done ? { kind: 'drama', title: dramaTitle() || t('dr.title'), step: t('dr.auto.done') + ' · 100%', end: true } : null);
  }
  async function autoFail(what, retry) {
    autoEnd();
    const r = await dialog({ title: t('dr.auto.failT'), why: t('dr.auto.fail', { what }), bad: true, buttons: [{ key: 'set.close', tip: 'tip.close' }, { key: 'stop.resume', tip: 'tip.drAutoResume', value: 'go' }] });
    if (r !== 'go') return;
    if (!idle()) return toast(t('stop.openDrama'));
    return retry();
  }
  async function estimateAll(draft, n) { // 대본을 쓰기 전 어림: 장면마다 영상(6초)·영상 글·목소리(보통 60자)·입 맞춤(6초), 최대는 영상 10초·대사 최대 길이·입 맞춤 최대 길이
    const refs = Math.min(draft.cast.length, REELS.maxSheets), prompt = draft.idea.trim().slice(0, 800), media = { form: 1, workflow: 'memo-reels', tier: 'fast', aspect: '9:16' };
    const [prices, v6, v10, w, sc, me] = await Promise.all([
      aiCall('GET', '/v1/pricing'),
      aiCall('POST', '/v1/ai/video', { ...media, seconds: 6, dryRun: true, precheck: 'reels', prompt, memoRefCount: refs }),
      aiCall('POST', '/v1/ai/video', { ...media, seconds: 10, dryRun: true, precheck: 'reels', prompt, memoRefCount: refs }),
      aiCall('POST', '/v1/ai/text', { task: 'reels-video', input: prompt, maxTokens: 600, memoDubQuote: true }),
      aiCall('POST', '/v1/ai/text', { task: 'reels-video', input: prompt, maxTokens: Math.min(2400, 450 + 190 * n), memoDubQuote: true }).catch(() => null),
      aiCall('GET', '/v1/me').catch(() => null)]);
    const per = s => Math.ceil(s - 1e-9) * prices.lipsync.perSec, voice = c => Math.max(1, Math.ceil(c * prices.tts.per1000 / 1000 - 1e-9));
    const off = MemoDub.off; // 12-29 더빙엔진 뺌: 목소리·입 맞춤 몫 없음
    const e = { script: sc?.credits ?? w.credits, video: v6.credits, writing: w.credits, tts: off ? 0 : voice(60), lip: off ? 0 : per(6) };
    e.sum = e.script + n * (e.video + e.writing + e.tts + e.lip);
    e.max = e.script + n * (v10.credits + e.writing + (off ? 0 : voice(prices.tts.maxChars) + per(Math.max(6, prices.lipsync.maxSeconds))));
    if (![e.script, e.video, e.writing, e.tts, e.lip, e.sum, e.max].every(x => Number.isSafeInteger(x) && x >= 0)) throw { code: 'price' };
    e.left = typeof me?.credits === 'number' && !me.pass ? me.credits : null; // 평생권 등은 크레딧으로 막지 않음
    return e;
  }
  async function makeAll() {
    if (!available()) return;
    const draft = state.draft, token = prefs.token;
    if (!draft.idea.trim()) { say(labels('아이디어를 쓰거나 제안을 골라 주세요.', 'Write an idea or accept a suggestion.')); $id('dr-idea').focus(); return; }
    if (!prefs.token) return loginFail({ code: 'no_auth' });
    const n = countValue(draft.count);
    let e;
    try { say(labels('끝까지 드는 비용 확인 중…', 'Checking the full cost…')); e = await estimateAll(draft, n); say(''); } catch (err) { say(''); return rlFail(err, 'text'); }
    if (!available() || state.draft !== draft || token !== prefs.token) return;
    if (e.left != null && e.left < e.sum) return dialog({ title: t('dr.allShortT'), why: t('dr.allShort', { sum: e.sum, left: e.left }), bad: true });
    const warning = draft.scenes.length ? labels('현재 대본과 영상은 이전 버전으로 보관해요. ', 'The current script and clips will be kept as the previous version. ') : '';
    const why = warning + t(MemoDub.off ? 'dr.allWV' : 'dr.allW', { ...e, n, left: e.left ?? '-' }) + (e.left != null && e.left < e.max ? t('dr.allMaxWarn') : '');
    if (!(await confirm(why, 'dr.allGo'))) return;
    if (!available() || state.draft !== draft || token !== prefs.token) return;
    state.auto = state.key; state.autoErr = false; autoBar(2, t('dr.auto.script'));
    const written = await writeScript(false, true);
    if (!written || written !== state.draft) { const shown = state.autoErr; autoEnd(); if (!shown && active()) return autoFail(t('dr.auto.failScript'), () => makeAll()); return; }
    return makeAuto(true);
  }
  async function makeAuto(auto=false) { // 남은 장면 전부(대표 장면 포함) → 이어 붙이기. auto: 처음 창에서 확인함
    if (!idle() || inputChanged(state.draft)) return;
    const draft = state.draft, token = prefs.token, key = state.key, { scenes } = draft;
    if (!scenes.length) return;
    for (const [i, s] of scenes.entries()) {
      if (!needsWork(s) || reuseClip(s)) continue;
      const parsed = MemoDub.dialogue(s.fields.line);
      if (parsed.multi || parsed.narration || !['place', 'act', 'cam'].every(k => s.fields[k]?.trim())) {
        const group = $id('dr-scenes').children[i]; if (group) group.open = true;
        if (auto) return autoFail(t('dr.auto.failCheck', { s: labels('장면 ', 'Scene ') + (i + 1) }), () => makeAuto(true));
        return say(labels('장면 ', 'Scene ') + (i + 1) + ' · ' + (parsed.multi || parsed.narration ? t('rl.singleSpeaker') : labels('장소·행동·카메라를 확인하세요.', 'Check place, action and camera.')));
      }
    }
    for (const s of scenes) if (!needsWork(s)) { // 남겨 둔 장면 영상이 폰에 있는지 먼저 (makeRemaining 과 같음)
      const blob = await kv.get(activeClip(key, s));
      if (!idle() || draft !== state.draft) return;
      if (!blob?.size) { s.failed = 'missing_clip'; s.failureMessage = t('my.gone'); s.reuseOriginal = false; invalidateOutput(); await save(); paint(); }
    }
    state.auto = key;
    const rest = scenes.filter(s => needsWork(s) && !locked(s));
    autoBar(10 + 80 * (scenes.length - rest.length) / scenes.length, t('dr.auto.scenes', { d: scenes.length - rest.length, n: scenes.length }));
    if (rest.length) {
      const c = await runScenes(rest, true, 'drama', auto);
      if (!c?.went) { autoEnd(); if (auto && active() && state.draft === draft) return autoFail(t('dr.auto.failScenes', { n: rest.length }), () => makeAuto(true)); return; } // 비용 창에서 그만둠(auto 가 아니면) · 보내기 전에 막힘
      if (c.halted || scenes.some(s => work.get(s)?.pause)) return autoEnd(); // [멈추기]: [이어서 만들기]는 맨 위 줄
    }
    return autoFinish(draft, key, token);
  }
  async function autoFinish(draft, key, token) {
    if (state.auto !== key || state.autoJoin || !active() || state.draft !== draft || token !== prefs.token) return;
    if (draft.scenes.some(s => s.pending || locked(s))) return; // 서버에서 도는 장면: 받으면 memoDramaFinished 가 다시 부름
    const bad = draft.scenes.filter(needsWork);
    if (bad.length) return autoFail(t('dr.auto.failScenes', { n: bad.length }), () => makeAuto(true));
    if (!state.output) {
      state.autoJoin = true; autoBar(92, t('dr.auto.join'));
      await exportMovie();
      state.autoJoin = false;
      if (!state.output && active() && state.draft === draft) return autoFail(t('dr.auto.failJoin'), () => { state.auto = key; return autoFinish(draft, key, token); });
    }
    autoEnd(true);
  }
  window.MemoDrama = {
    makeAll, makeAuto,
    renameText, // 이름 바꾸기 (12-22)
    // 12-29 릴스 자막 굽기: 영상 하나를 자막을 새겨 다시 녹화 (크레딧 없음, 영상 길이만큼 걸림)
    // look: 그 영상의 자막 모양(MemoFx.styleOf)
    async bake(blob, rows, ctl, look) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio || !window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) throw new Error('unsupported');
      const audio = new Audio(), style = look || MemoFx.style();
      try {
        await Promise.race([audio.resume(),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Gesture required')),2500))]);
        await MemoFx.fontReady(style);
        return await joinClips([{ blob, start: 0, cap: rows }], audio, undefined, ctl, { style });
      } finally { await audio.close().catch(()=>{}); }
    },
    writeAndSample:()=>writeScript(true), makeSample, makeRemaining, setLead,
    redoWhy:(i,kind)=>redoWhy(state.draft?.scenes[i],kind),
    /* 12-22 대표님 "이 영상을 버릴 방법이 없네": 고른 장면의 영상을 버리면 그 장면은 안 만든 장면으로 돌아가 [남은 장면 만들기]로 다시 만든다.
       장면 번호(id)를 새로 받아 지난 제작 기록(같은 입력이면 예전 결과를 그대로 받아 오는 기록)과 이어지지 않게 한다. 저장소 사본은 그대로,
       이전 대본 목록이 같은 영상을 쓰고 있으면 그 파일은 남긴다. 돌려주는 값: 새 장면 번호(화면이 그 장면을 계속 고르게) */
    async drop(i) {
      const scene=state.draft?.scenes[i], why=await redoWhy(scene,'drop');
      if (why) { toast(why); return ''; }
      const label=labels('장면 ','Scene ')+(i+1);
      if (!(await confirm(t('dr.drop.ask',{s:label}),'dr.drop'))) return '';
      const key=state.key, draft=state.draft;
      if (!sceneFree(scene) || state.key!==key || state.draft!==draft || !scene.ready) return '';
      const old={id:scene.id}, used=(await histList(key)).some(x=>x.draft?.scenes?.some(s=>s.id===old.id));
      const id=rlRid();
      for (const k of ['ready','dubbed','useDub','rendered','sourceId','prevDub','start','end','reuseOriginal','failed','failureMessage','queued','request','pending']) delete scene[k];
      scene.id=id;
      if (draft.leadId===old.id) draft.leadId=id;
      if (draft.outputId===old.id) draft.outputId=id;
      invalidateOutput(); await save();
      if (!used) await cleanupClip(key,old);
      paint(); toast(t('dr.drop.done',{s:label}));
      return id;
    },
    async redo(i,kind) {
      const scene=state.draft?.scenes[i], why=await redoWhy(scene,kind);
      if (why) return toast(why);
      return kind==='relip' ? relipScene(scene) : redubScene(scene);
    },
    async restorePrevious() { // 이전 대본 목록: 골라서 돌아가기·직접 지우기
      if (!available() || state.busy) return;
      const key=state.key, list=await histList(key);
      if (!list.length || !available()) return;
      const when=x=>x.at ? new Date(x.at).toLocaleString(prefs.lang==='en'?'en':'ko',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}) : t('dr.hist.old');
      const rows=list.map((x,i)=>el('label',{class:'dr-hist-row'},el('input',{type:'radio',name:'dr-hist',value:x.id,checked:i===0}),
        el('span',{text:when(x)+' · '+(String(x.draft.idea||'').replace(/\s+/g,' ').trim().slice(0,30)||t('dr.title'))+' · '+t('dr.hist.n',{n:x.draft.scenes.length})+(x.draft.cast?.length?' · '+x.draft.cast.map(c=>c.who||c.tag).join(', '):'')})));
      const r=await dialog({title:t('dr.hist.t'),why:t('dr.hist.why'),extra:el('div',{class:'dr-hist'},...rows),
        buttons:[{key:'dlg.cancel',tip:'tip.cancel'},{key:'dr.hist.del',tip:'tip.drHistDel',value:'del'},{key:'dr.hist.go',tip:'tip.drHistGo',value:'go'}]});
      const id=rows.find(x=>x.querySelector('input').checked)?.querySelector('input').value, entry=list.find(x=>x.id===id);
      if (!entry || (r!=='go' && r!=='del') || !available() || key!==state.key || state.busy) return;
      const draft=state.draft;
      if (r==='del') {
        if (!(await confirm(t('dr.hist.delAsk'),'dr.hist.del'))) return;
        const now=await histList(key), rest=now.filter(x=>x.id!==id);
        const keep=new Set([...state.draft.scenes,...rest.flatMap(x=>x.draft.scenes)].map(s=>s.id));
        await kv.persist(histKey(key),rest); state.histN=rest.length;
        await Promise.allSettled(entry.draft.scenes.filter(s=>!keep.has(s.id)).map(s=>cleanupClip(key,s)));
        const outs=new Set([state.draft,...rest.map(x=>x.draft)].map(d=>outputKey(key,d)));
        if (!outs.has(outputKey(key,entry.draft))) await kv.del(outputKey(key,entry.draft)).catch(()=>{});
        say(t('dr.hist.deleted')); paint(); return;
      }
      if (draft!==state.draft || !validDraft(entry.draft)) return;
      state.busy=true; paint();
      try {
        const restored={...entry.draft,previous:undefined};
        const now=(await histList(key)).filter(x=>x.id!==id);
        if (draft.scenes.length) now.unshift({id:rlRid(),at:Date.now(),draft:snapshot(draft)}); // 지금 대본도 목록에 남김
        const output=await kv.get(outputKey(key,restored));
        if (!active() || draft!==state.draft) return;
        await kv.persist(histKey(key),now); state.histN=now.length;
        await kv.persist(key,restored);
        if (!active() || draft!==state.draft) return;
        state.draft=restored; state.output=restored.scenes.some(needsWork) ? null : output;
        $id('dr-idea').value=restored.idea; $id('dr-count').value=restored.count; say('');
      } catch { if (active()) say(labels('이전 대본을 복원하지 못했어요.', 'Could not restore the previous script.')); }
      finally { state.busy=false; paint(); }
    },
    pause() {
      if (!active() || !state.mode) return;
      pauseTasks();
      for (const c of state.ctls || []) c.stop?.(); // 12-22: 이미 보낸 장면도 다음 단계(목소리→영상→입 맞춤)는 보내지 않음
      render();
    },
    restoreInput() {
      if (!available() || !state.draft.input) return;
      Object.assign(state.draft,state.draft.input);
      $id('dr-idea').value=state.draft.idea; $id('dr-count').value=state.draft.count;
      void save(); paint();
    },
    async preview(index) {
      const draft=state.draft, s=draft?.scenes[index];
      if (!active() || !s?.ready) return;
      const blob=await kv.get(activeClip(state.key,s));
      if (active() && state.draft===draft && state.mode && draft.scenes[index]===s) return blob;
    }
  };
  const fileName = () => `nado-short-drama.${state.output.type.startsWith('video/mp4') ? 'mp4' : 'webm'}`;
  $id('b-dr-download').onclick = () => {
    if (!state.output) return;
    const link = el('a', { href: $id('dr-vid').src, download: fileName() }); document.body.append(link); link.click(); link.remove();
  };
  /* 12-27 대표님 "응, 만들어"(총괄26·영상·새해 담당 1227): 숏드라마 → 나도컷에 올리기. AI·크레딧 없음, 서버에 있는 /v1/pub/* 길만(PC 나도보드 게시와 같은 길).
     이어 붙인 합본 영상 하나를 한 화(medium video, 컷 하나에 영상 + 첫 장면 그림)로 올린다. 작품은 처음 한 번 만들고(draft.pub.id) 뒤로는 같은 작품에 화를 더함.
     등급은 전체(all)만(숏드라마는 일반 길), 유료 구간은 무료 그대로. 검사는 서버 자동 검사만(새로 막는 검사 없음), 답은 가운데 창 */
  const PUB_SITE = 'https://nadocut.com/webtoon/';
  let pubBusy = false;
  async function pubCall(method, path, body, type) {
    let r;
    try { r = await fetch(apiOf() + path, { method, headers: { authorization: 'Bearer ' + prefs.token, 'content-type': type || 'application/json' }, body: type ? body : JSON.stringify(body) }); }
    catch { throw { code: 'network' }; }
    let j = {}; try { j = await r.json(); } catch { }
    if (!r.ok) throw { code: j.error || 'http_' + r.status, message: j.message, status: r.status };
    return j;
  }
  const pubHex = async blob => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), b => b.toString(16).padStart(2, '0')).join('');
  async function pubCover(blob) { // 영상 첫 장면 → 폭 800px WebP (나도컷 목록 표지). 못 뽑으면 표지 없이
    const v = document.createElement('video'), u = URL.createObjectURL(blob);
    try {
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = u;
      await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; setTimeout(rej, 15000); });
      v.currentTime = Math.min(0.5, (v.duration || 1) / 2); await new Promise(res => { v.onseeked = res; setTimeout(res, 3000); });
      const h = Math.max(1, Math.round(v.videoHeight * 800 / (v.videoWidth || 800))), cv = document.createElement('canvas'); cv.width = 800; cv.height = h;
      cv.getContext('2d').drawImage(v, 0, 0, 800, h); const out = await new Promise(r => cv.toBlob(r, 'image/webp', 0.9));
      return out && out.size ? out : null;
    } catch { return null; } finally { URL.revokeObjectURL(u); }
  }
  async function pubUp(blobs, step) { // 없는 것만 올림 → 경로 목록
    const hs = await Promise.all(blobs.map(pubHex)), { missing = [] } = await pubCall('POST', '/v1/pub/blobs/missing', { hashes: [...new Set(hs)] }), out = [];
    for (let i = 0; i < blobs.length; i++) {
      const ext = /webp/.test(blobs[i].type) ? 'webp' : /webm/.test(blobs[i].type) ? 'webm' : 'mp4';
      if (missing.includes(hs[i]) && !out.some(p => p.includes(hs[i]))) { step('send', t('dr.pubUp', { i: i + 1, n: blobs.length })); out.push((await pubCall('PUT', '/v1/pub/blobs/' + hs[i], blobs[i], blobs[i].type.split(';')[0] || 'application/octet-stream')).path || 'assets/' + hs[i] + '.' + ext); }
      else out.push('assets/' + hs[i] + '.' + ext);
    }
    return out;
  }
  /* 12-27 Codex 나도컷 올리기 시안(연출나눔-1227 publish.html·적용안.md)을 입힘: 첫 게시 창(작품 제목·회차 / 회차 제목·필명), 자동 표지는 영상에서 실제로 뽑은 장면일 때만,
     전체 공개·전체 이용가·무료 안내, 공개 권리 확인·제목·필명·회차가 없으면 [무료로 공개하기]가 눌리지 않음. 다음 회차부터는 제목·필명을 다시 묻지 않음.
     진행은 실제 비율을 몰라 단계만, 실패 창은 입력값 그대로 [내용 확인]·[다시 시도](먼저 게시됐는지 확인, 같은 작품·회차를 겹쳐 만들지 않음) */
  let pubDraft = null, pubJob = null, pubCoverUrl = '';
  const pubBox = (cls, ...kids) => el('div', { class: cls }, ...kids);
  const pubSum = x => pubBox('pub-sum', ...(pubCoverUrl ? [el('img', { src: pubCoverUrl, alt: t('dr.pubCoverAlt') })] : []), el('div', {}, el('b', { text: x.wTitle }), el('span', { text: t('dr.pubSumLine', { pen: x.wPen, n: x.n, ep: x.epT }) }), el('small', { text: t('dr.pubScope') })));
  function pubStage(k, extra = '') {
    const x = pubJob || pubDraft; if (!x) return; const at = ['prep', 'send', 'check'].indexOf(k);
    const steps = el('ol', { class: 'pub-steps' }, ...['prep', 'send', 'check'].map((s, i) => el('li', { class: i < at ? 'done' : i === at ? 'now' : '', text: t('dr.pubSt.' + s) + (i === at && extra ? ' · ' + extra : '') })));
    void dialog({ title: t('dr.pubGoing'), why: t('dr.pubStay'), extra: el('div', { role: 'status' }, pubSum(x), steps), buttons: [{ key: 'dr.pubHide', tip: 'tip.drPubHide' }] });
  }
  async function pubCheck(x) { // 연결이 끊겨 접수가 애매할 때: 내 나도컷 목록에서 이미 올라갔는지 먼저 봄
    let mine; try { mine = await pubCall('GET', '/v1/pub/mine', null, 'application/json'); } catch { return 'unknown'; }
    const ws = (mine && mine.works) || [];
    if (!state.draft.pub?.id) { const w = ws.find(w => w.title === x.title && w.pen === x.pen && w.medium === 'video' && !(w.episodes || []).length); if (w) { state.draft.pub = { id: w.id, n: 0, title: x.title, pen: x.pen }; await save(); } }
    const w = state.draft.pub?.id && ws.find(w => w.id === state.draft.pub.id), e = w && (w.episodes || []).find(e => +e.n === +x.n && (+e.updatedAt || 0) >= x.at - 120000);
    return e ? 'posted' : 'not';
  }
  async function pubFail(e) {
    say('');
    if (e?.code === 'forbidden' || e?.code === 'no_auth' || e?.status === 401) {
      if (e?.code === 'forbidden' && state.draft?.pub?.id) { state.draft.pub = null; pubJob = null; await save(); return dialog({ title: t('dr.pubFailT'), why: t('dr.pubGone'), bad: true }); }
      const r = await dialog({ title: t('dr.pubFailT'), why: t('dr.pubRelogin'), bad: true, buttons: [{ key: 'dlg.cancel', tip: 'tip.cancel' }, { key: 'dlg.login', tip: 'tip.relogin', value: 'login' }] }); if (r === 'login') logout(true); return;
    }
    if (e?.code === 'not_found' && state.draft?.pub?.id) { state.draft.pub = null; pubJob = null; await save(); return dialog({ title: t('dr.pubFailT'), why: t('dr.pubGone'), bad: true }); }
    const x = pubJob || pubDraft, why = isNet(e) ? t('dr.pubNetWhy') : e?.message && e.message !== e.code ? e.message : t('dr.pubFailWhy'); // 서버 답(정책·등급·하루 한도 등)은 서버 글 그대로
    const r = await dialog({ title: t('dr.pubFailT'), why: why + '\n' + t('dr.pubKeep'), bad: true, extra: x?.wTitle ? pubSum(x) : null, buttons: [{ key: 'dr.pubEdit', tip: 'tip.drPubEdit', value: 'edit' }, ...(pubJob ? [{ key: 'dr.pubRetry', tip: 'tip.drPubRetry', value: 'retry' }] : [])] });
    if (r === 'edit') return pubDrama(true);
    if (r === 'retry') return pubRun(true);
  }
  async function pubDone(x) {
    state.draft.pub = { ...state.draft.pub, n: Math.max(state.draft.pub.n || 0, x.n) }; await save(); say('');
    const url = PUB_SITE + '#' + state.draft.pub.id + '--' + x.n; pubJob = null; pubDraft = null;
    const go = await dialog({ title: t('dr.pubDoneT'), why: t('dr.pubDone', { n: x.n }), extra: pubSum(x), buttons: [{ key: 'dr.pubBack', tip: 'tip.drPubBack' }, { key: 'dr.pubOpen', tip: 'tip.drPubOpen', value: 'open' }] });
    if (go === 'open') window.open(url, '_blank', 'noopener');
  }
  async function pubRun(retry) { // 올리기(또는 다시 시도). 올린 파일은 해시로 다시 쓰고, 작품은 이미 있으면 새로 만들지 않음
    if (pubBusy) return; pubBusy = true; $id('b-dr-pub').disabled = true;
    try {
      let x = pubJob;
      if (retry && x) { pubStage('check', t('dr.pubChecking')); if (await pubCheck(x) === 'posted') return await pubDone(x); }
      if (!x) {
        x = { ...pubDraft, at: Date.now() }; pubJob = x; pubStage('prep');
        const vid = state.output, cover = pubJob.coverBlob, paths = await pubUp(cover ? [cover, vid] : [vid], pubStage), coverPath = cover ? paths[0] : '', vidPath = paths[paths.length - 1];
        x.coverPath = coverPath; x.ndc = '---\ntitle: ' + x.epT.replace(/\n/g, ' ') + '\nepisode: ' + x.n + '\nmedium: video\nlang: ko\n---\n\n### 1\n#### 결과\n' + (coverPath ? '- 채택: ![](' + coverPath + ')\n' : '') + '- 영상: ![](' + vidPath + ')\n';
      }
      const send = async ack => {
        if (!state.draft.pub?.id) {
          pubStage('check', t('dr.pubWork'));
          const j = await pubCall('POST', '/v1/pub/works', { rights: true, title: x.title, pen: x.pen, synopsis: String(state.draft.idea || '').slice(0, 500), rating: 'all', ai: true, lang: 'ko', medium: 'video', ...(x.coverPath ? { cover: x.coverPath } : {}), ...(ack ? { ack: true } : {}) });
          state.draft.pub = { id: j.id, n: 0, title: x.title, pen: x.pen }; await save();
        }
        pubStage('check', t('dr.pubSend'));
        await pubCall('PUT', '/v1/pub/works/' + state.draft.pub.id + '/episodes/' + x.n, { title: x.epT, ndc: x.ndc, ...(ack ? { ack: true } : {}) });
      };
      try { await send(false); }
      catch (e) {
        if (isNet(e)) { pubStage('check', t('dr.pubChecking')); if (await pubCheck(x) === 'posted') return await pubDone(x); throw e; }
        if (e?.code !== 'needs_ack') throw e;
        const ok = await dialog({ title: t('dr.pubAckT'), why: e.message || t('dr.pubAckT'), bad: true, buttons: [{ key: 'dlg.cancel', tip: 'tip.cancel' }, { key: 'dr.pubAckGo', tip: 'tip.drPubAck', value: 'go' }] });
        if (ok !== 'go') { pubJob = null; return say(''); }
        await send(true);
      }
      await pubDone(x);
    } catch (e) { await pubFail(e); }
    finally { pubBusy = false; $id('b-dr-pub').disabled = false; }
  }
  async function pubDrama(again) {
    if (pubBusy || !state.output || !state.draft) return;
    if (!prefs.token) return problem({ code: 'no_auth' });
    const p = state.draft.pub || {}, d = again && pubDraft || {};
    if (!again) { // 자동 표지: 합본 영상에서 실제로 뽑은 장면만(못 뽑으면 표지 없이)
      say(t('dr.pubPrep')); const cb = await pubCover(state.output); say('');
      if (pubCoverUrl) URL.revokeObjectURL(pubCoverUrl); pubCoverUrl = cb ? URL.createObjectURL(cb) : ''; pubJob = null; pubDraft = { coverBlob: cb };
    }
    const inp = (id, v, max, tip, more = {}) => el('input', { id, value: v, maxlength: max, 'data-tip-key': tip, ...more });
    const lab = (key, x) => el('label', { class: 'pub-f', for: x.id }, el('span', { text: t(key) }), x);
    const title = inp('pub-title', d.title ?? (dramaTitle() || t('dr.pubUntitled')), 60, 'tip.drPubTitle'), pen = inp('pub-pen', d.pen ?? (prefs.pubPen || ''), 20, 'tip.drPubPen');
    const n = inp('pub-n', d.n ? String(d.n) : String(p.id ? (p.n || 0) + 1 : 1), 4, 'tip.drPubN', { type: 'number', min: '1', max: '2000', inputmode: 'numeric' }), epT = inp('pub-ep', d.epT ?? (dramaTitle() || t('dr.pubUntitled')), 60, 'tip.drPubEp');
    const rights = el('input', { type: 'checkbox', id: 'pub-rights', checked: d.rights ? '' : null });
    const form = el('div', { class: 'pub-form' },
      ...(p.id ? [pubBox('pub-who', el('b', { text: p.title || dramaTitle() }), el('small', { text: t('dr.pubWho', { pen: p.pen || prefs.pubPen || '' }) })), pubBox('pub-row', lab('dr.pubEp', epT), lab('dr.pubN', n))]
        : [pubBox('pub-row', lab('dr.pubTitle', title), lab('dr.pubN', n)), pubBox('pub-row two', lab('dr.pubEp', epT), lab('dr.pubPen', pen))]),
      pubCoverUrl ? pubBox('pub-sum', el('img', { src: pubCoverUrl, alt: t('dr.pubCoverAlt') }), el('small', { text: t('dr.pubAutoCover') })) : null,
      pubBox('pub-note', el('span', { text: t('dr.pubScopeLine') }), el('small', { text: t('dr.pubNote') })),
      el('label', { class: 'pub-check', for: 'pub-rights', 'data-tip-key': 'tip.drPubRights' }, rights, el('span', { text: t('dr.pubRights') })));
    const valid = () => { const N = Math.round(+n.value); const ok = (p.id || (title.value.trim() && pen.value.trim())) && N >= 1 && N <= 2000 && String(N) === n.value.trim() && rights.checked; const b = document.querySelector('#dlg .btns button.pri'); if (b) b.disabled = !ok; return !!ok; };
    form.addEventListener('input', valid); form.addEventListener('change', valid);
    let tries = 0; const arm = () => { if (document.querySelector('#dlg .pub-form') === form) valid(); else if (tries++ < 60) requestAnimationFrame(arm); }; requestAnimationFrame(arm);
    const r = await dialog({ title: t('dr.pub'), why: t(p.id ? 'dr.pubAgain' : 'dr.pubFirst'), extra: form, buttons: [{ key: 'dlg.cancel', tip: 'tip.cancel' }, { key: 'dr.pubGo', tip: 'tip.drPubGo', value: 'go' }] });
    if (r !== 'go' || !valid()) return;
    const P = p.id ? p.pen || prefs.pubPen || '' : pen.value.trim().slice(0, 20), T = p.id ? p.title || dramaTitle() : title.value.trim().slice(0, 60);
    pubDraft = { ...pubDraft, title: p.id ? '' : T, pen: p.id ? '' : P, n: Math.round(+n.value), epT: epT.value.trim().slice(0, 60) || T || dramaTitle(), rights: true, wTitle: T, wPen: P };
    if (!p.id) { prefs.pubPen = P; savePrefs(); }
    pubJob = null; return pubRun(false);
  }
  $id('b-dr-pub').onclick = () => { void pubDrama(); };
  $id('b-dr-share').onclick = async () => {
    if (!state.output) return;
    const file = new File([state.output], fileName(), { type: state.output.type.split(';')[0] });
    if (!navigator.canShare?.({ files: [file] })) return say(labels('이 기기에서는 영상 저장 후 게시할 앱에서 파일을 선택해 주세요.', 'Save the video and upload it in your publishing app.'));
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') await problem(e); }
  };
})();
