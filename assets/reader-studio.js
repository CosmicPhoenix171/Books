
(function(){
'use strict';
const $=id=>document.getElementById(id), root=$('chapter');
const bookId=root.dataset.book, chapterId=root.dataset.chapter, bookTitle=root.dataset.title, chapterTitle=root.dataset.chapterTitle;
const KEY=root.dataset.storageKey||'sv:studio:'+bookId+':'+chapterId;
const exportName=bookId+'-chapter-'+chapterId;
const oldRecorded=()=>{try{return JSON.parse(localStorage.getItem('sv:recorded:'+bookId+':'+chapterId)||'{}')}catch(e){return {}}};
let data={notes:[],index:0,bookmark:0,speed:1,fontSize:19};
try{Object.assign(data,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
if(!Array.isArray(data.notes))data.notes=[];
if(!Number.isFinite(data.speed)||data.speed<.6||data.speed>1.8)data.speed=1;
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(data))}catch(e){}};
let sentences=[],selected=-1,playing=false;
let loadedRevision=root.dataset.revision||'Current manuscript';
let recordedCues=[],recordedAudio=$('studioAudio'),recordedReady=false,recordedActive=-1,recordedBlock=-1,selectedEnd=-1,selectedExcerpt='',blocks=[];
const norm=s=>String(s).replace(/…/g,'...').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/\s+/g,' ').trim();
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const split=t=>{const matches=t.match(/[^.!?…]*[.!?…]+[”"’']?|[^.!?…]+$/g)||[t];const out=[];let leading='';for(const part of matches){if(part.trim()){out.push(leading+part);leading=''}else if(out.length)out[out.length-1]+=part;else leading+=part}if(leading&&out.length)out[out.length-1]+=leading;return out.length?out:[t]};
function scrollToIndex(i){const el=document.querySelector('[data-i="'+i+'"]');if(el&&$('autoScroll').checked)el.scrollIntoView({behavior:'smooth',block:'center'})}
function mark(i,doScroll=true){data.index=Math.max(0,Math.min(i,sentences.length-1));data.lastExcerpt=sentences[data.index]?.text||'';document.querySelectorAll('.sentence.active').forEach(el=>el.classList.remove('active'));const el=document.querySelector('[data-i="'+data.index+'"]');if(el){el.classList.add('active');if(doScroll)scrollToIndex(data.index)}save()}

function setStatus(message){$('status').textContent=message}
$('speed').value=data.speed;
$('speedLabel').textContent=data.speed.toFixed(1)+'×';
$('speed').oninput=e=>{
 data.speed=Number(e.target.value);
 recordedAudio.playbackRate=data.speed;
 $('speedLabel').textContent=data.speed.toFixed(1)+'×';
 save();
};
$('playSelection').onclick=()=>{if(selected<0){setStatus('Tap a passage first, then choose Read selection.');return}playRecording(selected)};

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
$('bookmark').onclick=()=>{data.bookmark=data.index;if(recordedReady)data.bookmarkTime=recordedAudio.currentTime;data.bookmarkExcerpt=sentences[data.index]?.text||'';save();$('status').textContent='Reading position saved at sentence '+(data.index+1)};
$('restore').onclick=()=>{mark(data.bookmark||0);scrollToIndex(data.index);if(recordedReady&&Number.isFinite(data.bookmarkTime))recordedAudio.currentTime=data.bookmarkTime};
$('notesJump').onclick=()=>$('notesPanel').scrollIntoView({behavior:'smooth'});
renderNotes();
function seekRecording(delta){if(recordedReady&&Number.isFinite(recordedAudio.duration))recordedAudio.currentTime=Math.max(0,Math.min(recordedAudio.duration,recordedAudio.currentTime+delta))}
$('rewind15').onclick=()=>seekRecording(-15);
$('forward15').onclick=()=>seekRecording(15);
recordedAudio.addEventListener('seeked',()=>{
 if(!recordedReady)return;
 syncRecording();
 if(recordedAudio.paused && recordedCues.length && $('autoScroll').checked)scrollToIndex(data.index);
});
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
 save();
}
recordedAudio.addEventListener('play',()=>{if(!recordedReady){recordedAudio.pause();return}playing=true;setStatus('Recorded Kokoro Heart · playing'+(recordedCues.length?'':' · text-follow timing unavailable'));syncRecording()});
recordedAudio.addEventListener('pause',()=>{if(!recordedReady)return;playing=false;save()});
recordedAudio.addEventListener('timeupdate',()=>{if(recordedReady)syncRecording()});
recordedAudio.addEventListener('ended',()=>{setStatus('Chapter complete.');root.querySelectorAll('.recorded-active').forEach(el=>el.classList.remove('recorded-active'))});
recordedAudio.addEventListener('error',()=>{if(recordedReady)setStatus('Recording could not load. Try reloading this chapter.')});
recordedAudio.addEventListener('loadedmetadata',()=>{const t=Number(data.recordedTime??oldRecorded().time??0);if(t>0&&t<recordedAudio.duration)recordedAudio.currentTime=t;recordedAudio.playbackRate=data.speed});
async function initRecording(){
 if(!root.dataset.audioManifest)return;
 try{
  const url=new URL(root.dataset.audioManifest,location.href),res=await fetch(url,{cache:'no-cache'});if(!res.ok)return;
  const m=await res.json();let audioUrl,cues=[];
  if(bookId==='still-operational'){
   if(m.voice!=='af_heart'||m.revision!==loadedRevision||Number(m.paragraphs)!==blocks.length||!m.fullFile)return;
   audioUrl=new URL(m.fullFile,new URL('../',url));
   let offset=0;for(const s of m.segments||[]){for(const c of s.cues||[])cues.push({paragraph:c.paragraph,start:offset+c.start});offset+=s.duration}
  }else{
   const item=m[chapterId];if(!item||item.voice!=='af_heart'||!item.audio||!item.timings)return;
   audioUrl=new URL(item.audio,url);
   const revision=/^[a-f0-9]{64}$/.test(item.source_sha256||'')?'?v='+item.source_sha256:'';
   audioUrl.search=revision;
   try{const tr=await fetch(new URL(item.timings+revision,url),{cache:'no-cache'});if(tr.ok){const v=await tr.json();if(v.paragraphs.length===blocks.length&&v.paragraphs.every((p,i)=>norm(p.text)===norm(blocks[i].textContent)))cues=v.paragraphs.map((p,i)=>({paragraph:i,start:p.start}))}}catch(e){/* Audio remains playable without timing alignment. */}
  }
  recordedCues=cues;recordedReady=true;
  const prior=oldRecorded();
  if(data.recordedTime===undefined&&Number.isFinite(prior.time))data.recordedTime=prior.time;
  recordedAudio.src=audioUrl.href;recordedAudio.preload='metadata';
  $('studioDownload').href=audioUrl.href;$('studioDownload').download=exportName+'-Heart.mp3';$('studioDownload').hidden=false;
  recordedAudio.hidden=false;
  $('recordedControls').hidden=false;
  $('chapterPlayer').hidden=false;
  $('playSelection').hidden=!cues.length;
  $('followSetting').hidden=!cues.length;
  if(cues.length)root.querySelectorAll('.sentence').forEach(el=>{
    el.title='Tap to attach a note. Double-click to play from here.';
    el.ondblclick=()=>playRecording(Number(el.dataset.i));
  });
  setStatus('Recorded Kokoro Heart');
 }catch(e){setStatus('Recording unavailable.')}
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
   span.title='Tap to attach a note.';
   span.onclick=()=>{if(window.getSelection()?.toString().trim())return;selectSentence(idx)};
   span.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();selectSentence(idx)}};
   el.appendChild(span);
  }
 }
 if(!sentences.length){setStatus('No manuscript passages available.');return}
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
window.addEventListener('pagehide',()=>{recordedAudio.pause();save()});
})();
