
(function(){
'use strict';
const $=id=>document.getElementById(id), root=$('chapter'), voiceEl=$('voice');
const bookId=root.dataset.book, chapterId=root.dataset.chapter, bookTitle=root.dataset.title, chapterTitle=root.dataset.chapterTitle;
const KEY=root.dataset.storageKey||'sv:studio:'+bookId+':'+chapterId;
const exportName=bookId+'-chapter-'+chapterId;
const oldRecorded=()=>{try{return JSON.parse(localStorage.getItem('sv:recorded:'+bookId+':'+chapterId)||'{}')}catch(e){return {}}};
let data={notes:[],index:0,bookmark:0,speed:1,fontSize:19,voice:'',engine:'browser'};
try{Object.assign(data,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
if(!Array.isArray(data.notes))data.notes=[];
if(!['recorded','heart','browser'].includes(data.engine))data.engine='browser';
if(!Number.isFinite(data.speed)||data.speed<.6||data.speed>1.8)data.speed=1;
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(data))}catch(e){}};
let sentences=[],selected=-1,playing=false,paused=false,run=0,voices=[];
let loadedRevision=root.dataset.revision||'Current manuscript';
let recordedCues=[],recordedAudio=$('studioAudio'),recordedReady=false,recordedActive=-1,recordedBlock=-1,selectedEnd=-1,selectedExcerpt='',blocks=[];
const norm=s=>String(s).replace(/…/g,'...').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g,' ').trim();
const supported='speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const split=t=>{const matches=t.match(/[^.!?…]*[.!?…]+[”"’']?|[^.!?…]+$/g)||[t];const out=[];let leading='';for(const part of matches){if(part.trim()){out.push(leading+part);leading=''}else if(out.length)out[out.length-1]+=part;else leading+=part}if(leading&&out.length)out[out.length-1]+=leading;return out.length?out:[t]};
function scrollToIndex(i){const el=document.querySelector('[data-i="'+i+'"]');if(el&&$('autoScroll').checked)el.scrollIntoView({behavior:'smooth',block:'center'})}
function mark(i,doScroll=true){data.index=Math.max(0,Math.min(i,sentences.length-1));data.lastExcerpt=sentences[data.index]?.text||'';document.querySelectorAll('.sentence.active').forEach(el=>el.classList.remove('active'));const el=document.querySelector('[data-i="'+data.index+'"]');if(el){el.classList.add('active');if(doScroll)scrollToIndex(data.index)}const progress=((data.index+1)/Math.max(1,sentences.length)*100).toFixed(1)+'%';$('bar').style.width=progress;$('dockProgress').style.width=progress;save()}

const engineEl=$('engine');
const heartMobile=matchMedia('(max-width: 900px), (pointer: coarse)').matches||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const heartSupported=!heartMobile&&!!(window.AudioContext||window.webkitAudioContext);
let heartModel=null,heartModelPromise=null,heartAudioContext=null,heartSource=null;
let heartQueue=Promise.resolve(),heartCache=new Map(),heartPending=new Map();
let heartCompute='CPU',heartForceCpu=false,heartDiskPromise=null;
function heartDisk(){
 if(!window.indexedDB)return Promise.resolve(null);
 if(heartDiskPromise)return heartDiskPromise;
 heartDiskPromise=new Promise(resolve=>{
  try{
   const r=indexedDB.open('still-operational-heart-v1',1);
   r.onupgradeneeded=()=>{const s=r.result.createObjectStore('audio',{keyPath:'key'});s.createIndex('saved','saved')};
   r.onsuccess=()=>resolve(r.result);r.onerror=()=>resolve(null);r.onblocked=()=>resolve(null);
  }catch(e){resolve(null)}
 });return heartDiskPromise;
}
async function readHeartCache(key){
 const db=await heartDisk();if(!db)return null;
 return new Promise(resolve=>{
  try{
   const r=db.transaction('audio','readonly').objectStore('audio').get(key);
   r.onsuccess=()=>resolve(r.result?.samples?.length?{samples:r.result.samples,sampling_rate:r.result.sampling_rate}:null);
   r.onerror=()=>resolve(null);
  }catch(e){resolve(null)}
 });
}
function saveHeartCache(key,clip){
 heartDisk().then(db=>{
  if(!db)return;
  try{
   const tx=db.transaction('audio','readwrite'),store=tx.objectStore('audio');
   store.put({key,samples:clip.samples,sampling_rate:clip.sampling_rate,saved:Date.now()});
   const count=store.count();
   count.onsuccess=()=>{
    let excess=count.result-160;if(excess<=0)return;
    const cur=store.index('saved').openCursor();
    cur.onsuccess=()=>{const row=cur.result;if(row&&excess-->0){row.delete();row.continue()}};
   };
  }catch(e){}
 }).catch(()=>{});
}

