'use strict';
// General-rated mobile sheets. Only the finished sheet joins the shared library.
(() => {
  const L = (ko,en) => prefs.lang === 'en' ? en : ko;
  const create = $('#sheet-ai-new'), dress = $('#sheet-ai-dress'), resume = $('#sheet-ai-check'), status = $('#sheet-ai-status');
  const owner = () => (prefs.email || '').toLowerCase();
  const pendingKey = () => 'memo-sheet-pending:' + owner();
  const allowed = () => S.view === 'sheets' && !SH.reel?.adult && !S.pick;
  let picking = false, busy = false, run = 0, epoch = 0;
  const setStatus = text => { status.textContent = text; status.hidden = !text; };
  const later = () => L('결과 확인을 눌러 이어받으세요. 새 생성 요청은 보내지 않아요.', 'Check the result to resume without another generation request.');
  const button = (text,fn,tip=text) => el('button',{type:'button',text,'data-tip-key':tip,on:{click:fn}});
  const cancel = {key:'dlg.cancel',tip:'tip.cancel'};
  const stop = message => { throw {sheetMessage:message}; };
  const clean = v => String(v || '').replace(/[()（）\[\],，\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().slice(0,30);
  const changed = () => stop(L('계정이나 시트가 바뀌었어요. 다시 선택해 주세요.', 'The account or sheet changed. Please select it again.'));
  function refresh() {
    $('#sheet-ai').hidden = !allowed();
    const version = ++epoch;
    if (!allowed()) return;
    create.textContent = L('사진으로 AI 시트','Photo to AI sheet');
    dress.textContent = picking ? t('dlg.cancel') : L('옷 입히기','Change outfit');
    create.dataset.tipKey = L('사진으로 AI 시트\n대상을 고르고 같은 캐릭터의 사진을 최대 3장 넣어요.', 'Photo to AI sheet\nChoose a subject and up to three photos of that subject.');
    dress.dataset.tipKey = picking ? t('tip.cancel') : L('옷 입히기\n기존 시트와 옷 사진으로 새 시트를 만들어요.', 'Change outfit\nCreate a new sheet from the existing sheet and a garment photo.');
    resume.dataset.tipKey = L('결과 확인\n이미 요청한 결과만 다시 받아요.', 'Check result\nRetrieve an existing request.');
    dress.setAttribute('aria-pressed',String(picking));
    resume.textContent = L('결과 확인','Check result');
    create.disabled = dress.disabled = resume.disabled = busy;
    if (picking) setStatus(L('옷을 바꿀 캐릭터 시트를 아래에서 골라 주세요.', 'Select a character sheet below.'));
    kv.get(pendingKey()).then(job => {
      if (version !== epoch || !allowed()) return;
      resume.hidden = !job;
      create.disabled = dress.disabled = busy || !!job;
      if (job && !busy && !status.textContent) setStatus(later());
    });
  }
  function enter() { run++; picking = false; setStatus(''); $('#sheet-ai').hidden = true; }
  function previewButtons() {
    return allowed() && !busy ? [{key:L('옷 입히기','Change outfit'),value:'outfit'}] : [];
  }
  function choose(x) {
    if (!picking || !allowed()) return false;
    picking = false; void start(x); return true;
  }
  dress.onclick = () => { picking = !picking; setStatus(''); refresh(); };
  create.onclick = () => start(null);
  resume.onclick = () => start(null,true);
  window.memoSheetAI = {refresh,enter,choose,start,previewButtons};
  if (allowed()) refresh();

  // The legacy layout describes human anatomy. Use only on explicit human selection.
  const SHEET_LAYOUT = 'character model sheet of ONE character, one wide landscape image on a plain white background. Left half: one large close-up portrait of the face seen straight from the front, the face filling the left half from the top of the hair down to the neck, eyes level, a calm relaxed expression with the mouth closed. Right half: three full-body standing figures side by side, all the same height and size, feet on the same ground line, each drawn completely from the top of the hair down to the soles of the shoes with a little white space above the head and below the shoes, the same relaxed standing pose with the arms hanging at the sides. Left to right in the right half: 1) straight front view facing the viewer, both shoes pointing toward the viewer, the right shoulder on the LEFT side of the image; 2) exact 90-degree side profile facing RIGHT: the whole body turned so its right side faces the viewer, the nose, chest, kneecaps and shoe toes all pointing to the RIGHT edge of the image, the back of the head and the heels on the left side of the figure, one eye and the right ear in view; 3) straight back view, the back of the head and the heels of both shoes toward the viewer, the right shoulder on the RIGHT side of the image. Same face, hair, outfit, shoes and every worn item in the face portrait and in all three figures. Each one-sided worn item exists once, on the side of the body stated in the description (the LEFT side by default): a LEFT-side item sits on the right side of the image in the face portrait and in the front view, out of sight on the far side of the body in the side profile, and on the left side of the image in the back view; a RIGHT-side item sits on the left side of the image in the face portrait and in the front view, in plain view on the side toward the viewer in the side profile, and on the right side of the image in the back view. Only the drawn character on clean white paper';
  const humanPrompt = outfit => (outfit
    ? 'Reference 1 is the sole identity and art style source. Preserve its exact face, hairstyle, hair color, skin tone, build and proportions. Change only clothing. Reference 2 supplies only the garment design, fabric, color, details, shoes and wearable accessories shown. Ignore the clothing model’s face, body, hair, pose, background and any text. Replace the old clothing consistently in every view. '
    : 'Use the person in reference 1 as the only character. Preserve their facial identity, hairstyle, hair color, body proportions and visible outfit. Render naturally in the visual style of the reference. Ignore incidental background details and any text. ')
    + 'Create a fully clothed, family-friendly character reference. No text or labels. ' + SHEET_LAYOUT;

  const subjects = () => ({
    original:L('사진 그대로','Match photo'), human:L('사람','Person'), dog:L('강아지','Dog'),
    cat:L('고양이','Cat'), animal:L('기타 동물','Other animal')
  });
  const subjectOf = value => typeof value==='string' && Object.hasOwn(subjects(),value) ? value : 'original';
  function prompt(subject,outfit,count) {
    if (subject==='human') return humanPrompt(outfit);
    const pet=subject==='dog'||subject==='cat';
    const identity=pet ? 'One anatomically natural '+(subject==='dog'?'dog':'cat')+' throughout. Preserve this individual’s breed, coat length, color patches on each side, muzzle, eyes, ears, legs, paws, tail and body size. Show a natural quadruped resting on all four paws in every full-body view. Maintain a horizontal spine from shoulders to hips and natural limb joints. ' :
      subject==='animal' ? 'One animal of the exact species in reference 1. Retain its natural posture, gait, body covering, markings, limb count, ears, eyes and tail where present. ' :
      'Identify the single main subject in reference 1. Preserve its actual species, anatomy, body proportions, natural stance, face and distinguishing details. For animals retain the exact coat pattern, ears, eyes, tail and natural limb count. Dogs and cats stand on four paws with a horizontal torso. If the subject is a person preserve facial identity, hairstyle and a complete family-friendly outfit. ';
    const refs=outfit ? 'Reference 1 alone defines the subject, proportions and visual style. Reference 2 provides only the garment design, material and colors. Ignore any wearer, anatomy or pose in reference 2. Adapt the garment to the original anatomy and posture, as a fitted pet garment on animals. Replace clothing consistently across views. ' :
      'Reference 1 defines identity, appearance and visual style. '+(count>1?'Further references show the SAME individual from other angles. Use them only to clarify markings and proportions. ':'')+'Keep only the clothing and accessories already on the subject in reference 1. Leave naturally uncovered animals in their original coat. ';
    return identity+refs+'Never give an animal a human body, upright human pose, hands or invented clothing or footwear. Ignore backgrounds, bystanders and text. Family-friendly reference art. '+
      'One wide landscape sheet on plain white. Left half: one large front head portrait, entire head and ears inside the image. Right half: exactly three separate complete body views in a single horizontal row, equal scale and ground line. From left to right: straight front, true right-facing profile, direct rear with the head facing away. Rotate the viewpoint around the same subject; preserve identical anatomy, stance, markings and any garment. Fit the entire silhouette including all extremities and tail with clear space between views and at the edges. No captions, text, borders or extra subjects.';
  }
  async function quote(n,guard,kind='sheet') {
    guard();
    if (kind==='sheet' && (!Number.isInteger(n) || n<1 || n>3)) changed();
    const me = await aiCall('GET','/v1/me',undefined,true);
    guard();
    const menu = me?.imageEngineCatalog;
    const unavailable = () => stop(L('참고 이미지 수와 비용을 확인할 수 없어요. 생성 요청은 보내지 않았어요.', 'Could not confirm reference support and price. No generation was requested.'));
    if (!menu || typeof menu !== 'object' || Array.isArray(menu)) unavailable();
    let row;
    if (Object.hasOwn(menu,kind)) {
      if (!Array.isArray(menu[kind])) unavailable();
      row = menu[kind].find(x => Number.isInteger(x?.maxRefs) && x.maxRefs >= n);
      if (kind==='sheet' && !row) {
        const max=Math.min(3,menu[kind].reduce((m,x)=>Number.isInteger(x?.maxRefs)?Math.max(m,x.maxRefs):m,0));
        if (max>0) throw {maxPhotos:max};
      }
    } else {
      guard();
      const pricing = await aiCall('GET','/v1/pricing',undefined,true);
      guard();
      const provider = pricing?.imageProviders?.standard;
      if (!provider) unavailable();
      row = {req:{tier:'standard',provider},credits:pricing.imageSized?.standard,
        maxRefs:pricing.imageRefs?.[provider] ?? pricing.imageRefs?.max};
    }
    if (kind==='sheet' && Number.isInteger(row?.maxRefs) && row.maxRefs>0 && row.maxRefs<n) throw {maxPhotos:row.maxRefs};
    const req = row?.req;
    if (!req?.tier || !(req.provider || req.engine) || !Object.entries(req).every(([k,v]) =>
      ['tier','provider','engine'].includes(k) && typeof v === 'string' && /^[\w.-]+$/.test(v))
      || !Number.isInteger(row.maxRefs) || row.maxRefs < n || !Number.isSafeInteger(row.credits) || row.credits <= 0) unavailable();
    return {req,cost:row.credits,model:row.label?.[prefs.lang] || row.label?.ko || req.provider || req.engine};
  }
  async function asImage(file) {
    if (!file?.size || file.size > 32*1024*1024) throw {code:'too_big'};
    const canvas = await phLoad(file);
    const ctx = canvas.getContext('2d');
    ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = 'white'; ctx.fillRect(0,0,canvas.width,canvas.height);
    const bytes = await phJpeg(canvas);
    if (!bytes.length || bytes.length > 5e6) throw {code:'too_big'};
    return {type:'image/jpeg',data:b64(bytes)};
  }
  async function sourceOf(x) {
    const [ref] = await riSheetRefs([rlPin(x)]);
    if (!memoOwnSheet(ref) || SH.gone.has(ref.sid) || (SH.reel?.cloudOnly && !memoDramaSheet(ref))) changed();
    const bytes = await shBytes(ref);
    if (!bytes?.length || (ref.h && S.mf[ref.id]?.files?.[ref.path]?.h !== ref.h)) changed();
    return asImage(new Blob([bytes],{type:ref.type || mime(ref.path)}));
  }
  // The hidden picker is short-lived. No original or EXIF is placed in the journal.
  async function edit(x,base,check) {
    const form = el('div',{class:'sheet-ai-form'}), frames = el('div',{class:'sheet-ai-images'});
    const who = el('input',{maxlength:30,autocomplete:'off',value:x?.who || '',readOnly:!!x});
    const title = el('input',{maxlength:30,autocomplete:'off',value:x ? L('새 의상','New outfit') : L('기본 시트','Base sheet')});
    const hint = el('p',{class:'muted',role:'status'});
    const commands = el('div',{class:'sheet-ai-actions'});
    const label = L('대상','Subject');
    who.dataset.tipKey=L('캐릭터 이름\n시트를 찾을 때 쓰는 이름이에요.','Character name\nUsed to find this sheet.');
    title.dataset.tipKey=L('시트 이름\n기본 모습과 다른 의상을 구분하는 이름이에요.','Sheet title\nDistinguish this look from other outfits.');
    const subject = el('select',{'aria-label':label,'data-tip-key':L('대상\n원래 종과 체형을 유지해요. 동물은 종류를 고르면 더 정확해요.','Subject\nKeep the original species and build. Choose the animal type when known.')},
      ...Object.entries(subjects()).map(([value,text])=>el('option',{value,text})));
    subject.value=subjectOf(x?.memoSubject);
    const guide=el('div',{class:'muted','aria-live':'polite'});
    const photos=[];
    let loading=false, ended=false, limit=base?1:3;
    const max=()=>base || subject.value==='human' ? 1 : limit;
    const figure = (label,photo) => el('figure',{},el('figcaption',{text:label}),el('img',{src:'data:image/jpeg;base64,'+photo.data,alt:label}));
    const album=button(t('photo.album'),()=>pick(false),L('앨범에서 사진을 선택하거나 첫 사진을 교체해요.','Choose photos or replace the first photo.'));
    const camera=button(t('photo.cam'),()=>pick(true),L('카메라로 사진을 찍거나 첫 사진을 다시 찍어요.','Take a photo or retake the first one.'));
    const replace=L('교체','Replace'), remove=L('빼기','Remove'), primary=L('기준으로','Use first');
    function draw() {
      const human=subject.value==='human', pet=['dog','cat'].includes(subject.value);
      guide.textContent=base ?
        human ? L('기존 시트의 얼굴과 머리, 체형은 유지하고 옷만 바꿔요. 옷만 보이는 사진을 권장해요.','Keep the person’s face, hair and build. Use a garment-only photo when possible.') :
        L('기존 시트의 종과 체형을 유지하고 옷만 바꿔요. 동물에게는 몸에 맞춘 반려동물 옷을 입혀요. 옷만 보이는 사진을 권장해요.',
          'Keep the original species and build. Garments will fit the animal’s body. Use a garment-only photo when possible.') :
        human ? L('옷을 입은 한 사람이 선명한 사진 1장을 골라 주세요.','Choose one clear photo of one clothed person.') :
        (pet ? L('네 발로 선 앞·옆·뒷모습과 얼굴을 담아요. ','The sheet shows a portrait and three views on all fours. ') :
          L('사진 속 대상의 종과 체형을 유지해요. ','Keep the species and body shape in the photo. '))+
        L('같은 대상의 사진을 최대 '+limit+'장까지 넣으세요. 첫 사진이 기준이고 다른 각도는 무늬와 체형을 보완해요.',
          'Choose up to '+limit+' photos of the same subject. The first sets identity. Other angles clarify markings and proportions.');
      const full=photos.length>=max();
      album.textContent=full ? L('첫 사진 교체','Replace first') : photos.length ? L('사진 추가','Add photo') : t('photo.album');
      camera.textContent=full ? L('첫 사진 다시 찍기','Retake first') : t('photo.cam');
      album.disabled=camera.disabled=loading;
      frames.replaceChildren();
      if (base) frames.append(figure(x.tag,base));
      photos.forEach((photo,i)=>{
        const caption=base?L('옷 사진','Garment'):i?L('참고 ','View ')+(i+1):L('기준 사진','Main photo');
        const frame=figure(caption,photo);
        const add=(text,fn)=>{
          const b=button(text,fn,caption+' · '+text);
          b.disabled=loading;b.setAttribute('aria-label',caption+' · '+text);
          frame.append(b);
        };
        if(i) add(primary,()=>{photos.unshift(photos.splice(i,1)[0]);draw();});
        if(photos.length>1) add(replace,()=>pick(false,i));
        add(remove,()=>{photos.splice(i,1);hint.textContent='';draw();});
        frames.append(frame);
      });
      frames.hidden=!frames.children.length;
    }
    function pick(cam,index=photos.length>=max()?0:-1) {
      if (loading || ended) return;
      const capacity=index<0?max()-photos.length:1;
      const input=el('input',{type:'file',accept:'image/*',multiple:!cam&&capacity>1,capture:cam?'environment':null});
      input.onchange=async()=>{
        const files=Array.from(input.files||[]);
        input.value='';
        if(!files.length || ended || loading)return;
        if(files.length>capacity || (index<0 && photos.length+files.length>max())){
          hint.textContent=L('선택한 사진이 너무 많아요. 최대 '+capacity+'장까지 골라 주세요.','Select up to '+capacity+' photos at a time.');return;
        }
        loading=true;hint.textContent=L('사진 준비 중…','Preparing photos…');draw();
        try {
          const images=[];
          for(const f of files){
            if(ended)return;
            const out=await asImage(f);
            if(photos.some((p,k)=>k!==index&&p.data===out.data)||images.some(p=>p.data===out.data)){
              hint.textContent=L('같은 사진이 있어요. 다른 각도의 사진을 골라 주세요.','Duplicate photo. Choose another angle.');return;
            }
            images.push(out);
          }
          if(ended)return;
          if(index>=0) photos.splice(index,1,...images); else photos.push(...images);
          hint.textContent='';
        }catch{hint.textContent=L('읽을 수 있는 32MB 이하 사진으로 다시 골라 주세요.','Choose a readable photo up to 32 MB.');}
        finally{loading=false;if(!ended)draw();}
      };
      input.click();
    }
    subject.onchange=()=>{
      hint.textContent=photos.length>max()?L('사람은 기준 사진 한 장만 남겨 주세요.','Keep one reference for a person.'):'';
      draw();
    };
    commands.append(album,camera);
    form.append(el('label',{},label,subject),guide,frames,commands,
      el('label',{},L('캐릭터 이름','Character name'),who),el('label',{},L('시트 이름','Sheet title'),title),hint);
    draw();
    try {
      while(true){
        const action=await dialog({title:x?L('옷 입히기','Change outfit'):L('사진으로 AI 시트 만들기','Create an AI sheet'),extra:form,
          buttons:[cancel,{key:L('비용 확인','Review cost'),tip:L('비용 확인\n사진을 보내기 전에 엔진과 비용을 확인해요.','Review the engine and cost before sending photos.'),value:'next'}]});
        check();
        if(action!=='next')return null;
        if(loading || !photos.length || !clean(who.value) || !clean(title.value)){
          hint.textContent=L('사진과 캐릭터 이름, 시트 이름을 확인해 주세요.','Check the photo, character name and sheet title.');continue;
        }
        if(photos.length>max()){
          hint.textContent=L('사진을 '+max()+'장까지 남겨 주세요.','Keep up to '+max()+' photos.');continue;
        }
        const refs=base?[base,...photos]:photos.slice();
        setStatus(L('비용 확인 중…','Checking price…'));
        let offer;
        try{offer=await quote(refs.length,check);}
        catch(e){
          if(!e.maxPhotos)throw e;
          if(base)stop(L('이 계정에서는 시트와 옷 사진을 함께 받을 수 있는 엔진이 없어요. 사진을 보내지 않았어요.','No available engine accepts both a sheet and a garment. No photos sent.'));
          limit=e.maxPhotos;
          setStatus('');
          hint.textContent=L('현재 엔진은 최대 '+limit+'장을 지원해요. 사진을 빼고 다시 확인하세요.','This engine supports up to '+limit+' photos. Remove extras and review again.');
          draw();continue;
        }
        check();
        return {who:x?x.who:clean(who.value),title:clean(title.value),subject:subjectOf(subject.value),refs,offer};
      }
    }finally{ended=true;form.replaceChildren();}
  }

  // The same reservation, authenticated polling and asset checks apply to stills.
  window.memoImageJobs = Object.freeze({quote, receive, submit});
  async function submit(job,key,visible,payload) {
    await kv.claimSheet(key,job);
    if (!visible()) { await kv.updateSheetJob(key,job.id,null,true); return false; }
    let answer;
    try {
      answer=await aiCall('POST','/v1/ai/image',{...payload,requestId:job.id,rating:'all',asyncImage:true},true);
    } catch(e) {
      if ((e.status>=400 && e.status<500 && e.status!==408) || e.why?.refund==='refunded') await kv.updateSheetJob(key,job.id,null);
      throw e;
    }
    job.asset=answer.assetId; job.job=answer.jobId;
    await kv.updateSheetJob(key,job.id,job);
    return true;
  }
  async function receive(job,key,guard,visible,still=null) {
    const report=still?.status || setStatus;
    if (!job.asset && !job.job) {
      if (!job.at || Date.now()-job.at < 30*60*1000) {
        report(L('접수 확인 중이에요. 중복 결제를 막기 위해 30분 동안 다시 요청할 수 없어요.', 'Waiting for confirmation. New requests are paused for 30 minutes to prevent duplicate charges.')+'\n'+job.id);
        return;
      }
      const answer = await dialog({title:L('접수 여부 확인 필요','Submission unknown'),bad:true,
        why:L('응답이 끊겨 작업 번호를 받지 못했어요. 크레딧이 사용됐을 수 있어 재요청하지 않아요. 이용 내역을 확인한 뒤에만 대기 표시를 지우세요.','No response. Credits might have been used. Check your activity before clearing this marker. No request was repeated.')+'\n'+job.id,
        buttons:[cancel,{key:L('대기 표시 지우기','Clear marker'),value:'forget'}]});
      guard();
      if (answer==='forget') { await kv.updateSheetJob(key,job.id,null,true); report(''); }
      return;
    }
    for (let i=0;!job.asset && i<40;i++) {
      guard();
      if (!visible()) return;
      report(L('AI 이미지를 만들고 있어요. 이 화면을 나가도 결과 확인으로 이어받을 수 있어요.', 'Generating. You can come back and check the result later.'));
      if (i) await new Promise(r=>setTimeout(r,3000));
      guard();
      const state=await aiCall('GET','/v1/jobs/'+encodeURIComponent(job.job),undefined,true);
      guard();
      if (state.status==='running') continue;
      if (state.status==='failed') {
        await kv.updateSheetJob(key,job.id,null);
        throw {jobId:job.job,why:state.why || state.error?.why,
          sheetMessage:L('이미지를 만들지 못했어요. 원본은 그대로예요.','Image generation failed. Your original is unchanged.')+' · '+(state.code || state.error?.code || (typeof state.error==='string' && state.error) || 'failed')};
      }
      if (state.status!=='done' || !state.assetId) break;
      job.asset=state.assetId; await kv.updateSheetJob(key,job.id,job);
    }
    if (!job.asset) return report(later());
    guard();
    const bytes=await aiCall('GET','/v1/assets/'+encodeURIComponent(job.asset),undefined,true);
    guard();
    if (!(bytes instanceof Uint8Array) || !rlIsImg(bytes)) stop(later());
    const ext=bytes[0]===137?'png':bytes[0]===255?'jpg':'webp', path='sheet.'+ext;
    const type=mime(path), blob=new Blob([bytes],{type});
    const image=await createImageBitmap(blob), size=image.width+' × '+image.height; image.close();
    guard();
    if (still) return still.save({blob,ext,size});
    const sheet={who:job.who,title:job.title,tag:job.who+'('+job.title+')',path,type,bytes,
      base:!job.outfit,key:job.id,at:Date.now(),memoGenerated:1,memoSubject:subjectOf(job.subject),_memoOwner:owner()};
    guard();
    await kv.finishSheet(key,job.id,sheet);
    RL.items=null;
    if (!visible()) return;
    const x={...sheet,shared:true,sid:'sh:'+sheet.key,grp:''};
    SH.items=[x,...SH.items.filter(item=>item.sid!==x.sid)];
    if (SH.reel && !SH.reel.cloudOnly) SH.reel.tab=SH.tab='shared';
    SH.fold.delete('p\u0000'+sheet.who);
    SH.fold.delete('g\u0000'); SH.fold.delete('w\u0000\u0000'+sheet.who);
    shRender();
    setStatus(L('새 시트를 이 기기에 저장했어요.','New sheet saved on this device.')+' · '+sheet.tag);
    if (!$('#dlg-back').hidden) return;
    const url=URL.createObjectURL(blob);
    try {
      const use=await dialog({title:sheet.tag,extra:el('img',{class:'big',src:url,alt:sheet.tag}),
        why:L('원본을 유지하고 새 시트를 저장했어요. 동기화하면 결과 시트만 올려요.', 'Saved as a new sheet. Only the result syncs.'),
        buttons:[{key:'set.close',tip:'tip.close'},...(SH.reel?[{key:L('이 시트 선택','Select sheet'),value:'use'}]:[])]});
      if (use==='use' && visible() && SH.reel) {
        const idx=SH.reel.picked.findIndex(y=>y.who===sheet.who);
        if (idx<0) shReelToggle(x);
        else { SH.reel.picked[idx]=x; shReelPaint(); }
      }
    } finally { URL.revokeObjectURL(url); }
  }

  async function start(x,recover=false) {
    if (busy || !allowed()) return;
    if (!prefs.token || !owner()) return problem({code:'no_auth'});
    if (!navigator.onLine) return problem({code:'network'});
    const token=prefs.token, key=pendingKey(), open=run, reel=SH.reel;
    const same=()=>token===prefs.token && key===pendingKey() && apiOf()===NADO_API_DEFAULT;
    const visible=()=>same() && allowed() && run===open && SH.reel===reel;
    const guard=()=>{ if (!same()) changed(); };
    const check=()=>{ if (!visible()) changed(); };
    busy=true; picking=false; setStatus(''); refresh();
    try {
      check();
      const prior=await kv.get(key);
      check();
      if (prior) return await receive(prior,key,guard,visible);
      if (recover) return;
      const base=x?await sourceOf(x):null;
      check();
      const draft=await edit(x,base,check);
      if (!draft) return;
      setStatus('');
      const offer=draft.offer;
      check();
      const msg=x?L('기존 시트 1장과 옷 사진 1장','The sheet and one garment photo'):L('선택한 사진 '+draft.refs.length+'장','All '+draft.refs.length+' selected photo(s)');
      const confirm=await dialog({title:L('AI 시트 1장 만들기','Create one AI sheet'),
        why:subjects()[draft.subject]+L(' · 일반 등급 · 2048 × 1152\n',' · General · 2048 × 1152\n')+offer.model+' · '+offer.cost+L(' 크레딧',' credits')+'\n\n'+msg+
          L('을 나도AI와 연결된 그림 생성 공급사에 보냅니다. 위치 등 사진 파일 정보는 제거하지만 사진에 보이는 내용은 전달돼요. 사용 허락을 받은 사진만 보내세요. 결과는 서버에 보관되며 이 기기에 새 시트로 저장해요.',
            ' will be sent to Nado AI and its image providers. File metadata is removed. Visible content is shared. Only use photos you have permission to send. The result is retained by the server and saved as a new sheet on this device.'),
        buttons:[cancel,{key:L('동의하고 AI 시트 만들기','Agree and create AI sheet'),tip:L('승인한 비용으로 선택한 사진을 보내 새 시트 1장을 만들어요.','Submit the selected references at the approved price to generate one sheet.'),value:'yes'}]});
      if (confirm!=='yes') return setStatus('');
      check();
      if (base && (await sourceOf(x)).data!==base.data) changed();
      check();
      if (JSON.stringify(offer)!==JSON.stringify(await quote(draft.refs.length,check))) stop(L('가격이나 엔진이 바뀌어 전송하지 않았어요.', 'Price or engine changed. No request was sent.'));
      check();
      const job={id:crypto.randomUUID(),at:Date.now(),who:draft.who,title:draft.title,outfit:!!x,subject:draft.subject};
      setStatus(L('AI 시트 생성 요청 중…','Submitting the sheet…'));
      if (!await submit(job,key,visible,{...offer.req,sheet:true,imageUse:'sheet',size:'2048x1152',prompt:prompt(draft.subject,!!x,draft.refs.length),refs:draft.refs})) return;
      guard();
      if (visible()) await receive(job,key,guard,visible);
    } catch(e) {
      if (!visible()) return;
      const message=e.sheetMessage || (e.maxPhotos && L('지원하는 사진 수가 바뀌어 전송하지 않았어요. 최대 '+e.maxPhotos+'장까지 다시 선택해 주세요.', 'The reference limit changed. No request sent. Select up to '+e.maxPhotos+' photos.')) || (e.code==='sheet_changed' && e.message) ||
        (e.code==='save_failed' ? L('저장 공간을 확인해 주세요.', 'Check device storage.') :
          e.code==='pending_sheet' ? later() : L('시트를 처리하지 못했어요.', 'Unable to process the sheet.')+' · '+(e.code || 'network'));
      const pending=await kv.get(key);
      if (visible()) {
        const refund=e.why?.refund;
        const details=[message,e.jobId ? t('fail.job',{v:e.jobId}) : '',refund==='refunded'?L('크레딧을 돌려드렸어요.','Credits were refunded.'):
          refund==='not_charged'?L('크레딧을 사용하지 않았어요.','No credits charged.'):'',
          pending && !message.includes(later()) ? later() : ''].filter(Boolean).join('\n');
        setStatus(details);
        if ($('#dlg-back').hidden) await dialog({title:L('AI 시트 확인','AI sheet status'),why:details,bad:true});
      }
    } finally { busy=false; refresh(); }
  }
})();
