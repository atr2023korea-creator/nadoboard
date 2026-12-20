'use strict';

(() => {
  const labels = (ko, en) => prefs.lang === 'en' ? en : ko;
  const $id = id => document.getElementById(id);
  const state = { key: '', draft: null, busy: false, mode: false, urls: [], output: null };
  const fields = ['place', 'who', 'situation', 'act', 'cam', 'mood', 'line'];
  const editorOrder = ['who', 'mood', 'place', 'situation', 'act', 'cam', 'line'];
  const artOf = scene => RL_ARTS.find(([key]) => key === scene.art)?.[1] || rlArt();
  function fit(input) {
    if (!input.clientWidth || window.CSS?.supports?.('field-sizing', 'content')) return;
    input.style.height = 'auto';
    input.style.height = (input.scrollHeight + input.offsetHeight - input.clientHeight) + 'px';
  }
  const fitDrama = () => $id('dr-panel').querySelectorAll('textarea').forEach(fit);
  window.addEventListener('resize', fitDrama);
  $id('dr-panel').addEventListener('input', e => { if (e.target.tagName === 'TEXTAREA') fit(e.target); });
  const draftKey = () => 'memo-drama:' + (prefs.email || 'local').toLowerCase();
  const empty = () => ({ idea: '', count: 3, cast: [], suggestions: [], scenes: [] });
  const say = message => { $id('dr-status').textContent = message; $id('dr-status').hidden = !message; };
  const button = (text, run, disabled = false, cls) => el('button', { text, class: cls, disabled, on: { click: run } });
  const clipKey = (key, scene) => `${key}:clip:${scene.id}`;
  const activeClip = (key,s) => clipKey(key,s)+(s.useDub ? ':dub' : '');
  const cleanupClip = (key,s) => Promise.all(['',':dub'].map(end=>kv.del(clipKey(key,s)+end)));
  const outputKey = key => `${key}:output`;
  const active = () => state.key === draftKey();
  const save = () => kv.set(state.key, state.draft);
  const trimValue = (value, fallback) => Number.isFinite(Number(value)) && value !== '' && value != null ? Math.max(0, Number(value)) : fallback;
  const countValue = x => Math.max(1, Math.min(10, Math.round(Number(x)) || 3));

  async function load() {
    const key = draftKey();
    if (state.key === key) { if (state.draft.scenes.some(s=>s.pending)) void bgCheck(); return; }
    const draft = await kv.get(key) || empty(), output = await kv.get(outputKey(key));
    if (draftKey() !== key) return;
    state.key = key; state.draft = draft; state.output = output;
    for (const scene of draft.scenes) if (scene.pending) {
      await bgRemember({ jobId: scene.pending, at: Date.now(), info: { kind: 'reels', drama: {key, id: scene.id} } });
    }
    if (draft.scenes.some(s => s.pending)) { void bgCheck(); }
  }

  async function selectMode(drama) {
    state.mode = drama;
    $id('b-rl-single').setAttribute('aria-pressed', String(!drama));
    $id('b-rl-drama').setAttribute('aria-pressed', String(drama));
    $id('rl-single-form').hidden = drama;
    $id('rl-out').style.display = drama ? 'none' : '';
    $id('dr-panel').hidden = !drama;
    if (!drama) return;
    await load();
    if (!state.mode || !active()) return;
    $id('dr-idea').value = state.draft.idea;
    $id('dr-count').value = state.draft.count;
    paint();
  }

  const invalidateOutput = () => { state.output = null; $id('dr-output').hidden = true; void kv.del(outputKey(state.key)); };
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
    $id('dr-cast').replaceChildren(...cast.map(c => button(c.tag, async () => {
      if (scenes.some(s => s.request && s.cast.includes(c.sid))) return say(labels('이 시트를 사용한 이전 영상 요청을 먼저 확인해 주세요.', 'Resume the previous video request for this sheet first.'));
      state.draft.cast = cast.filter(x => x.sid !== c.sid);
      for (const scene of scenes) scene.cast = scene.cast.filter(id => id !== c.sid);
      await save(); paint();
    }, freeze)));
    const latest = suggestions.at(-1) || '';
    $id('dr-suggestion').hidden = !latest || latest === state.draft.idea;
    $id('dr-suggested').textContent = latest;
    $id('dr-scenes').replaceChildren(...scenes.map((scene, i) => sceneEditor(scene, i, open.has(scene.id) || !open.size && i === 0)));
    fitDrama();
    if (slot >= 0) {
      const group = [...$id('dr-scenes').children].find(g => g.dataset.id === focused.dataset.id);
      const next = group?.querySelectorAll('textarea,input')[slot];
      if (next && !next.disabled) {
        next.focus({preventScroll:true});
        if (next.tagName === 'TEXTAREA') next.setSelectionRange(focus.selectionStart, focus.selectionEnd);
      }
    }
    $id('dr-tools').hidden = !scenes.length;
    $id('b-dr-add').disabled = freeze || scenes.length >= 10;
    const all = $id('b-dr-all');
    const remaining = scenes.filter(s => needsWork(s) && !locked(s)).length;
    all.disabled = state.busy || !remaining;
    all.textContent = (remaining === scenes.length ? labels('모든 장면 만들기', 'Generate all scenes') : t('dr.all')) + ' (' + remaining + ')';
    $id('dr-batch').hidden = !scenes.length;
    $id('dr-batch').replaceChildren(button(all.textContent, () => all.click(), all.disabled, 'pri'));

    if (scenes.length) $id('dr-batch').append(el('p',{class:'muted',text:t('dub.tip')}));
    $id('b-dr-export').disabled = freeze || !scenes.length || scenes.some(s => !s.ready || s.queued);
    $id('b-dr-write').disabled = freeze;
    for (const id of ['b-dr-idea', 'b-dr-cast', 'b-dr-accept', 'dr-idea', 'dr-count']) $id(id).disabled = freeze;
    paintOutput(); progress();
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
    const auto = el('p', {class:'dr-auto', role:'status'});
    const showDub = () => {
      const line = scene.fields.line?.trim() ? MemoDub.dialogue(scene.fields.line) : null;
      auto.textContent = t(!line ? 'rl.auto' : line.multi || line.narration ? 'rl.singleSpeaker' : line.text ? 'rl.speaking' : 'rl.silent');
    };
    showDub();
    const art = el('select', {disabled:editingDisabled}, ...Array.from($id('rl-art').options, o => el('option',{value:o.value,text:o.textContent})));
    art.value = RL_ARTS.some(([k])=>k===scene.art) ? scene.art : $id('rl-art').value;
    art.onchange = () => { scene.art = art.value; void save(); };
    const form = el('div', { class: 'dr-fields' },
      el('label', {}, t('reels.art'), art),
      el('label', {}, t('rl.language'), el('select', {disabled:true}, el('option',{text:t('rl.korean')}))),
      el('small',{class:'muted',text:t('rl.sketchHint')}),
      ...editorOrder.map(key => {
      const input = el('textarea', { rows: 1, placeholder:t('reels.ph.'+key), maxlength: 800, disabled: editingDisabled });
      input.value = scene.fields[key] || '';
      input.addEventListener('input', () => { scene.fields[key] = input.value; if (key === 'line') showDub(); if (key === 'who' || key === 'act') note.textContent = sheetSummary(scene, cast); void save(); });
      return el('label', {}, t('reels.f.' + key) + (['place','act','cam'].includes(key) ? ' *' : ''), input);
    }));
    const duration = el('input', { type: 'number', min: 4, max: 10, value: scene.seconds, disabled: editingDisabled, on: { change: e => {
      scene.seconds = Math.min(10, Math.max(4, Math.round(Number(e.target.value)) || 6)); e.target.value = scene.seconds; void save();
    } } });
    const selected = el('div', { class: 'row dr-actions' }, ...cast.map(c => el('label', {}, el('input', {
      type: 'checkbox', checked: scene.cast.includes(c.sid), disabled: editingDisabled,
      on: { change: e => { scene.cast = e.target.checked ? [...scene.cast, c.sid] : scene.cast.filter(id => id !== c.sid); note.textContent = sheetSummary(scene, cast); void save(); } },
    }), c.tag)));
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
      scene.cast = []; scene.seconds = 6; scene.art = 'real';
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
    const group = el('details', { class: 'dr-scene', 'data-id': scene.id, open }, el('summary', { text: heading }), controls, selected, note, form, auto, actions);
    group.addEventListener('toggle', () => { if (group.open) form.querySelectorAll('textarea').forEach(fit); });
    if (scene.request && !locked(scene)) group.append(el('p', { class: 'muted', text: labels('이전 요청을 같은 작업 번호로 다시 확인해요.', 'Retry to recover the previous request using its original ID.') }));
    if (scene.failed && !locked(scene)) group.append(button(labels('실패 원인 보기 · ', 'View error · ') + scene.failed, () => rlFail({ code: scene.failed, message: scene.failureMessage })));
    if (scene.ready) actions.append(el('label',{},el('input',{
      type:'checkbox', checked:scene.reuseOriginal ?? !scene.dubbed, disabled,
      on:{change:e=>{scene.reuseOriginal=e.target.checked;void save();}}
    }),t('dub.reuse')));
    if (scene.dubbed) actions.append(button(scene.useDub ? labels('원본 사용','Use original') : labels('더빙본 사용','Use dub'),()=>{
      scene.useDub = !scene.useDub; delete scene.start; delete scene.end; invalidateOutput(); void save(); paint();
    },freeze));
    if (scene.ready) addPreview(group, scene, disabled);
    return group;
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

  async function confirm(why) {
    return (await dialog({ title: t('dr.title'), why, buttons: [{ key: 'dlg.cancel' }, { key: 'reels.goYes', value: 'go' }] })) === 'go';
  }
  async function busy(message, run, onError) {
    if (state.busy || !active()) return;
    if (!prefs.token) return loginFail({ code: 'no_auth' });
    state.busy = true; say(message); paint();
    try { await run(); }
    catch (e) { say(''); await onError(e); }
    finally { state.busy = false; paint(); }
  }

  $id('b-rl-single').onclick = () => selectMode(false);
  $id('b-rl-drama').onclick = () => selectMode(true);
  $id('b-syn-drama').onclick = async () => {
    const text = $id('syn-text').value.trim().slice(0, 2000);
    openReels(); await selectMode(true);
    if (text) { $id('dr-idea').value = state.draft.idea = text; fitDrama(); await save(); }
  };
  $id('dr-idea').oninput = e => { state.draft.idea = e.target.value; void save(); };
  $id('dr-count').onchange = e => { state.draft.count = countValue(e.target.value); e.target.value = state.draft.count; void save(); };
  $id('b-dr-cast').onclick = () => pickCast();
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
    if (scene) scene.cast = state.draft.cast.map(c=>c.sid);
    await save(); paint();
  };
  $id('b-dr-idea').onclick = () => busy(labels('Claude가 아이디어를 쓰는 중…', 'Claude is suggesting an idea…'), async () => {
    const { cast, suggestions } = state.draft;
    const input = JSON.stringify({ language: prefs.lang === 'en' ? 'English' : 'Korean', characters: cast.map(x => x.who), previous: suggestions.slice(-5) });
    const answer = await aiCall('POST', '/v1/ai/text', { requestId: rlRid(), task: 'memo-drama-idea', input, maxTokens: 300 });
    if (!active()) return;
    state.draft.suggestions = [...suggestions.slice(-4), answer.text.trim().slice(0, 500)];
    await save(); say('');
  }, e => rlFail(e, 'text'));
  $id('b-dr-accept').onclick = async () => {
    const idea = state.draft.suggestions.at(-1);
    if (!idea) return;
    $id('dr-idea').value = state.draft.idea = idea;
    await save(); paint(); $id('dr-idea').focus();
  };
  $id('b-dr-write').onclick = async () => {
    const draft = state.draft, token = prefs.token, key = state.key;
    const { idea, cast, scenes } = draft;
    const currentDraft = () => active() && state.draft === draft && prefs.token === token;
    if (!idea.trim()) { say(labels('아이디어를 쓰거나 제안을 골라 주세요.', 'Write an idea or accept a suggestion.')); $id('dr-idea').focus(); return; }
    const warning = scenes.length ? labels('새 대본으로 바꾸면 현재 장면 편집본이 교체돼요. ', 'A new script replaces the current scene edits. ') : '';
    if (!(await confirm(warning + labels('Claude가 대본을 쓰고 글 AI 크레딧을 사용해요.', 'Claude will write the script and use text AI credits.')))) return;
    await busy(labels('Claude가 대본을 쓰는 중…', 'Claude is writing the script…'), async () => {
      if (!currentDraft()) return;
      const sceneCount = countValue($id('dr-count').value);
      const input = JSON.stringify({ idea, cast: cast.map(({ who, tag }, i) => ({ number: i + 1, who, sheet: tag })) });
      const answer = await aiCall('POST', '/v1/ai/text', { requestId: rlRid(), task: 'memo-drama', input, sceneCount, maxTokens: 450 + 190 * sceneCount });
      if (!currentDraft()) return;
      const parsed = JSON.parse(answer.text);
      if (parsed.some(s => !Array.isArray(s.cast) || s.cast.some(n => !Number.isInteger(n) || !cast[n-1]))) {
        return say(labels('대본의 인물 번호가 연결된 시트와 달라 기존 장면을 유지했어요.', 'A cast number did not match the linked sheets. Your scenes were kept.'));
      }
      state.draft.scenes = parsed.map(({ cast: slots, ...sceneFields }) => ({ id: rlRid(), fields: rlSceneFields(sceneFields), art: $id('rl-art').value, cast: [...new Set(slots.map(n => cast[n - 1].sid))], seconds: 6 }));
      invalidateOutput(); await save();
      for (const scene of scenes) await cleanupClip(key, scene);
      say(labels('장면별 대본과 캐릭터를 확인한 뒤 영상을 만들어 주세요.', 'Review each scene and its characters before generating video.'));
    }, e => rlFail(e, 'text'));
  };

  // One confirmed batch may join another while its videos are running.
  const work = new Map();
  const needsWork = s => !s.ready || !!s.queued || !!s.failed || !!s.request || (!s.dubbed && !!MemoDub.dialogue(s.fields.line).text);
  const locked = scene => !!scene.pending || work.has(scene);
  const labelOf = scene => {
    if (scene.pending) return labels('영상 생성 중', 'Generating video');
    if (work.has(scene)) return work.get(scene).phase;
    if (scene.queued && !scene.request) return labels('대기 중단 · 다시 시작', 'Queue paused · restart');
    if (scene.failed || scene.request) return labels('다시 시도 가능', 'Retry available');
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
      else if (s.ready) done++;
      const group = $id('dr-scenes').children[i];
      const h = group?.querySelector('summary');
      const action = group?.querySelector('button.pri');
      if (locked(s) && action) action.textContent = labelOf(s);
      if (h) h.textContent = [labels('장면 ', 'Scene ') + (i+1), labelOf(s)].filter(Boolean).join(' · ');
    });
    $id('dr-progress').hidden = !(running || queued || failed || done);
    $id('dr-progress').textContent = labels(
      '완료 '+done+'/'+scenes.length+' · 진행 '+running+' · 대기 '+queued+' · 재시도 '+failed,
      done+'/'+scenes.length+' ready · '+running+' active · '+queued+' queued · '+failed+' to retry');
  }
  async function runScenes(scenes) {
    if (state.busy || !active()) return;
    if (!prefs.token) return loginFail({code:'no_auth'});
    const key = state.key, draft = state.draft, token = prefs.token;
    scenes = scenes.filter(s=>draft.scenes.includes(s) && !locked(s));
    if (!scenes.length) return;
    const valid = () => active() && state.draft === draft && token === prefs.token;
    let released = false;
    function release() {
      if (!released) { released=true; state.busy=false; }
    }
    state.busy=true;
    say(labels('영상 제작 비용 확인 중…','Checking production costs…')); paint();
    try {
      const items = [];
      const reuse = s=>s.ready && !s.request && (s.reuseOriginal ?? !s.dubbed) && !!MemoDub.dialogue(s.fields.line).text;
      const choices = new Map((scenes.some(s=>!reuse(s) && s.cast.length) ? await rlSheetList() : []).filter(memoDramaSheet).map(r=>[r.sid,r]));
      if(!valid()) return;
      for(const s of scenes) {
        const label = labels('장면 ','Scene ')+(draft.scenes.indexOf(s)+1);
        const use = reuse(s), art = artOf(s);
        let refs;
        try { refs=use ? [] : sceneRefs(s,draft.cast,choices); }
        catch(e) { return say(label+' · '+e.message); }
        if (new Set(refs.map(x=>x?.who)).size !== refs.length) return say(label+labels(' · 같은 인물의 시트는 하나만 선택하세요.', ' · Choose one sheet per person.'));
        const blob = use ? await kv.get(clipKey(key,s)) : null;
        if (use && !blob) return say(label+' · '+t('my.gone'));
        if (!use && ['place','act','cam'].some(k=>!s.fields[k]?.trim()))
          return say(label+' · '+labels('장소·행동·카메라와 시트를 확인하세요.', 'Check place, action, camera and sheets.'));
        const text=fields.filter(k=>s.fields[k]?.trim()).map(k=>t('reels.f.'+k)+': '+s.fields[k].trim()).join('\n');
        items.push({
          id:s.id, sourceId:use ? s.sourceId || s.id : undefined, legacyRequest:s.request, label, fields:{...s.fields}, refs, text, art,
          sheetNote:use ? labels('저장한 원본 영상 사용 · 시트 변경은 적용되지 않아요.', 'Existing video · sheet changes do not apply.') : sheetSummary(s,refs.concat(draft.cast)),
          who:s.cast.length===1 ? draft.cast.find(c=>c.sid===s.cast[0])?.who : '',
          seconds:s.seconds, original:blob && new Uint8Array(await blob.arrayBuffer()),
          ask:n=>sceneAsk(text,n,refs,art),
          phase:message=>{
            if (!valid()) return;
            work.set(s,{phase:message,running:true}); progress();
          },
          failed:async (message,code)=>{
            if(!valid()) return;
            s.failed=code || 'ai_failed'; s.failureMessage=message;
            await kv.persist(key,draft);
          },
          store:async (bytes,dubbed,id)=>{
            if (!valid()) throw {code:'account_changed'};
            await kv.persist(clipKey(key,s)+(dubbed?':dub':''),new Blob([bytes],{type:'video/mp4'}));
            if (!valid()) throw {code:'account_changed'};
            s.ready=true; s.dubbed=s.useDub=dubbed;
            if (!dubbed) {
              s.sourceId=id;
              delete s.request;
              await kv.del(clipKey(key,s)+':dub');
            }
            delete s.reuseOriginal;
            delete s.failed; delete s.failureMessage; delete s.start; delete s.end;
            if (dubbed || !MemoDub.dialogue(s.fields.line).text) delete s.queued;
            invalidateOutput(); await kv.persist(key,draft);
            paint();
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
        release(); paint();
      });
    } catch(e) { if(valid()) say(e.message || e.code || 'network'); }
    finally {
      for(const s of scenes) work.delete(s);
      release(); if(valid()) paint();
    }
  }

  window.memoDramaFinished = async (job, bytes) => {
    const { key, id } = job.info.drama;
    const draft = state.key === key ? state.draft : await kv.get(key);
    const scene = draft?.scenes.find(x => x.id === id && x.pending === job.jobId);
    if (!scene) return;
    if (bytes) {
      await kv.put(clipKey(key, scene), new Blob([bytes], { type: 'video/mp4' }));
      if (!(await kv.get(clipKey(key, scene)))) throw new Error('Could not save the scene');
      scene.ready = true; scene.dubbed = scene.useDub = false; scene.sourceId = job.jobId;
      await kv.del(clipKey(key,scene)+':dub'); delete scene.failed; delete scene.failureMessage;
      delete scene.start; delete scene.end;
      if (state.key === key) invalidateOutput();
      else await kv.del(outputKey(key));
    }
    if (!bytes) scene.failed = 'video';
    delete scene.queued;
    delete scene.pending;
    await kv.set(key, draft);
    if (state.key === key) paint();
  };
  window.memoDramaOwns = key => key === draftKey();
  $id('b-dr-all').onclick = () => runScenes(state.draft.scenes.filter(x => needsWork(x) && !locked(x)));
  $id('b-dr-add').onclick = async () => {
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

  async function joinClips(clips, audio) {
    const canvas = el('canvas', { width: 720, height: 1280 });
    const ctx = canvas.getContext('2d');
    const video = el('video', { playsinline: true, preload: 'auto' });
    const outputAudio = audio.createMediaStreamDestination();
    const source = audio.createMediaElementSource(video);
    source.connect(outputAudio);
    const stream = canvas.captureStream(30);
    for (const track of outputAudio.stream.getAudioTracks()) stream.addTrack(track);
    let recorder, result, objectUrl;
    try {
      const types = ['video/mp4;codecs=avc1.42001f,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'];
      const mimeType = types.find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error('Video recording is unavailable');
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4000000 });
      const parts = [];
      recorder.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
      result = new Promise((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(parts, { type: recorder.mimeType || mimeType }));
        recorder.onerror = e => reject(e.error || new Error('Video recording failed'));
      });
      result.catch(() => {});
      for (const { blob, start, end } of clips) {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = URL.createObjectURL(blob);
        await mediaEvent(video, 'loadeddata', () => { video.src = objectUrl; });
        const stop = Math.min(video.duration, end ?? video.duration);
        if (!Number.isFinite(stop) || stop - start < 0.08) throw new Error('Invalid trim range');
        if (start > 0) await mediaEvent(video, 'seeked', () => { video.currentTime = start; });
        ctx.drawImage(video, 0, 0, 720, 1280);
        if (recorder.state === 'inactive') recorder.start(250);
        else recorder.resume();
        await video.play();
        await new Promise((resolve, reject) => {
          const deadline = performance.now() + (stop - start + 8) * 1000;
          const draw = () => {
            if (document.hidden || performance.now() > deadline || video.error) { reject(new Error('Clip playback was interrupted')); return; }
            ctx.drawImage(video, 0, 0, 720, 1280);
            if (video.currentTime >= stop || video.ended) { video.pause(); resolve(); }
            else requestAnimationFrame(draw);
          };
          requestAnimationFrame(draw);
        });
        recorder.pause();
      }
      recorder.stop();
      const blob = await result;
      if (!blob.size) throw new Error('Empty video');
      return blob;
    } finally {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      video.pause(); video.removeAttribute('src'); video.load();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      for (const track of stream.getTracks()) track.stop();
    }
  }

  $id('b-dr-export').onclick = async () => {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || !window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return say(labels('이 브라우저에서 영상 합치기를 지원하지 않아요. 최신 Chrome에서 열어 주세요.', 'This browser cannot join video clips. Open Memo in a recent Chrome browser.'));
    const audio = new Audio();
    try {
      await audio.resume();
      await busy(labels('영상을 이어 붙이는 중이에요. 이 화면을 열어 두세요.', 'Joining video clips. Keep this screen open.'), async () => {
        const key = state.key;
        const clips = await Promise.all(state.draft.scenes.map(async scene => ({ blob: await kv.get(activeClip(key, scene)), start: scene.start || 0, end: scene.end })));
        if (clips.some(x => !x.blob)) throw new Error('Missing clip');
        const result = await joinClips(clips, audio);
        if (!active()) return;
        state.output = result; await kv.put(outputKey(key), result);
        say(result.type.startsWith('video/mp4') ? labels('세로 영상이 준비됐어요.', 'Your portrait video is ready.') : labels('이 브라우저에서 WebM 영상으로 저장했어요.', 'This browser exported a WebM video.'));
      }, () => say(labels('영상을 합치지 못했어요. 각 장면을 재생해 보고 화면을 열어 둔 채 다시 시도해 주세요.', 'Could not join the clips. Check that each plays, then retry with this screen open.')));
    } finally { await audio.close(); }
  };
  const fileName = () => `nado-short-drama.${state.output.type.startsWith('video/mp4') ? 'mp4' : 'webm'}`;
  $id('b-dr-download').onclick = () => {
    if (!state.output) return;
    const link = el('a', { href: $id('dr-vid').src, download: fileName() }); document.body.append(link); link.click(); link.remove();
  };
  $id('b-dr-share').onclick = async () => {
    if (!state.output) return;
    const file = new File([state.output], fileName(), { type: state.output.type.split(';')[0] });
    if (!navigator.canShare?.({ files: [file] })) return say(labels('이 기기에서는 영상 저장 후 게시할 앱에서 파일을 선택해 주세요.', 'Save the video and upload it in your publishing app.'));
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') await problem(e); }
  };
})();