const engineName=()=>data.engine;
function setStatus(message){$('status').textContent=message;$('dockStatus').textContent=message}
function updateButtons(){
 const label=playing?(paused?'▶ Resume':'Ⅱ Pause'):'▶ Play';
 $('play').textContent=label;
 $('dockPlay').textContent=label;
 $('dockPlay').setAttribute('aria-label',playing?(paused?'Resume narration':'Pause narration'):'Play narration');
}
function prepareHeartAudio(){if(!heartAudioContext){const AudioCtor=window.AudioContext||window.webkitAudioContext;heartAudioContext=new AudioCtor()}if(heartAudioContext.state==='suspended')heartAudioContext.resume().catch(()=>{})}
function stopHeartAudio(){if(heartSource){heartSource.onended=null;try{heartSource.stop()}catch(e){}try{heartSource.disconnect()}catch(e){}heartSource=null}if(heartAudioContext&&heartAudioContext.state==='suspended')heartAudioContext.resume().catch(()=>{})}
function stop(){if(recordedAudio&&!recordedAudio.paused)recordedAudio.pause();run++;playing=false;paused=false;if(supported)window.speechSynthesis.cancel();stopHeartAudio();updateButtons();setStatus('Stopped · Tap Play to continue at the highlighted sentence.')}
let heartOverallAvailable=false;
function setHeartProgress(phase,percent,details){
 const panel=$('heartLoading'),track=$('heartTrack'),fill=$('heartFill');
 if(engineName()!=='heart')return;
 panel.hidden=false;
 $('heartStage').textContent=phase;
 $('heartDetails').textContent=details||'';
 if(Number.isFinite(percent)){
  const value=Math.max(0,Math.min(100,percent));
  track.classList.remove('is-indeterminate');
  track.setAttribute('aria-valuenow',String(Math.round(value)));
  fill.style.width=value.toFixed(1)+'%';
  $('heartPercent').textContent=Math.round(value)+'%';
 }else{
  track.classList.add('is-indeterminate');
  track.removeAttribute('aria-valuenow');
  fill.style.width='';
  $('heartPercent').textContent='Preparing…';
 }
}
function onHeartDownloadProgress(info){
 if(!info||engineName()!=='heart')return;
 const status=info.status;
 if(status==='progress_total' && Number.isFinite(info.progress)){
  heartOverallAvailable=true;
  const received=Number.isFinite(info.loaded)?(info.loaded/1048576).toFixed(1):null;
  const total=Number.isFinite(info.total)&&info.total>0?(info.total/1048576).toFixed(1):null;
  const size=received&&total?received+' of '+total+' MB':'Downloading model files…';
  setHeartProgress('Downloading Heart voice model',info.progress,size);
  return;
 }
 if(status==='progress' && !heartOverallAvailable){
  const file=String(info.file||'model file').split('/').pop();
  const bytes=Number.isFinite(info.loaded)&&Number.isFinite(info.total)&&info.total>0
   ?' · '+(info.loaded/1048576).toFixed(1)+' / '+(info.total/1048576).toFixed(1)+' MB':'';
  setHeartProgress('Downloading Heart model file',Number.isFinite(info.progress)?info.progress:null,file+bytes+' · progress for this file');
  return;
 }
 if((status==='initiate'||status==='download') && !heartOverallAvailable){
  const file=String(info.file||'model file').split('/').pop();
  setHeartProgress('Starting model download',null,file);
 }
}
async function loadHeartModel(){
 if(heartModel)return heartModel;
 if(heartModelPromise)return heartModelPromise;
 heartOverallAvailable=false;
 setHeartProgress('Connecting to Kokoro Heart',null,'Preparing the voice engine and checking locally cached files…');
 setStatus('Loading Kokoro Heart · GPU model can be about 310 MB initially; CPU fallback about 90 MB. Generated speech is cached for future listening.');
 heartModelPromise=(async()=>{
  const mod=await import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm');
  setHeartProgress('Loading Kokoro model',null,'Checking downloaded and cached model files…');
  const modelId='onnx-community/Kokoro-82M-v1.0-ONNX';
  let engine=null;
  if(!heartForceCpu&&navigator.gpu&&typeof navigator.gpu.requestAdapter==='function'){
   let adapter=null;
   try{adapter=await navigator.gpu.requestAdapter()}catch(e){}
   if(adapter){
    try{
     setHeartProgress('Loading fast GPU voice',null,'First WebGPU model download may be about 310 MB.');
     engine=await mod.KokoroTTS.from_pretrained(modelId,{dtype:'fp32',device:'webgpu',progress_callback:onHeartDownloadProgress});
     heartCompute='GPU';
    }catch(e){console.warn('GPU voice unavailable; using CPU instead.',e);heartForceCpu=true}
   }
  }
  if(!engine){
   setHeartProgress('Loading compact CPU voice',null,'Preparing the smaller 90 MB voice model.');
   engine=await mod.KokoroTTS.from_pretrained(modelId,{dtype:'q8',device:'wasm',progress_callback:onHeartDownloadProgress});
   heartCompute='CPU';
  }
  heartModel=engine;
  setHeartProgress('Heart voice model ready',100,'Download and model initialization complete. Preparing narration…');
  return engine;
 })().catch(error=>{
  heartModelPromise=null;
  setHeartProgress('Heart failed to load',null,'Try again or choose Device voices in the narration engine menu.');
  throw error;
 });
 return heartModelPromise;
}
function heartCacheKey(i){return JSON.stringify(['kokoro-1.2.1','af_heart',data.speed.toFixed(2),sentences[i].text])}
function rememberHeart(key,clip){
 if(heartCache.has(key))heartCache.delete(key);
 heartCache.set(key,clip);
 while(heartCache.size>32)heartCache.delete(heartCache.keys().next().value);
}
function generateHeart(i){
 if(i<0||i>=sentences.length)return Promise.reject(new Error('Invalid sentence'));
 const key=heartCacheKey(i);
 if(heartCache.has(key)){const clip=heartCache.get(key);rememberHeart(key,clip);return Promise.resolve(clip)}
 if(heartPending.has(key))return heartPending.get(key);
 const text=sentences[i].text,speed=+data.speed||1;
 const promise=heartQueue.then(async()=>{
  let clip=await readHeartCache(key);
  if(clip){rememberHeart(key,clip);return clip}
  let tts=await loadHeartModel(),raw;
  if(playing&&i===data.index)setHeartProgress('Generating Heart narration',null,'Preparing this passage while buffering those ahead…');
  try{raw=await tts.generate(text,{voice:'af_heart',speed})}
  catch(error){
   if(heartCompute!=='GPU'||heartForceCpu)throw error;
   console.warn('GPU inference failed; switching to CPU.',error);
   heartForceCpu=true;heartModel=null;heartModelPromise=null;
   tts=await loadHeartModel();raw=await tts.generate(text,{voice:'af_heart',speed});
  }
  const samples=raw?.audio??raw?.data;
  if(!samples||!samples.length)throw new Error('The Heart engine produced an empty waveform.');
  clip={samples,sampling_rate:raw.sampling_rate||24000};
  rememberHeart(key,clip);saveHeartCache(key,clip);
  return clip;
 });
 heartQueue=promise.catch(()=>{});
 heartPending.set(key,promise);
 promise.finally(()=>heartPending.delete(key)).catch(()=>{});
 return promise;
}
function prefetchHeart(i){
 if(!playing||engineName()!=='heart')return;
 for(let n=i+1;n<Math.min(sentences.length,i+5);n++)generateHeart(n).catch(()=>{});
}
async function sayHeart(token){
 if(!playing||token!==run)return;
 const i=data.index;
 if(i>=sentences.length){stop();setStatus('Chapter complete.');return}
 mark(i);
 setStatus(heartModel?'Heart · Preparing sentence '+(i+1)+' of '+sentences.length:'Heart · Downloading and preparing voice; first use requires an AI model.');
 try{
  const audio=await generateHeart(i);
  if(token!==run||!playing||engineName()!=='heart'||paused)return;
  prepareHeartAudio();
  if(heartAudioContext.state==='suspended')await heartAudioContext.resume();
  if(token!==run||!playing||paused)return;
  const buffer=heartAudioContext.createBuffer(1,audio.samples.length,audio.sampling_rate||24000);
  buffer.copyToChannel(audio.samples,0);
  const source=heartAudioContext.createBufferSource();
  source.buffer=buffer;source.connect(heartAudioContext.destination);heartSource=source;
  source.onended=()=>{
   if(token!==run||!playing||heartSource!==source)return;
   heartSource=null;
   data.index++;
   if(data.index>=sentences.length){stop();setStatus('Chapter complete.');return}
   sayHeart(token);
  };
  source.start();
  $('heartLoading').hidden=true;
  setStatus('Kokoro Heart ('+heartCompute+') · Reading sentence '+(i+1)+' of '+sentences.length);
  prefetchHeart(i);
 }catch(e){
  if(token!==run)return;
  stop();
  $('heartLoading').hidden=true;
  const fallback='browser';
  if(fallback==='browser'&&!supported){
   setStatus('Kokoro Heart could not generate audio on this device. No browser voice was detected. '+(e?.message||''));
   return;
  }
  data.engine=fallback;save();updateEngineUI();
  setStatus('Kokoro Heart encountered a playback error. Switched to Device voices. Tap Play to continue. '+(e?.message||''));
 }
}
function sayBrowser(token){
 if(!playing||token!==run)return;
 if(data.index>=sentences.length){stop();setStatus('Chapter complete.');return}
 mark(data.index);
 const item=sentences[data.index];
 setStatus('Device narrator · Reading sentence '+(data.index+1)+' of '+sentences.length);
 const utterance=new SpeechSynthesisUtterance(item.text);
 utterance.rate=+data.speed||1;utterance.pitch=1;utterance.lang='en-US';
 const voice=voices.find(v=>v.voiceURI===data.voice);if(voice)utterance.voice=voice;
 utterance.onend=()=>{if(token!==run||!playing)return;data.index++;if(data.index>=sentences.length){stop();setStatus('Chapter complete.');return}sayBrowser(token)};
 utterance.onerror=e=>{if(token!==run||!playing)return;if(e.error==='canceled'||e.error==='interrupted')return;playing=false;paused=false;updateButtons();setStatus('Device narrator interrupted. Tap Play to resume.')};
 window.speechSynthesis.speak(utterance);
}

