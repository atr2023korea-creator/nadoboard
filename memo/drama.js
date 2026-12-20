'use strict';

(() => {
  const labels = (ko, en) => prefs.lang === 'en' ? en : ko;
  const $id = id => document.getElementById(id);
  const state = { key: '', draft: null, busy: false, mode: false, urls: [], output: null };
  const fields = ['place', 'who', 'act', 'cam', 'mood', 'line'];
  const draftKey = () => 'memo-drama:' + (prefs.email || 'local').toLowerCase();
  const empty = () => ({ idea: '', count: 3, cast: [], suggestions: [], scenes: [] });
  const say = message => { $id('dr-status').textContent = message; $id('dr-status').hidden = !message; };
  const button = (text, run, disabled = false, cls) => el('button', { text, class: cls, disabled, on: { click: run } });
  const clipKey = (key, scene) => `${key}:clip:${scene.id}`;
  const outputKey = key => `${key}:output`;
  const active = () => state.key === draftKey();
  const save = () => kv.set(state.key, state.draft);
  const trimValue = (value, fallback) => Number.isFinite(Number(value)) && value !== '' && value != null ? Math.max(0, Number(value)) : fallback;
  const countValue = x => Math.max(1, Math.min(10, Math.round(Number(x)) || 3));

  async function load() {
    const key = draftKey();
    if (state.key === key) return;
    state.key = key;
    state.draft = await kv.get(key) || empty();
    state.output = await kv.get(outputKey(key)) || null;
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
    if (!state.mode || !active()) return;
    const { scenes, cast, suggestions } = state.draft;
    const open = new Set([...$id('dr-scenes').querySelectorAll('details[open]')].map(x => x.dataset.id));
    for (const url of state.urls.splice(0)) URL.revokeObjectURL(url);
    $id('dr-cast').replaceChildren(...cast.map(c => button(c.tag, async () => {
      state.draft.cast = cast.filter(x => x.sid !== c.sid);
      for (const scene of scenes) scene.cast = scene.cast.filter(id => id !== c.sid);
      await save(); paint();
    }, state.busy)));
    const latest = suggestions.at(-1) || '';
    $id('dr-suggestion').hidden = !latest || latest === state.draft.idea;
    $id('dr-suggested').textContent = latest;
    $id('dr-scenes').replaceChildren(...scenes.map((scene, i) => sceneEditor(scene, i, open.has(scene.id) || !open.size && i === 0)));
    $id('dr-tools').hidden = !scenes.length;
    $id('b-dr-add').disabled = state.busy || scenes.length >= 10;
    $id('b-dr-all').disabled = state.busy || !scenes.some(s => !s.ready && !s.pending);
    $id('b-dr-export').disabled = state.busy || !scenes.length || scenes.some(s => !s.ready || s.pending);
    $id('b-dr-write').disabled = state.busy || scenes.some(s => s.pending);
    for (const id of ['b-dr-idea', 'b-dr-cast', 'b-dr-accept', 'dr-idea', 'dr-count']) $id(id).disabled = state.busy;
    paintOutput();
  }

  function sceneEditor(scene, i, open) {
    const { cast, scenes } = state.draft;
    const disabled = state.busy || !!scene.pending;
    const heading = `${labels('장면', 'Scene')} ${i + 1}${scene.pending ? ' · ' + labels('만드는 중', 'Generating') : scene.ready ? ' · ' + labels('영상 있음', 'Video ready') : ''}`;
    const form = el('div', { class: 'dr-fields' }, ...fields.map(key => {
      const input = el('textarea', { rows: key === 'act' ? 2 : 1, maxlength: 800, disabled });
      input.value = scene.fields[key];
      input.addEventListener('input', () => { scene.fields[key] = input.value; void save(); });
      return el('label', {}, t('reels.f.' + key), input);
    }));
    const duration = el('input', { type: 'number', min: 4, max: 10, value: scene.seconds, disabled, on: { change: e => {
      scene.seconds = Math.min(10, Math.max(4, Math.round(Number(e.target.value)) || 6)); e.target.value = scene.seconds; void save();
    } } });
    const selected = el('div', { class: 'row dr-actions' }, ...cast.map(c => el('label', {}, el('input', {
      type: 'checkbox', checked: scene.cast.includes(c.sid), disabled,
      on: { change: e => { scene.cast = e.target.checked ? [...scene.cast, c.sid] : scene.cast.filter(id => id !== c.sid); void save(); } },
    }), c.tag)));
    const move = delta => { const dest = i + delta; [scenes[i], scenes[dest]] = [scenes[dest], scenes[i]]; invalidateOutput(); void save(); paint(); };
    const actions = el('div', { class: 'row dr-actions' },
      button(labels('위로', 'Move up'), () => move(-1), disabled || !i),
      button(labels('아래로', 'Move down'), () => move(1), disabled || i === scenes.length - 1),
      button(labels('장면 빼기', 'Remove scene'), async () => {
        if (!(await confirm(labels('이 장면과 저장된 영상을 숏드라마에서 뺄까요?', 'Remove this scene and its saved clip from the drama?')))) return;
        state.draft.scenes = scenes.filter(x => x !== scene);
        invalidateOutput(); await save(); await kv.del(clipKey(state.key, scene)); paint();
      }, disabled || scenes.length < 2),
      button(scene.ready ? labels('이 장면 다시 만들기', 'Regenerate scene') : labels('이 장면 만들기', 'Generate scene'), () => runScenes([scene]), disabled, 'pri'));
    const group = el('details', { class: 'dr-scene', 'data-id': scene.id, open }, el('summary', { text: heading }), form, el('div', { class: 'dr-trim' }, el('label', {}, labels('영상 길이(초)', 'Duration (sec)'), duration)), selected, actions);
    if (scene.ready) addPreview(group, scene, disabled);
    return group;
  }

  async function addPreview(group, scene, disabled) {
    const clip = await kv.get(clipKey(state.key, scene));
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
    if (text) { $id('dr-idea').value = state.draft.idea = text; await save(); }
  };
  $id('dr-idea').oninput = e => { state.draft.idea = e.target.value; void save(); };
  $id('dr-count').onchange = e => { state.draft.count = countValue(e.target.value); e.target.value = state.draft.count; void save(); };
  $id('b-dr-cast').onclick = async () => {
    const cast = state.draft.cast;
    if (cast.length >= REELS.maxSheets) return say(labels('캐릭터는 최대 3명까지 연결할 수 있어요.', 'Choose up to three characters.'));
    const picked = await rlPickSheets($id('b-dr-cast'), cast.length, REELS.maxSheets, false, true);
    if (!picked || !active()) return;
    const newCast = picked.filter(x => !x.shared && !cast.some(c => c.sid === x.sid));
    state.draft.cast = [...cast, ...newCast.map(({ sid, tag, who }) => ({ sid, tag, who }))].slice(0, REELS.maxSheets);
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
    const { idea, cast, scenes } = state.draft;
    if (!idea.trim()) { say(labels('아이디어를 쓰거나 제안을 골라 주세요.', 'Write an idea or accept a suggestion.')); $id('dr-idea').focus(); return; }
    const warning = scenes.length ? labels('새 대본으로 바꾸면 현재 장면 편집본이 교체돼요. ', 'A new script replaces the current scene edits. ') : '';
    if (!(await confirm(warning + labels('Claude가 대본을 쓰고 글 AI 크레딧을 사용해요.', 'Claude will write the script and use text AI credits.')))) return;
    await busy(labels('Claude가 대본을 쓰는 중…', 'Claude is writing the script…'), async () => {
      const sceneCount = countValue($id('dr-count').value);
      const input = JSON.stringify({ idea, cast: cast.map(({ who, tag }, i) => ({ number: i + 1, who, sheet: tag })) });
      const answer = await aiCall('POST', '/v1/ai/text', { requestId: rlRid(), task: 'memo-drama', input, sceneCount, maxTokens: 450 + 190 * sceneCount });
      if (!active()) return;
      state.draft.scenes = JSON.parse(answer.text).map(({ cast: slots, ...sceneFields }) => ({ id: rlRid(), fields: sceneFields, cast: slots.map(n => cast[n - 1]?.sid).filter(Boolean), seconds: 6 }));
      invalidateOutput(); await save();
      for (const scene of scenes) await kv.del(clipKey(state.key, scene));
      say(labels('장면별 대본과 캐릭터를 확인한 뒤 영상을 만들어 주세요.', 'Review each scene and its characters before generating video.'));
    }, e => rlFail(e, 'text'));
  };

  async function runScenes(scenes) {
    let step = 'precheck';
    await busy(labels('영상 크레딧을 확인하는 중…', 'Checking video credits…'), async () => {
      const key = state.key, token = prefs.token;
      const selected = new Map((await rlSheetList()).filter(x => !x.shared).map(x => [x.sid, x]));
      const queued = [];
      for (const scene of scenes) {
        const sceneNumber = state.draft.scenes.indexOf(scene) + 1;
        if (['place', 'act', 'cam'].some(k => !scene.fields[k]?.trim())) {
          return say(labels(`장면 ${sceneNumber}의 장소·행동·카메라를 채워 주세요.`, `Fill in the place, action and camera for scene ${sceneNumber}.`));
        }
        const refs = scene.cast.map(id => selected.get(id));
        if (refs.some(x => !x)) return say(labels(`장면 ${sceneNumber}에 연결된 시트를 클라우드에서 찾지 못했어요. 시트를 다시 선택해 주세요.`, `A sheet in scene ${sceneNumber} is missing from the cloud. Choose it again.`));
        const text = fields.filter(k => scene.fields[k]?.trim()).map(k => `${t('reels.f.' + k)}: ${scene.fields[k].trim()}`).join('\n');
        const source = { form: 1, workflow: 'memo-reels', tier: 'fast', seconds: scene.seconds, aspect: '9:16' };
        const quote = await aiCall('POST', '/v1/ai/video', { ...source, prompt: text, dryRun: true, precheck: 'reels', ...(refs.length ? { memoRefCount: refs.length } : {}) });
        queued.push({ scene, sceneNumber, refs, text, source, credits: quote.credits });
      }
      const credits = queued.reduce((sum, x) => sum + x.credits, 0);
      if (!Number.isFinite(credits)) return say(labels('영상 가격을 확인하지 못했어요.', 'Could not confirm the video price.'));
      if (!(await confirm(labels(`영상 ${credits}크레딧과 장면별 프롬프트 작성 크레딧을 사용해요.`, `The videos cost ${credits} credits, plus text credits for their prompts.`)))) return say('');
      for (const { scene, sceneNumber, refs, text, source } of queued) {
        if (prefs.token !== token || !active()) return;
        step = 'precheck';
        const sheets = await Promise.all(refs.map(async ref => ({ who: ref.who, img: { type: ref.type || mime(ref.path), data: b64(await rlBytes(ref)) } })));
        const art = rlArt();
        step = 'text';
        say(labels(`장면 ${sceneNumber} 프롬프트를 쓰는 중…`, `Writing the prompt for scene ${sceneNumber}…`));
        const answer = await aiCall('POST', '/v1/ai/text', { requestId: scene.request ? scene.request + '-text' : (scene.request = rlRid()) + '-text', task: 'reels-video', input: rlAsk(text, scene.seconds, refs, art), maxTokens: 600, lang: prefs.lang });
        let prompt = answer.text.trim().replace(/^```\w*\s*|\s*```$/g, '').trim();
        if (!prompt) throw { code: 'ai_empty' };
        if (!prompt.toLowerCase().startsWith(art.toLowerCase().slice(0, 40))) prompt = `${art}. ${prompt}`;
        refs.forEach((ref, index) => { const tag = `[sheet ${index + 1}]`; if (!prompt.includes(tag)) prompt += ` ${ref.who} ${tag} follows ${tag} for face, hair and outfit.`; });
        await save();
        step = 'video';
        let job;
        try { job = await aiCall('POST', '/v1/ai/video', { ...source, requestId: scene.request, prompt, ...(sheets.length ? { sheets } : {}) }); }
        catch (e) { if (!isNet(e)) { delete scene.request; await save(); } throw e; }
        scene.pending = job.jobId;
        delete scene.request;
        await save(); paint();
        try { await bgWait(job, { kind: 'reels', drama: { key, id: scene.id } }, s => say(labels(`장면 ${sceneNumber} 영상 만드는 중 · ${s}초`, `Generating scene ${sceneNumber} · ${s}s`))); }
        catch (e) {
          if (e.code !== 'bg_later') await window.memoDramaFinished({ jobId: job.jobId, info: { drama: { key, id: scene.id } } });
          throw e;
        }
      }
      say(labels('영상이 준비됐어요. 필요한 구간만 남기고 순서를 조정할 수 있어요.', 'Your clips are ready. Trim or reorder them before joining.'));
    }, e => rlFail(e, step));
  }

  window.memoDramaFinished = async (job, bytes) => {
    const { key, id } = job.info.drama;
    const draft = state.key === key ? state.draft : await kv.get(key);
    const scene = draft?.scenes.find(x => x.id === id && x.pending === job.jobId);
    if (!scene) return;
    if (bytes) {
      await kv.put(clipKey(key, scene), new Blob([bytes], { type: 'video/mp4' }));
      if (!(await kv.get(clipKey(key, scene)))) throw new Error('Could not save the scene');
      scene.ready = true;
      delete scene.start; delete scene.end;
      if (state.key === key) invalidateOutput();
      else await kv.del(outputKey(key));
    }
    delete scene.pending;
    await kv.set(key, draft);
    if (state.key === key) paint();
  };
  window.memoDramaOwns = key => key === draftKey();
  $id('b-dr-all').onclick = () => runScenes(state.draft.scenes.filter(x => !x.ready && !x.pending));
  $id('b-dr-add').onclick = async () => {
    const scene = { id: rlRid(), fields: Object.fromEntries(fields.map(key => [key, ''])), cast: [], seconds: 6 };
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
        const clips = await Promise.all(state.draft.scenes.map(async scene => ({ blob: await kv.get(clipKey(key, scene)), start: scene.start || 0, end: scene.end })));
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
