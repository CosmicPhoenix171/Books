
(function(){
'use strict';
const $=id=>document.getElementById(id), root=$('chapter');
const bookId=root.dataset.book, chapterId=root.dataset.chapter, bookTitle=root.dataset.title, chapterTitle=root.dataset.chapterTitle;
const KEY=root.dataset.storageKey||'sv:studio:'+bookId+':'+chapterId;
const RESUME_KEY='sv:resume:latest';
const themeKey='sv:reader-theme';
const exportName=bookId+'-chapter-'+chapterId;
const oldRecorded=()=>{try{return JSON.parse(localStorage.getItem('sv:recorded:'+bookId+':'+chapterId)||'{}')}catch(e){return {}}};
let publicNotes=[],changedPassages=[],highlightChanged=true;
let data={index:0,bookmark:0,speed:1,fontSize:19};
try{Object.assign(data,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}

if(!Number.isFinite(data.speed)||data.speed<.6||data.speed>1.8)data.speed=1;
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(data))}catch(e){}};
function readResume(){try{return JSON.parse(localStorage.getItem(RESUME_KEY)||'null')}catch(e){return null}}
function writeResume(kind,force=false){
 const now=Date.now();
 if(kind==='audio'&&!force&&now-lastResumeWrite<1000)return;
 lastResumeWrite=now;
 const item={kind,book:bookId,chapter:chapterId,url:location.pathname,updatedAt:now,index:kind==='bookmark'?data.bookmark:data.index,excerpt:kind==='bookmark'?data.bookmarkExcerpt:data.lastExcerpt,seconds:data.recordedTime||0};
 try{localStorage.setItem(RESUME_KEY,JSON.stringify(item))}catch(e){}
 updateResumeButton();
}
function updateResumeButton(){
 const button=$('resumeLatest'),item=readResume();
 if(!button)return;
 button.hidden=!item;
 if(item)button.textContent='Go to bookmark';
}
let sentences=[],selected=-1,playing=false;
let loadedRevision=root.dataset.revision||'Current manuscript';
let recordedCues=[],recordedAudio=$('studioAudio'),recordedReady=false,recordedActive=-1,recordedBlock=-1,selectedEnd=-1,selectedExcerpt='',blocks=[];
let lastResumeWrite=0;
const themeSelect=$('readerTheme');
let readerTheme='cosmic';
try{readerTheme=localStorage.getItem(themeKey)||'cosmic'}catch(e){}
if(!['cosmic','night','paper'].includes(readerTheme))readerTheme='cosmic';
document.documentElement.dataset.readerTheme=readerTheme;
if(themeSelect){themeSelect.value=readerTheme;themeSelect.onchange=event=>{readerTheme=event.target.value;document.documentElement.dataset.readerTheme=readerTheme;try{localStorage.setItem(themeKey,readerTheme)}catch(e){}}}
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
 const hasNotes=i>=0&&root.querySelector('[data-i="'+i+'"]')?.classList.contains('annotated');
 document.dispatchEvent(new CustomEvent('chapter-note-selected',{detail:{excerpt:hasNotes?selectedExcerpt:undefined}}));
 if(hasNotes)openNotesDrawer();
 refreshSelection();
}
function captureSelection(){
 const sel=window.getSelection();if(!sel||sel.isCollapsed||!sel.rangeCount)return false;
 const range=sel.getRangeAt(0);if(!root.contains(range.startContainer)||!root.contains(range.endContainer))return false;
 const hits=Array.from(root.querySelectorAll('.sentence')).filter(el=>range.intersectsNode(el));
 const excerpt=sel.toString().trim();if(!hits.length||!excerpt)return false;
 selectSentence(+hits[0].dataset.i,+hits[hits.length-1].dataset.i,excerpt);sel.removeAllRanges();return true;
}
const actions=document.createElement('div');
actions.className='selection-note';
actions.hidden=true;
actions.setAttribute('role','group');
actions.setAttribute('aria-label','Selected passage');
document.body.appendChild(actions);
function selectionButton(label,handler){
 const button=document.createElement('button');
 button.type='button';button.className='btn primary';button.textContent=label;
 button.addEventListener('pointerdown',event=>event.preventDefault());
 button.onclick=handler;
 actions.appendChild(button);
}
function refreshSelection(){
 if(notesDrawer?.classList.contains('is-open')){
  actions.hidden=true;
  return;
 }
 const sel=window.getSelection();
 const highlighted=sel && !sel.isCollapsed && sel.toString().trim() && root.contains(sel.anchorNode) && root.contains(sel.focusNode);
 actions.hidden=selected<0 && !highlighted;
 if(actions.hidden)return;
 const range=highlighted ? sel.getRangeAt(0) : null;
 const target=range ? range.getBoundingClientRect() : root.querySelector('[data-i="'+selected+'"]')?.getBoundingClientRect();
 if(!target)return;
 requestAnimationFrame(()=>{
  const gap=10, width=actions.offsetWidth, height=actions.offsetHeight;
  let left=target.left+(target.width-width)/2;
  let top=target.bottom+gap;
  if(top+height>innerHeight-12)top=target.top-height-gap;
  left=Math.max(12,Math.min(left,innerWidth-width-12));
  top=Math.max(12,top);
  actions.style.left=left+'px';
  actions.style.top=top+'px';
 });
}
function editSelectedNote(){
 if(!captureSelection() && selected<0){setStatus('Select a passage first.');return}
 actions.hidden=true;
 openNotesDrawer();
 $('noteText').focus({preventScroll:true});
}
const notesDrawer=$('notesDrawer');
let notesReturnTarget;
function openNotesDrawer(opener = root.querySelector('.active-note')){
 if(!notesDrawer || notesDrawer.classList.contains('is-open'))return;
 notesReturnTarget=opener || $('notesJump');
 actions.hidden=true;
 notesDrawer.classList.add('is-open');
 notesDrawer.setAttribute('aria-hidden','false');
 document.body.classList.add('notes-open');
 $('notesPanel').scrollTop=0;
 $('closeNotes')?.focus({preventScroll:true});
}
function closeNotesDrawer(){
 if(!notesDrawer || !notesDrawer.classList.contains('is-open'))return;
 notesReturnTarget?.focus({preventScroll:true});
 notesReturnTarget=null;
 notesDrawer.classList.remove('is-open');
 notesDrawer.setAttribute('aria-hidden','true');
 document.body.classList.remove('notes-open');
}
function showBookmark(){
 root.querySelector('.bookmarked')?.classList.remove('bookmarked');
 const valid=Boolean(data.bookmarkExcerpt && sentences[data.bookmark]?.text===data.bookmarkExcerpt);
 $('restore').hidden=!valid;
 if(valid)root.querySelector('[data-i="'+data.bookmark+'"]')?.classList.add('bookmarked');
}
function recordingCueForSentence(index){
 const paragraph=sentences[index]?.paragraph;
 return recordedCues.find(cue=>cue.paragraph===paragraph);
}
function moveAudioToSentence(index){
 const cue=recordingCueForSentence(index);
 if(!cue)return false;
 data.index=index;
 data.lastExcerpt=sentences[index]?.text||'';
 data.recordedTime=cue.start;
 if(recordedReady&&Number.isFinite(recordedAudio.duration)){
  recordedAudio.currentTime=Math.min(cue.start,recordedAudio.duration);
 }
 return true;
}
selectionButton('Bookmark line',()=>{
 captureSelection();
 if(selected<0)return;
 data.bookmark=selected;
 data.bookmarkExcerpt=sentences[selected].text;
 data.bookmarkUpdatedAt=Date.now();
 moveAudioToSentence(selected);
 save();writeResume('bookmark',true);showBookmark();selectSentence(-1);
 document.dispatchEvent(new CustomEvent('reader-progress-changed'));
 setStatus('Line bookmarked.');
});
selectionButton('Add note',editSelectedNote);
document.addEventListener('selectionchange',refreshSelection);
window.addEventListener('scroll',refreshSelection,{passive:true});
window.addEventListener('resize',refreshSelection);
document.addEventListener('pointerdown',event=>{
 if(!root.contains(event.target) && !actions.contains(event.target) && !event.target.closest('#notesPanel,#highlightNote'))actions.hidden=true;
});
$('highlightNote').addEventListener('pointerdown',event=>event.preventDefault());
$('highlightNote').onclick=editSelectedNote;
$('clearSelection').onclick=()=>selectSentence(-1);
function refreshAnnotations(){
 const passages=sentences.map(sentence=>norm(sentence.text));
 const starts=[];
 let offset=0;
 for(const passage of passages){starts.push(offset);offset+=passage.length+1}
 const chapterText=passages.join(' ');
 const annotated=new Set();
 for(const note of publicNotes){
  const quote=norm(note.excerpt);
  const start=quote ? chapterText.indexOf(quote) : -1;
  if(start<0 || chapterText.indexOf(quote,start+1)!==-1)continue;
  const end=start+quote.length;
  starts.forEach((pos,i)=>{if(pos<end && pos+passages[i].length>start)annotated.add(i)});
 }
 root.querySelectorAll('.sentence').forEach(el=>el.classList.toggle('annotated',annotated.has(Number(el.dataset.i))));
}
function normalizeChangedText(text){
 return String(text).replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/[`*_>#]/g,'').replace(/\s+/g,' ').trim();
}
function refreshChangedLines(){
 const lines=changedPassages.map(normalizeChangedText).filter(line=>line.length>=20);
 root.querySelectorAll('.sentence').forEach(el=>{
  const sentence=normalizeChangedText(el.textContent);
  const changed=highlightChanged&&lines.some(line=>sentence.includes(line)||line.includes(sentence));
  el.classList.toggle('changed',changed);
 });
}
document.addEventListener('chapter-notes-loaded',event=>{
 publicNotes=event.detail;
 refreshAnnotations();
});
document.addEventListener('chapter-changes-loaded',event=>{
 changedPassages=Array.isArray(event.detail?.lines)?event.detail.lines:[];
 refreshChangedLines();
});
document.addEventListener('chapter-change-highlighting',event=>{
 highlightChanged=event.detail?.enabled===true;
 refreshChangedLines();
});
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
 save();writeResume('audio');
}
$('restore').onclick=()=>{
 const line=root.querySelector('.bookmarked');
 if(!line)return;
 moveAudioToSentence(data.bookmark);
 mark(data.bookmark,false);
 save();writeResume('bookmark',true);
 line.focus({preventScroll:true});
 line.scrollIntoView({behavior:'smooth',block:'center'});
};
$('notesJump').onclick=()=>{openNotesDrawer($('notesJump'));document.dispatchEvent(new CustomEvent('chapter-note-selected',{detail:{showAll:true}}))};
$('closeNotes')?.addEventListener('click',closeNotesDrawer);
notesDrawer?.addEventListener('click',event=>{if(event.target===notesDrawer)closeNotesDrawer()});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&notesDrawer?.classList.contains('is-open'))closeNotesDrawer()});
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
 data.audioUpdatedAt=Date.now();
 const duration=recordedAudio.duration;
 if(recordedCues.length){
  let lo=0,hi=recordedCues.length-1;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(recordedCues[mid].start<=t)lo=mid;else hi=mid-1}
  const cue=recordedCues[lo];
  if(cue.paragraph!==recordedBlock){recordedBlock=cue.paragraph;const i=sentences.findIndex(s=>s.paragraph===cue.paragraph);if(i>=0){mark(i,!recordedAudio.paused);root.querySelectorAll('.recorded-active').forEach(el=>el.classList.remove('recorded-active'));blocks[cue.paragraph]?.classList.add('recorded-active')}}
 }
 save();
}
recordedAudio.addEventListener('play',()=>{if(!recordedReady){recordedAudio.pause();return}playing=true;setStatus('Recorded Kokoro Heart · playing'+(recordedCues.length?'':' · text-follow timing unavailable'));syncRecording()});
recordedAudio.addEventListener('pause',()=>{if(!recordedReady)return;playing=false;save();writeResume('audio',true)});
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
    el.title='Select to bookmark or add a note. Double-click to play from here.';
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
   span.title='Select to bookmark or add a note.';
   span.onclick=()=>{if(window.getSelection()?.toString().trim())return;selectSentence(idx)};
   span.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();selectSentence(idx)}};
   el.appendChild(span);
  }
 }
 if(!sentences.length){setStatus('No manuscript passages available.');return}
 reconcileSavedLocations();showBookmark();mark(data.index,false);refreshAnnotations();
 refreshChangedLines();
 setStatus('Ready · '+blocks.length+' paragraphs, '+sentences.length+' passages. Tap Play to begin.');
 try{localStorage.setItem('sv:book:'+bookId,chapterId)}catch(e){}
 initRecording();
}
window.readerPosition = {
 snapshot() {
   if (!sentences.length) return null;
   const index=!playing&&data.bookmarkExcerpt?data.bookmark:data.index;
   return {index,excerpt:sentences[index]?.text.slice(0,1500)||'',seconds:data.recordedTime||0,updatedAt:Math.max(data.audioUpdatedAt||0,data.bookmarkUpdatedAt||0)};
 },
 restore(p) {
   if (!sentences.length) return false;
   let index=Math.min(p.index,sentences.length-1);
   if(sentences[index]?.text.slice(0,1500)!==p.excerpt){
     const match=sentences.findIndex(s=>s.text.slice(0,1500)===p.excerpt);
     if(match>=0)index=match;
   }
   data.bookmark=index;
   data.bookmarkExcerpt=sentences[index]?.text||p.excerpt||'';
   data.bookmarkUpdatedAt=Number(p.updatedAt)||data.bookmarkUpdatedAt||Date.now();
   data.recordedTime=p.seconds;
   if(recordedAudio.readyState && Number.isFinite(recordedAudio.duration))recordedAudio.currentTime=Math.min(p.seconds,recordedAudio.duration);
   mark(index,false);
   showBookmark();
   root.querySelector('[data-i="'+index+'"]')?.scrollIntoView({block:'center'});
   return true;
 },
 narrating(){return playing}
};
function resumeLatest(){
 const item=readResume();
 if(!item)return;
 if(item.chapter!==chapterId&&item.url){location.href=item.url;return}
 const index=Number.isFinite(item.index)?item.index:0;
 if(item.kind==='bookmark'){
  const match=matchPriorSentence(item.excerpt,index);
  const bookmarkIndex=match>=0?match:index;
  data.bookmark=bookmarkIndex;
  data.bookmarkExcerpt=sentences[bookmarkIndex]?.text||item.excerpt||'';
  moveAudioToSentence(bookmarkIndex);
  mark(bookmarkIndex,false);showBookmark();
 }else{
  data.recordedTime=Number(item.seconds)||0;
  mark(index,false);
  if(recordedReady&&Number.isFinite(recordedAudio.duration))recordedAudio.currentTime=Math.min(data.recordedTime,recordedAudio.duration);
  save();
 }
 root.querySelector('[data-i="'+data.index+'"]')?.scrollIntoView({behavior:'smooth',block:'center'});
}
window.resumeLatest=resumeLatest;
$('resumeLatest')?.addEventListener('click',resumeLatest);
updateResumeButton();
if(root.dataset.source){
 fetch(root.dataset.source).then(r=>{if(!r.ok)throw Error('File not found');return r.json()}).then(book=>{
  if(!Array.isArray(book.paragraphs))throw Error('Invalid manuscript');
  root.replaceChildren();loadedRevision=book.revision||loadedRevision;$('chapterRevision').textContent=loadedRevision.split(' — ')[0];
  for(const para of book.paragraphs){const el=document.createElement('p');el.textContent=para;root.appendChild(el)}prepareManuscript();
 }).catch(()=>{root.textContent='Chapter could not load. Please refresh the page.';setStatus('Could not load the manuscript.')});
}else prepareManuscript();
window.addEventListener('pagehide',()=>{recordedAudio.pause();save()});
})();