function startAt(i){
 if(!sentences.length){setStatus('Manuscript is still loading.');return}
 if(engineName()==='heart'&&!heartSupported){setStatus(heartMobile?'Live Kokoro Heart generation is desktop only.':'Kokoro Heart requires audio support. Choose Device voices.');return}
 if(engineName()==='browser'&&!supported){setStatus('Device speech is unavailable. Choose Kokoro Heart, or try Chrome or Edge.');return}
  stop();
 mark(i);
 if(engineName()==='recorded'){playRecording(i);return}
 if(engineName()==='heart')prepareHeartAudio();
 playing=true;paused=false;updateButtons();
 if(engineName()==='heart')sayHeart(run);else sayBrowser(run);
}
$('play').onclick=()=>{
 if(engineName()==='recorded'){
  if(!recordedReady){setStatus('Recording is not available for this chapter.');return}
  if(recordedAudio.paused){recordedAudio.play().catch(()=>setStatus('Could not play recording. Try again.'))}else recordedAudio.pause();
  return;
 }
 if(playing){
  if(paused){
   
   const resumeHeart=engineName()==='heart';
   if(resumeHeart&&heartAudioContext)heartAudioContext.resume().catch(()=>{});
   else if(supported)window.speechSynthesis.resume();
   paused=false;setStatus('Narration resumed.');
   if(resumeHeart&&!heartSource)sayHeart(run);
  }else{
   
   if(engineName()==='heart'&&heartAudioContext)heartAudioContext.suspend().catch(()=>{});
   else if(supported)window.speechSynthesis.pause();
   paused=true;setStatus('Narration paused.');
  }
  updateButtons();return;
 }
 startAt(data.index);
};
$('stop').onclick=stop;
$('back').onclick=()=>engineName()==='recorded'?seekRecording(-15):startAt(data.index-1);
$('next').onclick=()=>engineName()==='recorded'?seekRecording(15):startAt(data.index+1);
$('dockPlay').onclick=()=>$('play').click();
$('dockBack').onclick=()=>$('back').click();
$('dockNext').onclick=()=>$('next').click();
updateButtons();
$('speed').value=data.speed;
$('speedLabel').textContent=(+data.speed).toFixed(1)+'×';
$('speed').oninput=e=>{
 data.speed=+e.target.value;
 $('speedLabel').textContent=data.speed.toFixed(1)+'×';
 heartCache.clear();save();
  if(engineName()==='recorded'){recordedAudio.playbackRate=data.speed;return}
  if(playing)startAt(data.index);
};
function loadVoices(){
 if(!supported)return;
 voices=window.speechSynthesis.getVoices();
 const current=data.voice;
 voiceEl.innerHTML='<option value="">Default device voice</option>';
 voices.filter(v=>v.lang.toLowerCase().startsWith('en'))
 .sort((a,b)=>Number(b.localService)-Number(a.localService))
 .forEach(v=>{const opt=document.createElement('option');opt.value=v.voiceURI;opt.textContent=v.name+' · '+v.lang+(v.localService?' · installed':'');voiceEl.appendChild(opt)});
 voiceEl.value=current;if(voiceEl.selectedIndex<0)voiceEl.value='';
}
function updateEngineUI(){
 engineEl.value=engineName();
 recordedAudio.hidden=engineName()!=='recorded'||!recordedReady;
 $('back').textContent=engineName()==='recorded'?'↶ 15 seconds':'↶ Previous';$('next').textContent=engineName()==='recorded'?'15 seconds ↷':'Next ↷';
 if(engineName()!=='heart'||heartModel)$('heartLoading').hidden=true;
 voiceEl.disabled=engineName()!=='browser';
 $('engineHelp').textContent=engineName()==='recorded'?'Pre-generated Kokoro Heart audio. No AI model download needed.':engineName()==='heart'
 ? 'Fast Heart uses the GPU when available (one-time download around 310 MB), otherwise the compact CPU model. It pre-generates four upcoming sentences and caches audio for future visits.'
 : (heartMobile?'Live Kokoro Heart generation is desktop only. The device narrator is available as a lightweight fallback.':'The device narrator starts quickly and uses voices installed in your browser. Choose a voice below.');
}
if(supported){loadVoices();window.speechSynthesis.onvoiceschanged=loadVoices}
if(!heartSupported&&data.engine==='heart'){data.engine='browser';data.preferRecording=true}
if(heartMobile){const opt=engineEl.querySelector('option[value="heart"]');if(opt){opt.disabled=true;opt.textContent='Kokoro Heart · desktop only'}}
updateEngineUI();
engineEl.onchange=e=>{
 stop();data.engine=e.target.value;data.manualEngineChoice=true;data.preferRecording=false;save();updateEngineUI();
 setStatus(engineName()==='recorded'?'Recorded Heart selected · Tap Play.':engineName()==='heart'?'Kokoro Heart selected · Tap Play to download the model and generate narration.':
 'Device voices selected · Tap Play to start narration.');
};
voiceEl.onchange=e=>{data.voice=e.target.value;save();if(playing&&engineName()==='browser')startAt(data.index)};
$('playSelection').onclick=()=>{if(selected<0){setStatus('Tap a passage first, then choose Read selection.');return}startAt(selected)};

