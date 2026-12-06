/* Kokoro Heart narration for published Atherien chapters. Audio is generated locally, not uploaded. */
(() => {
'use strict';
const $=id=>document.getElementById(id), root=document.querySelector('.chapter-content'), article=document.querySelector('.chapter');
if(!root||!$('heart-play'))return;
const mobile=matchMedia('(max-width: 900px), (pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
if(mobile)return;
$('desktop-heart').hidden=false;
const key='sv:heart:atherien:'+article.dataset.chapter, voice='af_heart', modelId='onnx-community/Kokoro-82M-v1.0-ONNX';
const units=[];
const blocks=Array.from(root.querySelectorAll('p,li,blockquote')).filter(el=>!el.querySelector('p,li,blockquote'));
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('en',{granularity:'sentence'}):null;
function split(text){
 const pieces=segmenter?Array.from(segmenter.segment(text),x=>x.segment):text.match(/[^.!?…]+(?:[.!?…]+[”"’']?|$)/g)||[text];
 const out=[];let chunk='';
 for(const part of pieces){const s=part.trim();if(!s)continue;
  if(chunk&&chunk.length+s.length>300){out.push(chunk);chunk=''}
  if(s.length>350){if(chunk){out.push(chunk);chunk=''}let temp='';for(const w of s.split(/\s+/)){if(temp&&temp.length+w.length>300){out.push(temp);temp=''}temp+=(temp?' ':'')+w}if(temp)out.push(temp)}
  else chunk+=(chunk?' ':'')+s;
 }
 if(chunk)out.push(chunk);return out;
}
for(const el of blocks){const text=el.textContent.trim();if(text)for(const part of split(text))units.push({text:part,el})}
if(!units.length)return;
let settings={index:0,speed:1,engine:'heart',compute:'auto',follow:true};
try{Object.assign(settings,JSON.parse(localStorage.getItem(key)||'{}'))}catch(e){}
settings.index=Math.max(0,Math.min(units.length-1,Number(settings.index)||0));
if(![.85,1,1.15,1.3].includes(+settings.speed))settings.speed=1;
if(!['auto','cpu','gpu'].includes(settings.compute))settings.compute='auto';
if(!['heart','browser'].includes(settings.engine))settings.engine='heart';
const save=()=>{try{localStorage.setItem(key,JSON.stringify(settings))}catch(e){}};
let model=null,modelPromise=null,modelDevice='',modelPreference='',ctx=null,source=null;
let playing=false,paused=false,generating=false,token=0,speakSequence=0,dbPromise=null,queue=Promise.resolve(),pending=new Map(),memory=new Map(),currentBlock=null;
let storageFailed=false;
const supportsBrowser='speechSynthesis'in window&&'SpeechSynthesisUtterance'in window;
const AudioCtor=window.AudioContext||window.webkitAudioContext;
const status=t=>{$('heart-status').textContent=t};
const progress=(i,max=units.length)=>{$('heart-progress').value=Math.min(100,Math.max(0,i/max*100))};
const cacheKey=(i,speed)=>JSON.stringify(['kokoro-1.2.1',voice,speed,units[i].text]);
function db(){
 if(!window.indexedDB)return Promise.resolve(null);
 if(!dbPromise)dbPromise=new Promise(resolve=>{try{const r=indexedDB.open('stellar-vail-heart-v1',1);r.onupgradeneeded=()=>{r.result.createObjectStore('audio',{keyPath:'key'})};r.onsuccess=()=>resolve(r.result);r.onerror=r.onblocked=()=>resolve(null)}catch(e){resolve(null)}});
 return dbPromise;
}
async function readClip(k){
 const store=await db();if(!store)return null;
 return new Promise(resolve=>{try{const r=store.transaction('audio').objectStore('audio').get(k);r.onsuccess=()=>resolve(r.result||null);r.onerror=()=>resolve(null)}catch(e){resolve(null)}});
}
async function writeClip(k,clip){
 const store=await db();if(!store)return false;
 return new Promise(resolve=>{try{const t=store.transaction('audio','readwrite');t.oncomplete=()=>resolve(true);t.onerror=t.onabort=()=>resolve(false);t.objectStore('audio').put({key:k,samples:clip.samples,sampling_rate:clip.sampling_rate})}catch(e){resolve(false)}});
}
function remember(k,clip){memory.delete(k);memory.set(k,clip);while(memory.size>10)memory.delete(memory.keys().next().value)}
function loadModel(){
 if(model&&modelPreference===settings.compute)return Promise.resolve(model);
 if(modelPromise)return modelPreference===settings.compute?modelPromise:modelPromise.then(()=>loadModel());
 const preference=settings.compute;modelPreference=preference;
 modelPromise=(async()=>{
  status('Loading Kokoro Heart. The first download may be around 90 MB (CPU) or 310 MB (GPU).');
  const mod=await import('https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm');
  const report=p=>{if(!playing&&!generating)return;const percent=Number.isFinite(p?.progress)?' '+Math.round(p.progress)+'%':'';if(p?.status==='progress'||p?.status==='progress_total')status('Downloading Heart model'+percent+' · '+(p.file||'model files'))};
  const phone=matchMedia('(max-width:700px), (pointer:coarse)').matches;
  const gpu=preference==='gpu'||(preference==='auto'&&!phone);
  if(gpu&&navigator.gpu){try{if(await navigator.gpu.requestAdapter()){model=await mod.KokoroTTS.from_pretrained(modelId,{dtype:'fp32',device:'webgpu',progress_callback:report});modelDevice='GPU';return model}}catch(e){console.warn('Heart GPU unavailable',e)}}
  model=await mod.KokoroTTS.from_pretrained(modelId,{dtype:'q8',device:'wasm',progress_callback:report});modelDevice='CPU';return model;
 })().finally(()=>{modelPromise=null});
 return modelPromise;
}
async function clipFor(i,speed,active){
 const k=cacheKey(i,speed);if(memory.has(k))return memory.get(k);
 const pendingKey=active+'|'+k;if(pending.has(pendingKey))return pending.get(pendingKey);
 const p=queue.then(async()=>{
  const stored=await readClip(k);if(stored?.samples?.length){remember(k,stored);return stored}
  if(active!==token)throw new Error('Cancelled');
  let tts=await loadModel();
  if(active!==token)throw new Error('Cancelled');
  let raw;
  try{raw=await tts.generate(units[i].text,{voice,speed})}
  catch(e){if(modelDevice!=='GPU')throw e;model=null;modelPromise=null;const old=settings.compute;settings.compute='cpu';try{tts=await loadModel();raw=await tts.generate(units[i].text,{voice,speed})}finally{settings.compute=old;modelPreference=old}}
  const samples=raw?.audio??raw?.data;if(!samples?.length)throw Error('Heart returned no audio.');
  const clip={samples:samples instanceof Float32Array?samples:Float32Array.from(samples),sampling_rate:raw.sampling_rate||24000};
  remember(k,clip);if(!await writeClip(k,clip))storageFailed=true;return clip;
 });
 pending.set(pendingKey,p);queue=p.catch(()=>{});p.finally(()=>pending.delete(pendingKey)).catch(()=>{});return p;
}
function update(){
 $('heart-play').textContent=playing?(paused?'Resume':'Pause'):'Play';
 $('heart-dock-play').textContent=playing?(paused?'Resume':'Pause'):'Play';
 $('heart-dock').hidden=!playing;document.body.classList.toggle('heart-dock-open',playing);
 $('heart-generate').disabled=generating||playing||settings.engine!=='heart';
 $('heart-cancel').hidden=!generating;$('heart-play').disabled=generating;
 for(const id of ['heart-back','heart-next','heart-engine','heart-speed','heart-compute'])$(id).disabled=generating;
 $('heart-count').textContent='Passage '+(settings.index+1)+' / '+units.length;
 $('heart-dock-count').textContent=(settings.index+1)+' / '+units.length;
 $('heart-dock-label').textContent=settings.engine==='heart'?'Kokoro Heart':'Device voice';
}
function mark(i,scroll=true){settings.index=Math.max(0,Math.min(units.length-1,i));if(currentBlock)currentBlock.classList.remove('heart-active');currentBlock=units[settings.index].el;currentBlock.classList.add('heart-active');if(scroll&&settings.follow)currentBlock.scrollIntoView({behavior:'smooth',block:'center'});progress(settings.index);save();update()}
function haltAudio(){if(source){source.onended=null;try{source.stop();source.disconnect()}catch(e){}source=null}if(supportsBrowser)window.speechSynthesis.cancel()}
function stop(message='Stopped. Tap Play to continue.'){token++;playing=false;paused=false;generating=false;haltAudio();update();save();status(message)}
function advance(t){if(t!==token||!playing)return;if(settings.index+1>=units.length){stop('Chapter complete.');progress(units.length);return}mark(settings.index+1);speak(t)}
async function speak(t){
 if(t!==token||!playing||paused)return;
 const sequence=++speakSequence,i=settings.index,speed=+settings.speed;
 if(settings.engine==='browser'){
  if(!supportsBrowser){stop('Device speech is unavailable. Choose Kokoro Heart.');return}
  const utterance=new SpeechSynthesisUtterance(units[i].text);utterance.lang='en-US';utterance.rate=speed;
  utterance.onend=()=>advance(t);utterance.onerror=e=>{if(t===token&&playing&&e.error!=='canceled'&&e.error!=='interrupted')stop('Device narration interrupted. Tap Play to retry.')};
  status('Device voice · passage '+(i+1)+' of '+units.length);window.speechSynthesis.speak(utterance);return;
 }
 status('Preparing Heart audio · passage '+(i+1)+' of '+units.length);
 try{
  const audio=await clipFor(i,speed,t);if(t!==token||sequence!==speakSequence||!playing||paused)return;
  if(ctx.state==='suspended')await ctx.resume();
  if(t!==token||sequence!==speakSequence||!playing||paused)return;
  const buf=ctx.createBuffer(1,audio.samples.length,audio.sampling_rate);buf.copyToChannel(audio.samples,0);
  const src=ctx.createBufferSource();src.buffer=buf;src.connect(ctx.destination);source=src;
  src.onended=()=>{if(source!==src)return;source=null;src.disconnect();advance(t)};src.start();
  status('Kokoro Heart · passage '+(i+1)+' of '+units.length+(storageFailed?' · storage unavailable; audio may regenerate.':''));
  if(i+1<units.length)clipFor(i+1,speed,t).catch(()=>{});
 }catch(e){if(t===token&&sequence===speakSequence)stop('Heart could not play: '+(e?.message||'unknown error')+'. Try Compact CPU or Device voice.')}
}
function startAt(i){
 document.getElementById('recorded-audio')?.pause();
 if(generating)return;
 token++;haltAudio();playing=true;paused=false;mark(i);
 if(settings.engine==='heart'){if(!AudioCtor){stop('Audio is not supported. Choose Device voice.');return}
  try{if(!ctx)ctx=new AudioCtor();ctx.resume().catch(()=>{})}catch(e){stop('Audio unavailable: '+e.message);return}}
 speak(token);
}
function toggle(){
 if(generating)return;
 if(!playing){startAt(settings.index);return}
 paused=!paused;
 if(settings.engine==='heart'){if(paused)ctx?.suspend().catch(()=>{});else{ctx?.resume().catch(()=>{});if(!source)speak(token)}}
 else if(supportsBrowser){if(paused)window.speechSynthesis.pause();else window.speechSynthesis.resume()}
 status(paused?'Paused.':'Narration resumed.');update();
}
async function generateAll(){
 document.getElementById('recorded-audio')?.pause();
 if(playing||generating||settings.engine!=='heart')return;
 if(!await db()){status('Persistent browser storage is unavailable. Use Play to generate on demand.');return}
 if(playing||generating||settings.engine!=='heart')return;
 generating=true;storageFailed=false;const t=++token,speed=+settings.speed;update();progress(0);
 try{
  for(let i=0;i<units.length;i++){if(t!==token)return;status('Generating and saving passage '+(i+1)+' of '+units.length+' · keep this tab open.');const clip=await clipFor(i,speed,t);if(t!==token)return;const k=cacheKey(i,speed);if(!await readClip(k)&&!await writeClip(k,clip))throw Error('Browser storage is full or unavailable');progress(i+1)}
  if(t!==token)return;generating=false;update();status('Chapter audio generated and saved on this device at '+speed+'×. Tap Play to listen.');
 }catch(e){if(t===token){generating=false;update();status('Generation stopped: '+(e?.message||e)+'. Saved passages can be reused; try again or use Play.')}} 
}
$('heart-engine').value=settings.engine;$('heart-speed').value=String(settings.speed);$('heart-compute').value=settings.compute;$('heart-follow').checked=settings.follow;
$('heart-engine').onchange=e=>{stop();settings.engine=e.target.value;save();update();status(settings.engine==='heart'?'Heart selected. Tap Play or Generate entire chapter.':'Device voice selected. Tap Play.')};
$('heart-speed').onchange=e=>{const was=playing;stop();settings.speed=+e.target.value;save();if(was)startAt(settings.index)};
$('heart-compute').onchange=e=>{stop();settings.compute=e.target.value;model=null;save();status('Processing preference saved. Tap Play or Generate entire chapter.')};
$('heart-follow').onchange=e=>{settings.follow=e.target.checked;save()};
$('heart-play').onclick=$('heart-dock-play').onclick=toggle;
$('heart-back').onclick=$('heart-dock-back').onclick=()=>startAt(settings.index-1);
$('heart-next').onclick=$('heart-dock-next').onclick=()=>startAt(settings.index+1);
$('heart-stop').onclick=$('heart-dock-stop').onclick=()=>stop();
$('heart-generate').onclick=generateAll;$('heart-cancel').onclick=()=>stop('Generation cancelled. Already saved passages remain cached.');
window.addEventListener('pagehide',()=>{token++;haltAudio();save()});
update();progress(settings.index);
})();
