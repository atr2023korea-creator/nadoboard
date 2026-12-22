'use strict';
// Presentation only. All generation, clip selection, authorization and persistence belong to drama.js.
(() => {
  const get = id => document.getElementById(id);
  const panel = get('dr-panel'), view = get('v-reels'), preview = get('du-preview');
  const keys = 'idea settings script sample write produce choose edit restore pause paused cost quote remove'.split(' ');
  const translations = {
    ko: '어떤 이야기를 찍을까요?|추천 설정|전체 대본|대표 장면|대본과 대표 장면 만들기|전체 영상 만들기|이 장면을 대표로 선택|이 장면 수정|기존 대본으로 돌아가기|다음 장면부터 멈추기|진행 중인 장면까지만 만들어요.|대본에 글 AI 크레딧을 써요. 대표 영상 비용은 따로 확인해요.|제작 전 목소리와 예상 비용을 확인해요.|시트 연결 해제',
    en: 'What’s your story?|Settings|Script|Featured scene|Create script and featured scene|Make the full video|Use this as the featured scene|Edit scene|Return to previous script|Stop before next scene|Finishing active scenes only.|The script uses text AI credits. Approve video costs separately.|Check voices and estimated cost before production.|Unlink sheet',
    ja: 'どんな物語にしますか？|おすすめ設定|台本|代表シーン|台本と代表シーンを作る|動画全体を作る|このシーンを代表にする|シーンを編集|前の台本に戻る|次のシーンから停止|進行中のシーンのみ完了します。|台本には文章AIのクレジットを使います。動画の費用は別途確認します。|制作前に声と見積もりを確認します。|シートの連携を解除',
    es: '¿Qué historia quieres contar?|Ajustes|Guion|Escena principal|Crear guion y escena principal|Crear el vídeo completo|Elegir como escena principal|Editar escena|Volver al guion anterior|Parar antes de la siguiente escena|Solo se terminarán las escenas en curso.|El guion usa créditos de texto. El coste del vídeo se aprueba por separado.|Revisa las voces y el coste estimado antes de generar.|Desvincular ficha',
    'zh-CN': '你想拍什么故事？|推荐设置|完整剧本|代表场景|生成剧本和代表场景|制作完整视频|选为代表场景|编辑场景|返回上一版剧本|从下一幕开始暂停|仅完成制作中的场景。|剧本消耗文本 AI 点数，视频费用需另行确认。|制作前请确认声音和预计费用。|解除角色表关联',
    'zh-TW': '你想拍什麼故事？|建議設定|完整劇本|代表場景|建立劇本和代表場景|製作完整影片|選為代表場景|編輯場景|返回先前的劇本|從下一幕開始暫停|只完成製作中的場景。|劇本會使用文字 AI 點數，影片費用另行確認。|製作前請確認聲音和預估費用。|解除角色表連結',
    fr: 'Quelle histoire raconter ?|Réglages|Scénario|Scène principale|Créer le scénario et la scène principale|Créer la vidéo complète|Choisir cette scène|Modifier la scène|Revenir au scénario précédent|Arrêter avant la scène suivante|Seules les scènes en cours seront terminées.|Le scénario utilise des crédits de texte. Le coût vidéo est à approuver séparément.|Vérifiez les voix et le coût estimé avant la création.|Dissocier la fiche',
    pt: 'Qual é a sua história?|Configurações|Roteiro|Cena principal|Criar roteiro e cena principal|Criar vídeo completo|Usar como cena principal|Editar cena|Voltar ao roteiro anterior|Parar antes da próxima cena|Só as cenas em andamento serão finalizadas.|O roteiro usa créditos de texto. O custo do vídeo é confirmado à parte.|Verifique as vozes e o custo estimado antes de criar.|Desvincular ficha',
    de: 'Welche Geschichte erzählen Sie?|Einstellungen|Drehbuch|Hauptszene|Drehbuch und Hauptszene erstellen|Ganzes Video erstellen|Als Hauptszene festlegen|Szene bearbeiten|Zum letzten Drehbuch|Vor der nächsten Szene stoppen|Nur laufende Szenen werden fertiggestellt.|Das Drehbuch verbraucht Text-KI-Credits. Videokosten separat bestätigen.|Stimmen und Kostenschätzung vor der Produktion prüfen.|Zuordnung entfernen',
    ru: 'Какую историю снять?|Настройки|Сценарий|Главная сцена|Создать сценарий и главную сцену|Создать всё видео|Сделать главной сценой|Изменить сцену|К прошлому сценарию|Остановить до следующей сцены|Завершатся только текущие сцены.|Сценарий расходует кредиты на текст. Стоимость видео подтверждается отдельно.|Проверьте голоса и расчёт стоимости до создания.|Отвязать карточку',
    it: 'Che storia vuoi raccontare?|Impostazioni|Copione|Scena principale|Crea copione e scena principale|Crea il video completo|Usa come scena principale|Modifica scena|Torna al copione precedente|Ferma prima della prossima scena|Saranno completate solo le scene in corso.|Il copione usa crediti di testo. Il costo del video si conferma a parte.|Controlla voci e costo stimato prima della produzione.|Scollega scheda',
    ar: 'ما قصتك؟|الإعدادات|النص الكامل|المشهد الرئيسي|إنشاء النص والمشهد الرئيسي|إنشاء الفيديو الكامل|تعيين مشهد رئيسي|تعديل المشهد|الرجوع إلى النص السابق|التوقف قبل المشهد التالي|ستكتمل المشاهد الجارية فقط.|يستهلك النص رصيد الكتابة. تُعتمد تكلفة الفيديو بشكل منفصل.|راجع الأصوات والتكلفة التقديرية قبل الإنتاج.|إلغاء ربط البطاقة',
    id: 'Apa ceritamu?|Pengaturan|Naskah|Adegan utama|Buat naskah dan adegan utama|Buat video lengkap|Jadikan adegan utama|Edit adegan|Kembali ke naskah sebelumnya|Berhenti sebelum adegan berikutnya|Hanya adegan yang sedang berjalan akan diselesaikan.|Naskah memakai kredit AI teks. Biaya video dikonfirmasi terpisah.|Periksa suara dan perkiraan biaya sebelum membuat video.|Lepaskan lembar',
    vi: 'Bạn muốn kể chuyện gì?|Cài đặt|Kịch bản|Cảnh chính|Tạo kịch bản và cảnh chính|Tạo toàn bộ video|Chọn làm cảnh chính|Sửa cảnh|Quay lại kịch bản trước|Dừng trước cảnh tiếp theo|Chỉ hoàn thành các cảnh đang xử lý.|Kịch bản dùng tín dụng AI văn bản. Chi phí video được duyệt riêng.|Kiểm tra giọng nói và chi phí ước tính trước khi tạo.|Bỏ liên kết',
    th: 'อยากเล่าเรื่องอะไร|การตั้งค่า|บททั้งหมด|ฉากหลัก|สร้างบทและฉากหลัก|สร้างวิดีโอเต็ม|ตั้งเป็นฉากหลัก|แก้ไขฉาก|กลับไปบทก่อนหน้า|หยุดก่อนฉากถัดไป|ทำเฉพาะฉากที่กำลังสร้างให้เสร็จ|บทใช้เครดิต AI ข้อความ ค่าใช้จ่ายวิดีโอต้องยืนยันแยกต่างหาก|ตรวจสอบเสียงและค่าใช้จ่ายโดยประมาณก่อนสร้าง|ยกเลิกการเชื่อมโยง',
    hi: 'आपकी कहानी क्या है?|सेटिंग|पटकथा|मुख्य दृश्य|पटकथा और मुख्य दृश्य बनाएँ|पूरा वीडियो बनाएँ|मुख्य दृश्य चुनें|दृश्य बदलें|पिछली पटकथा पर लौटें|अगले दृश्य से पहले रोकें|केवल चालू दृश्य पूरे होंगे।|पटकथा में टेक्स्ट क्रेडिट लगते हैं। वीडियो के खर्च की अलग से पुष्टि करें।|बनाने से पहले आवाज़ और अनुमानित खर्च देखें।|शीट हटाएँ'
  };
  const label = key => (translations[uiLang] || translations.en).split('|')[keys.indexOf(key)];
  const text = (id, value) => { const node=get(id); if (node.textContent !== value) node.textContent=value; };
  const sceneName = i => t('ui.590')+' '+(i+1);
  const seconds = n => n+(uiLang==='ko'?'초':uiLang==='ja' || uiLang.startsWith('zh')?'秒':'s');
  const clock = n => Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
  const local = (ko,en) => uiLang==='ko' ? ko : en;
  function title(){
    if (!view.hidden) text('h-title',t(panel.hidden?'reels.title':'dr.title'));
  }
  function duration(){
    const video=get('dr-vid');
    const measured=model.output && Number.isFinite(video.duration);
    const estimate=model.scenes.reduce((n,s)=>n+Math.max(0,(s.end ?? s.seconds ?? 0)-(s.start||0)),0);
    text('du-time',panel.dataset.step==='draft' ? '' : (measured?'':'≈ ')+clock(Math.round(measured?video.duration:estimate))+' · 9:16');
  }
  get('dr-vid').addEventListener('loadedmetadata',()=>{ if (model) duration(); });
  let redoMark=0;
  let model, selection, changing=false, running=false, pendingClip=0, objectURL='', clipKey='', stripKey='';
  function clearPreview() {
    ++pendingClip;
    clipKey='';
    if (objectURL) URL.revokeObjectURL(objectURL);
    objectURL='';
    if (preview.hasAttribute('src')) { preview.pause(); preview.removeAttribute('src'); preview.load(); }
    preview.hidden=true;
  }
  async function showClip(i) {
    const s=model.scenes[i];
    if (!s?.ready || model.stale.includes(i) || model.output || model.changed || model.freeze || model.running.includes(i) || panel.hidden || view.hidden) return clearPreview(); // 12-22 도는 장면만 막음
    const key=JSON.stringify([s.id,s.useDub,s.sourceId,s.rendered,s.start,s.end]);
    if (key===clipKey) return;
    clearPreview();
    const token=pendingClip;
    clipKey=key;
    const blob=await window.MemoDrama.preview(i).catch(()=>null);
    if (token!==pendingClip || view.hidden || panel.hidden) return;
    if (!blob?.size) { clipKey=''; return; }
    objectURL=URL.createObjectURL(blob);
    preview.src=objectURL;
    preview.hidden=false;
    preview.setAttribute('aria-label',sceneName(i));
  }
  function selected() {
    const found=model.scenes.findIndex(s=>s.id===selection);
    return found<0 ? model.lead : found;
  }
  function sceneSummary(s,i) {
    const group=get('dr-scenes').children[i], summary=group?.querySelector('summary');
    if (!summary || group.dataset.id!==String(s.id)) return;
    let head=summary.querySelector('.dr-scene-name');
    if (!head) {
      head=el('span',{class:'dr-scene-name',text:summary.textContent});
      summary.replaceChildren(head,el('span',{class:'dr-scene-excerpt',dir:'auto'}),el('span',{class:'dr-scene-line',dir:'auto'}),svg('pen'));
    }
    const f=s.fields;
    const description=summary.querySelector('.dr-scene-excerpt');
    const dialogue=summary.querySelector('.dr-scene-line');
    const note=[i===model.lead?label('sample'):'',model.stale.includes(i)?t('ui.598'):'',seconds(s.seconds)].filter(Boolean).join(' · ');
    head.dataset.duration=' · '+note;
    description.textContent=f.act||f.situation||f.place||'';
    dialogue.textContent=f.line || '';
    group.toggleAttribute('data-selected',s.id===selection);
  }
  function monitor(){
    const {scenes,lead,output,freeze}=model, i=selected(), s=scenes[i];
    get('du-feature').hidden=output;
    get('du-redo').hidden=output || !s;
    get('du-strip').hidden=output;
    const busyHere=freeze || (model.running || []).includes(i); // 12-22 장면 단위 잠금
    get('du-choose').hidden=output || i===lead || busyHere;
    if (!s || output) return clearPreview();
    const f=s.fields;
    text('du-number', [i===lead?label('sample'):'',sceneName(i),seconds(s.seconds)].filter(Boolean).join(' · '));
    text('du-location',f.place || f.who || '');
    text('du-action',f.act || f.situation || '');
    text('du-line',f.line || '');
    text('du-choose',label('choose'));
    get('du-edit').replaceChildren(svg('pen'),label('edit'));
    get('du-edit').hidden=false; // 고른 장면의 고치기 (만드는 중이어도 열어 볼 수 있음, 칸은 그 장면만 잠김)
    get('du-redo').hidden=false;
    const mark=++redoMark;
    for (const [id,kind] of [['du-relip','relip'],['du-redub','redub'],['du-drop','drop']]) window.MemoDrama.redoWhy(i,kind).then(why=>{
      if (mark!==redoMark) return;
      get(id).classList.toggle('dim',!!why); get(id).setAttribute('aria-disabled',why?'true':'false');
    }).catch(()=>{});
    const strip=get('du-strip');
    const run=model.running || [];
    const steps=model.steps || [];
    const key=JSON.stringify([uiLang,lead,scenes.map(a=>[a.id,a.seconds,a.ready,a.failed]),model.stale,run,steps]);
    if (key!==stripKey) {
      stripKey=key;
      strip.replaceChildren(...scenes.map((scene,j)=>{
        const on=run.includes(j); // 12-22 도는 장면 칸: 진행 표시(단계 글·움직이는 막대)와 말풍선
        const item=el('button',{'aria-label':[sceneName(j),seconds(scene.seconds),on ? steps[j] || t('redo.run') : ''].filter(Boolean).join(' · '),class:on ? 'run' : '',...(on ? {'data-tip-key':'tip.drRunCell'} : {})},el('strong',{},...(scene.ready&&!model.stale.includes(j)?[svg('play')]:[]),String(j+1).padStart(2,'0')),
          el('small',{text:on ? steps[j] || t('redo.run') : clock(scene.seconds),class:on ? 'du-run-step' : '',dir:on ? 'auto' : 'ltr'}),...(on ? [el('i',{class:'du-run-bar'})] : []));
        item.onclick=()=>{selection=scene.id; openRow(scene.id); updateScene();}; // 12-22 위 칸을 고르면 아래 목록도 같은 장면을 펼침
        return item;
      }));
    }
    [...strip.children].forEach((node,j)=>node.setAttribute('aria-pressed',String(i===j)));
    void showClip(i);
  }
  /* 12-22 대표님 "위에서 영상 선택하면 아래에 대본에서 똑같이 열려야 하는데 안된다": 위 장면 칸은 고른 장면(selection)만 바꾸고 아래 목록(details)은 그대로 두었다
     (목록 → 위 칸 방향만 toggle 로 이어져 있었음) → 같은 장면을 펼치고 다른 장면은 접음. 화면은 옮기지 않고, 그 줄이 화면 아래에 걸쳐 있을 때만 다 보이게 */
  function openRow(id){
    const list=get('dr-scenes'), rows=[...list.children];
    for (const g of rows) { const on=g.dataset.id===String(id); if (g.open!==on) g.open=on; }
    const row=rows.find(g=>g.dataset.id===String(id)); if (!row) return;
    const r=row.getBoundingClientRect();
    if (r.top>=0 && r.top<innerHeight && r.bottom>innerHeight) row.scrollIntoView({block:'nearest'});
  }
  function updateScene(){
    model.scenes.forEach(sceneSummary);
    if (!get('du-monitor').hidden) monitor();
    else clearPreview();
  }

  function action(){
    const {phase,freeze,ready,output,remaining,canPause,paused,lead,scenes}=model;
    const btn=get('du-next'), engine=window.MemoDrama;
    let note='', name='', fn;
    const run=model.running || [];
    if (canPause && !paused) { // 12-22: 도는 중이면 큰 버튼은 [멈추기]
      name=label('pause'); fn=()=>engine.pause();
    } else if (freeze || (paused && run.length)) {
      name=t('ui.591');
      if (paused) note=label('paused');
    } else if ((phase==='draft' || changing) && run.length) {
      name=t('ui.591'); // 장면이 도는 동안 대본 다시 쓰기는 막음
    } else if (phase==='draft' || changing) {
      name=label('write'); note=label('cost');
      if (get('dr-idea').value.trim()) fn=()=>engine.writeAndSample();
    } else if (output) {
      name=t('dr.download'); fn=()=>get('b-dr-download').click();
    } else if (ready) {
      name=t('dr.export'); fn=()=>get('b-dr-export').click();
    } else if ((phase==='sample' && run.includes(lead)) || (phase==='review' && !remaining && run.length)) {
      name=t('ui.591'); // 그 장면(들)이 도는 중 · 다른 장면 버튼은 위에서 그대로
    } else if (phase==='sample') {
      name=scenes[lead]?.failed || scenes[lead]?.queued || scenes[lead]?.request ? t('ui.597') : local('대표 장면 만들기',t('dub.go')+' · '+label('sample'));
      note=label('quote'); fn=()=>engine.makeSample(lead);
    } else {
      name=scenes.some(s=>s.queued&&!s.failed&&!s.request)?t('stop.resume'):scenes.some(s=>s.request||s.failed||s.queued)?t('dr.all'):label('produce'); // 12-22 멈춘 뒤 [이어서 만들기]
      note=local('대표 장면 재사용 · 남은 '+remaining+'장면만 제작 · 비용 확인 후 진행',t('dr.all')+' ('+remaining+') · '+label('quote'));
      fn=()=>engine.makeRemaining();
    }
    text('du-cost',note); get('du-cost').hidden=!note;
    text('du-next',name); btn.hidden=false; btn.disabled=!fn || (running&&!canPause);
    btn.onclick=async()=>{
      if (!fn || btn.disabled) return;
      if (canPause) return fn();
      running=true; btn.disabled=true;
      try { await fn(); } catch (e) { await problem(e); }
      finally { running=false; if (model) action(); }
    };
  }
  function render(next) {
    const prev=model;
    const fresh=!prev || prev.draft!==next.draft || prev.scenes!==next.scenes;
    model=next;
    const {draft,scenes,lead,phase,freeze,changed}=model;
    if (fresh || (prev?.lead!==lead && !panel.querySelector('.dr-scene:focus-within'))) {
      selection=scenes[lead]?.id;
      changing=false;
      clearPreview();
    }
    if (!scenes.some(s=>s.id===selection)) selection=scenes[lead]?.id;
    const entry=phase==='draft'||changing;
    const step=entry?'draft':phase;
    const previous=panel.dataset.step;
    panel.dataset.step=step;
    title();
    panel.querySelector('.du-grid').hidden=false;
    panel.querySelector(':scope > .du-title').hidden=false;
    const advance=previous!==step && !panel.querySelector('.dr-scene:focus-within') && !get('du-settings').contains(document.activeElement);
    if (advance) {
      get('du-settings').open=false;
      view.scrollTop=0;
    }
    text('du-title',entry?label('idea'):phase==='save'?t('ui.631'):phase==='render'?t('ui.619'):label('script'));
    duration();
    text('du-count',get('dr-idea').value.length+' / 2,000');
    get('du-input').hidden=!entry;
    get('du-monitor').hidden=entry;
    get('du-script').hidden=entry;
    get('du-restore').hidden=!entry || !scenes.length || freeze || !!model.locked;
    text('du-restore',label('restore'));
    get('du-change').disabled=freeze;
    get('du-options').replaceChildren(svg('gear'),label('settings'));
    const count=entry?draft.count:scenes.length;
    const length=entry?count*6:scenes.reduce((n,s)=>n+Number(s.seconds||0),0);
    const summary=local(count+'장면 · 약 '+length+'초 · '+(draft.cast.length?'시트 '+draft.cast.length+'개':'시트 없음'),
      count+' × 9:16 · ≈ '+seconds(length)+' · '+t('dr.cast')+' ('+draft.cast.length+')');
    text('du-summary',summary);
    get('du-change').replaceChildren(svg('pen'),local('메모 수정',t('dr.idea')));
    get('du-previous').hidden=!model.hasPrevious;
    get('du-previous').disabled=freeze || !!model.locked;
    text('du-previous',t('dr.hist.btn',{n:model.histN||0})); // 12-22 이전 대본 여러 개
    text('du-guide-title',local('다음은 대본과 대표 장면 확인',label('script')+' · '+label('sample')));
    text('du-guide-text',local('대본을 읽고 대표 영상 한 장면을 먼저 보세요. 마음에 들면 나머지 장면을 한 번에 만들 수 있어요.',t('ui.618')));
    get('du-guide').hidden=!entry;
    text('du-script-title',t('ui.590')+' ('+scenes.length+')');
    for (const b of get('dr-cast').querySelectorAll('.dr-card-del')) { // 12-22 카드 안 [빼기]
      b.setAttribute('aria-label',label('remove')+' · '+b.textContent);
      if (!b.querySelector('svg')) b.append(svg('off'));
    }
    updateScene();
    action();
  }
  get('du-change').onclick=()=>{
    changing=true; render(model);
    view.scrollTop=0;
    get('dr-idea').focus({preventScroll:true});
  };
  get('du-restore').onclick=()=>{
    changing=false;
    if (model.changed) window.MemoDrama.restoreInput();
    else render(model);
  };
  get('du-previous').onclick=()=>window.MemoDrama.restorePrevious().catch(problem);
  get('du-edit').onclick=()=>{
    const editor=get('dr-scenes').children[selected()];
    if (!editor) return;
    editor.open=true;
    editor.querySelector('summary').focus({preventScroll:true});
    editor.scrollIntoView({block:'start'});
  };
  get('du-choose').onclick=()=>window.MemoDrama.setLead(selected());
  get('du-relip').onclick=()=>window.MemoDrama.redo(selected(),'relip').catch(problem);
  get('du-redub').onclick=()=>window.MemoDrama.redo(selected(),'redub').catch(problem);
  get('du-drop').onclick=()=>window.MemoDrama.drop(selected()).then(id=>{ if (id) { selection=id; if (model) updateScene(); } }).catch(problem); // 12-22 장면 영상 버리기
  get('dr-scenes').addEventListener('toggle',event=>{
    const row=event.target;
    if (!row.open || !row.matches('.dr-scene') || !model || row.parentElement!==get('dr-scenes')) return;
    selection=row.dataset.id;
    for (const other of get('dr-scenes').children) if (other!==row) other.open=false;
    updateScene();
  },true);
  panel.addEventListener('play',event=>{
    for (const v of panel.querySelectorAll('video')) if (v!==event.target && !v.paused) v.pause();
  },true);
  if (window.ResizeObserver) new ResizeObserver(()=>{
    view.style.setProperty('--du-foot',get('du-dock').offsetHeight+'px');
  }).observe(get('du-dock'));
  const visibility=new MutationObserver(()=>{
    title();
    if (panel.hidden||view.hidden) {
      clearPreview();
      panel.querySelectorAll('video').forEach(v=>v.pause());
    } else if (model && !get('du-monitor').hidden) monitor();
  });
  for (const target of [panel,view]) visibility.observe(target,{attributes:true,attributeFilter:['hidden']});
  function reset(){
    model=null;
    selection=null;
    changing=false;
    clearPreview();
    panel.querySelector('.du-grid').hidden=true;
    panel.querySelector(':scope > .du-title').hidden=true;
    get('du-next').disabled=true;
    get('du-next').hidden=true;
    get('du-cost').hidden=true;
  }
  window.MemoDramaUI={render,reset,refresh(){ if (model) render(model); }};
})();