$('fontSize').value=data.fontSize;root.style.fontSize=data.fontSize+'px';$('fontLabel').textContent=data.fontSize+'px';$('fontSize').oninput=e=>{data.fontSize=+e.target.value;root.style.fontSize=data.fontSize+'px';$('fontLabel').textContent=data.fontSize+'px';save()};
function selectSentence(i,end=i,excerpt=''){
 selected=i;selectedEnd=end;selectedExcerpt=i<0?'':(excerpt||sentences[i].text);
 root.querySelectorAll('.sentence').forEach(el=>el.classList.toggle('active-note',i>=0&&+el.dataset.i>=i&&+el.dataset.i<=end));
 $('chosen').textContent=i<0?'General chapter note':selectedExcerpt;
 $('noteText').focus({preventScroll:true});if(innerWidth<950)$('notesPanel').scrollIntoView({behavior:'smooth',block:'start'});
}
function captureSelection(){
 const sel=window.getSelection();if(!sel||sel.isCollapsed||!sel.rangeCount)return false;
 const range=sel.getRangeAt(0);if(!root.contains(range.startContainer)||!root.contains(range.endContainer))return false;
 const hits=Array.from(root.querySelectorAll('.sentence')).filter(el=>range.intersectsNode(el));
 const excerpt=sel.toString().trim();if(!hits.length||!excerpt)return false;
 selectSentence(+hits[0].dataset.i,+hits[hits.length-1].dataset.i,excerpt);sel.removeAllRanges();return true;
}
const floatingNote=document.createElement('button');floatingNote.type='button';floatingNote.className='btn primary selection-note';floatingNote.textContent='Add note to highlighted text';floatingNote.hidden=true;document.body.appendChild(floatingNote);
function refreshSelection(){const sel=window.getSelection();floatingNote.hidden=!(sel&&!sel.isCollapsed&&sel.toString().trim()&&root.contains(sel.anchorNode)&&root.contains(sel.focusNode))}
document.addEventListener('selectionchange',refreshSelection);
for(const button of [$('highlightNote'),floatingNote]){
 button.addEventListener('pointerdown',e=>e.preventDefault());
 button.onclick=()=>{if(!captureSelection())setStatus('Select text in the chapter first, or tap a sentence to attach a note.');refreshSelection()};
}
$('clearSelection').onclick=()=>selectSentence(-1);
function renderNotes(){const el=$('notes');$('count').textContent=data.notes.length+' note'+(data.notes.length===1?'':'s');el.replaceChildren();if(!data.notes.length){el.innerHTML='<p class="empty">No notes yet.</p>';return}data.notes.forEach(n=>{const wrap=document.createElement('div');wrap.className='note';const title=document.createElement('strong');title.textContent=n.unmatched?'PASSAGE CHANGED · REVIEW':n.sentence<0?'GENERAL NOTE':'PASSAGE '+(n.sentence+1)+(n.endSentence>n.sentence?'–'+(n.endSentence+1):'');wrap.appendChild(title);if(n.excerpt){const q=document.createElement('div');q.className='excerpt';q.textContent=n.excerpt;wrap.appendChild(q)}const p=document.createElement('p');p.textContent=n.text;wrap.appendChild(p);const actions=document.createElement('div');actions.className='note-actions';const jump=document.createElement('button');jump.className='btn small';jump.textContent='Go to text';jump.disabled=n.sentence<0||n.unmatched;jump.onclick=()=>{mark(n.sentence);document.querySelector('[data-i="'+n.sentence+'"]')?.scrollIntoView({behavior:'smooth',block:'center'})};const del=document.createElement('button');del.className='btn small';del.textContent='Delete';del.onclick=()=>{data.notes=data.notes.filter(x=>x.id!==n.id);save();renderNotes();markAnnotated()};actions.append(jump,del);wrap.appendChild(actions);el.appendChild(wrap)})}
function markAnnotated(){document.querySelectorAll('.sentence').forEach(el=>el.classList.toggle('annotated',data.notes.some(n=>!n.unmatched&&n.sentence>=0&&+el.dataset.i>=n.sentence&&+el.dataset.i<=(n.endSentence??n.sentence))))}
function matchPriorSentence(excerpt,oldIndex){
 if(!excerpt)return -1;
 let closest=-1,dist=Infinity;
 for(let i=0;i<sentences.length;i++){
  if(sentences[i].text!==excerpt)continue;
  const d=Math.abs(i-(Number.isFinite(oldIndex)?oldIndex:0));
  if(d<dist){dist=d;closest=i}
 }
 return closest;
}
function reconcileSavedLocations(){
 const prevIndex=data.index;
 if(data.lastExcerpt&&sentences[prevIndex]?.text!==data.lastExcerpt){
  const match=matchPriorSentence(data.lastExcerpt,prevIndex);
  if(match>=0)data.index=match;
 }
 if(data.bookmarkExcerpt&&sentences[data.bookmark]?.text!==data.bookmarkExcerpt){
  const match=matchPriorSentence(data.bookmarkExcerpt,data.bookmark);
  if(match>=0)data.bookmark=match;
 }
 for(const note of data.notes){
  if(!note.excerpt)continue;
  if(note.endSentence!==undefined){
   const start=matchPriorSentence(note.startExcerpt,note.sentence),end=matchPriorSentence(note.endExcerpt,note.endSentence);
   if(start>=0&&end>=start&&norm(sentences.slice(start,end+1).map(x=>x.text).join(' ')).includes(norm(note.excerpt))){note.sentence=start;note.endSentence=end;note.unmatched=false}else{note.unmatched=true}
   continue;
  }
  if(note.sentence>=0&&sentences[note.sentence]?.text===note.excerpt){note.unmatched=false;continue}
  const match=matchPriorSentence(note.excerpt,note.sentence);
  if(match>=0){note.sentence=match;note.unmatched=false}
  else{note.sentence=-1;note.unmatched=true}
 }
 save();
}
$('addNote').onclick=()=>{const text=$('noteText').value.trim();if(!text)return;data.notes.push({id:Date.now()+'-'+Math.random().toString(36).slice(2),sentence:selected,endSentence:selectedEnd,startExcerpt:sentences[selected]?.text||'',endExcerpt:sentences[selectedEnd]?.text||'',excerpt:selectedExcerpt,text,created:new Date().toISOString()});$('noteText').value='';save();renderNotes();markAnnotated()};
function download(text,name,type){const a=document.createElement('a');const url=URL.createObjectURL(new Blob([text],{type}));a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000)}
$('exportNotes').onclick=()=>download(JSON.stringify({book:bookTitle,bookId,chapter:chapterId,revision:loadedRevision,notes:data.notes},null,2),exportName+'-Notes.json','application/json');
if($('exportPrior')){try{if(localStorage.getItem('still-operational-review-v2'))$('exportPrior').style.display='inline-block'}catch(e){}$('exportPrior').onclick=()=>{try{const prior=localStorage.getItem('still-operational-review-v2');if(prior)download(prior,'Still-Operational-Ch1-Draft2-Notes.json','application/json')}catch(e){}}}
$('exportAll').onclick=()=>{const out=['# '+bookTitle+' — '+chapterTitle+' revision review','','## Reader comments',''];if(!data.notes.length)out.push('No notes recorded.');data.notes.forEach((n,i)=>{out.push('### Note '+(i+1)+(n.sentence>=0?' — sentence '+(n.sentence+1):''),'',n.excerpt?'> '+n.excerpt:'', '',n.text,'')});out.push('## Full chapter draft','');blocks.forEach(p=>out.push(p.textContent,''));download(out.join('\n') ,exportName+'-Review.md','text/markdown')};
$('bookmark').onclick=()=>{data.bookmark=data.index;if(engineName()==='recorded')data.bookmarkTime=recordedAudio.currentTime;data.bookmarkExcerpt=sentences[data.index]?.text||'';save();$('status').textContent='Reading position saved at sentence '+(data.index+1)};
$('restore').onclick=()=>{mark(data.bookmark||0);scrollToIndex(data.index);if(engineName()==='recorded'&&Number.isFinite(data.bookmarkTime))recordedAudio.currentTime=data.bookmarkTime};
$('notesJump').onclick=()=>$('notesPanel').scrollIntoView({behavior:'smooth'});
renderNotes();
function seekRecording(delta){if(recordedReady&&Number.isFinite(recordedAudio.duration))recordedAudio.currentTime=Math.max(0,Math.min(recordedAudio.duration,recordedAudio.currentTime+delta))}
function playRecording(i){
 if(!recordedReady)return;
 const p=sentences[i]?.paragraph,cue=recordedCues.find(x=>x.paragraph===p);
 if(cue)recordedAudio.currentTime=cue.start;
 recordedAudio.play().catch(()=>setStatus('Could not play recording. Tap Play to retry.'));
}
function syncRecording(){
 const t=recordedAudio.currentTime;data.recordedTime=t;
 const duration=recordedAudio.duration;
 if(recordedCues.length){
  let lo=0,hi=recordedCues.length-1;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(recordedCues[mid].start<=t)lo=mid;else hi=mid-1}
  const cue=recordedCues[lo];
  if(cue.paragraph!==recordedBlock){recordedBlock=cue.paragraph;const i=sentences.findIndex(s=>s.paragraph===cue.paragraph);if(i>=0){mark(i,!recordedAudio.paused);root.querySelectorAll('.recorded-active').forEach(el=>el.classList.remove('recorded-active'));blocks[cue.paragraph]?.classList.add('recorded-active')}}
 }
 if(Number.isFinite(duration)&&duration>0){const p=(100*t/duration)+'%';$('bar').style.width=p;$('dockProgress').style.width=p}
 save();
}
recordedAudio.addEventListener('play',()=>{if(engineName()!=='recorded'){recordedAudio.pause();return}playing=true;paused=false;updateButtons();setStatus('Recorded Kokoro Heart · playing'+(recordedCues.length?'':' · text-follow timing unavailable'));syncRecording()});
recordedAudio.addEventListener('pause',()=>{if(engineName()!=='recorded')return;playing=false;paused=false;updateButtons();save()});
recordedAudio.addEventListener('timeupdate',()=>{if(engineName()==='recorded')syncRecording()});
recordedAudio.addEventListener('ended',()=>{setStatus('Chapter complete.');root.querySelectorAll('.recorded-active').forEach(el=>el.classList.remove('recorded-active'))});
recordedAudio.addEventListener('error',()=>{if(engineName()==='recorded')setStatus('Recording could not load. Choose another narration engine or try again.')});
recordedAudio.addEventListener('loadedmetadata',()=>{const t=Number(data.recordedTime??oldRecorded().time??0);if(t>0&&t<recordedAudio.duration)recordedAudio.currentTime=t;recordedAudio.playbackRate=data.speed});
async function initRecording(){
 if(!root.dataset.audioManifest)return;
 try{
  const url=new URL(root.dataset.audioManifest,location.href),res=await fetch(url,{cache:'no-cache'});if(!res.ok)return;
  const m=await res.json();let audioUrl,cues=[];
  if(bookId==='still-operational'){
   if(m.revision!==loadedRevision||Number(m.paragraphs)!==blocks.length||!m.fullFile)return;
   audioUrl=new URL(m.fullFile,new URL('../',url));
   let offset=0;for(const s of m.segments||[]){for(const c of s.cues||[])cues.push({paragraph:c.paragraph,start:offset+c.start});offset+=s.duration}
  }else{
   const item=m[chapterId];if(!item||!item.audio||!item.timings)return;
   audioUrl=new URL(item.audio,url);
   const revision=/^[a-f0-9]{64}$/.test(item.source_sha256||'')?'?v='+item.source_sha256:'';
   audioUrl.search=revision;
   try{const tr=await fetch(new URL(item.timings+revision,url),{cache:'no-cache'});if(tr.ok){const v=await tr.json();if(v.paragraphs.length===blocks.length&&v.paragraphs.every((p,i)=>norm(p.text)===norm(blocks[i].textContent)))cues=v.paragraphs.map((p,i)=>({paragraph:i,start:p.start}))}}catch(e){/* Audio remains playable without timing alignment. */}
  }
  recordedCues=cues;recordedReady=true;
  const opt=document.createElement('option');opt.value='recorded';opt.textContent='Kokoro Heart · recorded audiobook';engineEl.prepend(opt);
  if(!data.manualEngineChoice||data.engine==='recorded'||data.preferRecording){stop();data.engine='recorded';data.preferRecording=false;const prior=oldRecorded();if(data.recordedTime===undefined&&Number.isFinite(prior.time))data.recordedTime=prior.time;save()}
  recordedAudio.src=audioUrl.href;recordedAudio.preload='metadata';
  $('studioDownload').href=audioUrl.href;$('studioDownload').download=exportName+'-Heart.mp3';$('studioDownload').hidden=false;
  updateEngineUI();if(data.engine==='recorded')setStatus('Recorded Kokoro Heart ready · tap Play. No model download needed.'+(recordedCues.length?'':' Text-follow timing is unavailable for this recording.'));
 }catch(e){if(data.engine==='recorded'){data.engine='browser';updateEngineUI();save()}}
}
function prepareManuscript(){
 blocks=Array.from(root.querySelectorAll('p,li,blockquote')).filter(el=>!el.querySelector('p,li,blockquote')&&el.textContent.trim()&&!el.closest('.book-detail'));
 for(const [p,el] of blocks.entries()){
  const raw=el.textContent,parts=el.children.length?[raw]:bookId==='still-operational'?(raw.match(/[^.!?…]+(?:[.!?…]+[”"’']?|$)/g)?.filter(x=>x.trim())||[raw]):split(raw);
  const original=el.children.length?Array.from(el.childNodes):null;
  el.dataset.paragraph=p;el.replaceChildren();
  for(const s of parts){
   const idx=sentences.length;sentences.push({text:s.trim(),paragraph:p});
   const span=document.createElement('span');span.className='sentence';span.dataset.i=idx;span.tabIndex=0;
   if(original)span.append(...original);else span.textContent=s;
   span.title='Tap to attach a note. Double-click to play from here.';
   span.onclick=()=>{if(window.getSelection()?.toString().trim())return;selectSentence(idx)};
   span.ondblclick=()=>startAt(idx);span.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();selectSentence(idx)}};
   el.appendChild(span);
  }
 }
 if(!sentences.length){setStatus('No manuscript passages available.');return}
 if(data.engine==='recorded'){data.preferRecording=true;data.engine='browser'}updateEngineUI();
 reconcileSavedLocations();mark(data.index,false);renderNotes();markAnnotated();
 setStatus('Ready · '+blocks.length+' paragraphs, '+sentences.length+' passages. Tap Play to begin.');
 try{localStorage.setItem('sv:book:'+bookId,chapterId)}catch(e){}
 initRecording();
}
window.readerPosition = {
 snapshot() {
   if (!sentences.length) return null;
   const bounds=root.getBoundingClientRect();
   const visible=document.caretRangeFromPoint?.(bounds.left+Math.min(80,bounds.width/2),innerHeight*.4)?.startContainer;
   const passage=(visible?.parentElement)?.closest('.sentence');
   const index=!playing && passage ? Number(passage.dataset.i) : data.index;
   return {index,excerpt:sentences[index]?.text.slice(0,1500)||'',seconds:data.recordedTime||0};
 },
 restore(p) {
   if (!sentences.length) return false;
   let index=Math.min(p.index,sentences.length-1);
   if(sentences[index]?.text.slice(0,1500)!==p.excerpt){
     const match=sentences.findIndex(s=>s.text.slice(0,1500)===p.excerpt);
     if(match>=0)index=match;
   }
   data.recordedTime=p.seconds;
   if(recordedAudio.readyState && Number.isFinite(recordedAudio.duration))recordedAudio.currentTime=Math.min(p.seconds,recordedAudio.duration);
   mark(index,false);
   root.querySelector('[data-i="'+index+'"]')?.scrollIntoView({block:'center'});
   return true;
 },
 narrating(){return playing}
};
if(root.dataset.source){
 fetch(root.dataset.source).then(r=>{if(!r.ok)throw Error('File not found');return r.json()}).then(book=>{
  if(!Array.isArray(book.paragraphs))throw Error('Invalid manuscript');
  root.replaceChildren();loadedRevision=book.revision||loadedRevision;$('chapterRevision').textContent=loadedRevision.split(' — ')[0];
  for(const para of book.paragraphs){const el=document.createElement('p');el.textContent=para;root.appendChild(el)}prepareManuscript();
 }).catch(()=>{root.textContent='Chapter could not load. Please refresh the page.';setStatus('Could not load the manuscript.')});
}else prepareManuscript();
window.addEventListener('pagehide',()=>{if(supported)window.speechSynthesis.cancel();recordedAudio.pause();save()});
})();
