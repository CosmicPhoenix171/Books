(() => {
'use strict';
const $=id=>document.getElementById(id), box=document.querySelector('.recorded-reader'), article=document.querySelector('.chapter'), audio=$('recorded-audio');
if(!box||!article||!audio)return;
const chapter=Number(article.dataset.chapter), base=box.dataset.audioDir, status=$('recorded-status'), key='sv:recorded:atherien:'+chapter;
let cues=[], blocks=[], active=null, restored=false;
const read=()=>{try{return JSON.parse(localStorage.getItem(key)||'{}')}catch(e){return {}}};
const initial=read();
function save(){try{localStorage.setItem(key,JSON.stringify({time:audio.currentTime||0,rate:audio.playbackRate||1,follow:$('recorded-follow').checked}))}catch(e){}}
const norm=s=>s.replace(/…/g,'...').replace(/\s+/g,' ').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').trim();
async function init(){
 try{
  const response=await fetch(base+'manifest.json',{cache:'no-cache'});
  if(!response.ok)throw Error('not published');
  const manifest=await response.json(), item=manifest[String(chapter)];
  if(!item||item.audio!==`chapter-${chapter}.mp3`||item.timings!==`chapter-${chapter}.json`)throw Error('not published');
  const revision=/^[a-f0-9]{64}$/.test(item.source_sha256)?'?v='+item.source_sha256:'';
  const file=base+item.audio+revision;
  audio.src=file;audio.hidden=false;$('recorded-tools').hidden=false;
  $('recorded-download').href=file;$('recorded-download').download='Atherien-Chapter-'+chapter+'-Heart.mp3';
  const mins=Math.round(Number(item.duration)/60);
  status.textContent='Pre-generated Heart recording'+(Number.isFinite(mins)?' · about '+mins+' min':'')+'. No AI model download needed.';
  if([.85,1,1.15,1.3,1.5].includes(initial.rate)){$('recorded-speed').value=String(initial.rate);audio.playbackRate=initial.rate}
  if(typeof initial.follow==='boolean')$('recorded-follow').checked=initial.follow;
  try{
   const res=await fetch(base+item.timings+revision,{cache:'no-cache'});if(!res.ok)return;
   const data=await res.json();const candidates=Array.from(document.querySelector('.chapter-content').querySelectorAll('p,li,blockquote')).filter(el=>!el.querySelector('p,li,blockquote')&&el.textContent.trim());
   if(data.paragraphs.length===candidates.length&&data.paragraphs.every((x,i)=>norm(x.text)===norm(candidates[i].textContent))){cues=data.paragraphs;blocks=candidates}
  }catch(e){}
 }catch(e){status.textContent='The pre-generated recording has not been published yet. Phone playback will be available once the MP3 is deployed. Desktop live narration remains optional.'}
}
audio.addEventListener('loadedmetadata',()=>{if(!restored){restored=true;if(Number.isFinite(initial.time)&&initial.time>0&&initial.time<audio.duration-2)audio.currentTime=initial.time}});
audio.addEventListener('play',()=>{if($('heart-dock')&&!$('heart-dock').hidden)$('heart-stop')?.click()});
audio.addEventListener('error',()=>{status.textContent='Recording could not be loaded. Check your connection or try again after the audio is published.'});
let lastSaved=0;
audio.addEventListener('timeupdate',()=>{
 if(Date.now()-lastSaved>3000){save();lastSaved=Date.now()}
 if(!cues.length)return;
 let lo=0,hi=cues.length-1;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(cues[mid].start<=audio.currentTime)lo=mid;else hi=mid-1}
 const el=blocks[lo];if(el!==active){active?.classList.remove('heart-active');active=el;if(!audio.paused){active.classList.add('heart-active');if($('recorded-follow').checked)active.scrollIntoView({behavior:'smooth',block:'center'})}}
});
audio.addEventListener('pause',save);audio.addEventListener('ended',()=>{active?.classList.remove('heart-active');save()});
$('recorded-speed').onchange=e=>{audio.playbackRate=+e.target.value;save()};
$('recorded-follow').onchange=save;
window.addEventListener('pagehide',()=>{if(!audio.hidden)save()});
init();
})();
