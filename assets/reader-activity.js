import {readerId} from './reader-account.js?v=5';
// Send small ranges, never the manuscript, note body, email or device details.
export function track({auth,db},user){
  const root=document.getElementById('chapter');
  const audio=document.getElementById('studioAudio');
  const button=document.getElementById('markFinished');
  const status=document.getElementById('finishStatus');
  const lines=root.querySelectorAll('.sentence');
  const events=db.ref(db.getDatabase(auth.app),'readerActivity');
  const base={uid:readerId(user),book:root.dataset.book,chapter:Number(root.dataset.chapter),
    revision:root.dataset.contentId,next:root.dataset.next==='1',session:db.push(events).key};
  const controller=new AbortController();
  const on=(el,type,callback)=>el.addEventListener(type,callback,{signal:controller.signal,passive:true});
  const current=()=>!controller.signal.aborted && auth.currentUser===user;
  let lastAction=Date.now(), lastTick=lastAction, lastAudio=audio.currentTime;
  let pending=null,previous=null,first=true;
  function send(range){
    if(!current())return Promise.resolve(false);
    return db.push(events,{...base,...range,at:db.serverTimestamp()}).then(()=>true,()=>false);
  }
  function flush(){
    if(pending)send(pending);
    pending=null;
  }
  function add(mode,from,to,total,ms){
    if(!ms||!total)return;
    if(pending && (pending.mode!==mode || pending.total!==total || pending.ms+ms>30000 ||
       from>pending.to+1 || from<pending.from || (mode==='audio' && from!==pending.to)))flush();
    if(!pending)pending={mode,from,to,total,ms:0};
    pending.from=Math.min(pending.from,from);
    pending.to=Math.max(pending.to,to);
    pending.ms+=ms;
    if(pending.ms>=(first?4000:20000) || (mode==='audio' && to===total)){first=false;flush()}
  }
  // Ignore text hidden behind the controls and auxiliary drawers.
  function visible(){
    if(document.hidden||!document.hasFocus()||Date.now()-lastAction>90000||
       document.body.classList.contains('notes-open')||document.querySelector('#chapterUpdateDrawer.is-open'))return;
    const top=Math.max(0,document.querySelector('header.top')?.getBoundingClientRect().bottom||0);
    const dock=document.getElementById('chapterPlayer');
    const bottom=dock.hidden?innerHeight:Math.min(innerHeight,dock.getBoundingClientRect().top||innerHeight);
    let lo=0,hi=lines.length;
    while(lo<hi){
      const mid=(lo+hi)>>1;
      if(lines[mid].getBoundingClientRect().bottom<=top)lo=mid+1;else hi=mid;
    }
    let end=lo;
    while(end<lines.length && lines[end].getBoundingClientRect().top<bottom)end++;
    if(end>lo)return [lo+1,end];
  }
  function tick(pausing=false){
    const now=Date.now(), elapsed=now-lastTick, delta=audio.currentTime-lastAudio;
    const start=Math.round(1000*lastAudio),end=Math.round(1000*audio.currentTime);
    lastTick=now;lastAudio=audio.currentTime;
    if(elapsed<=0 || !current())return;
    if(!audio.paused || (pausing||audio.ended) && delta>0){
      previous=null;
      const total=Math.round(audio.duration*1000);
      if(!audio.seeking && Number.isFinite(total) && delta>0 && delta<=elapsed/1000*audio.playbackRate+0.35 && elapsed<=55000){
        const ms=Math.min(elapsed,Math.round(delta*1000/audio.playbackRate));
        if(end>start && end<=total && end-start<=ms*2+500)add('audio',start,end,total,ms);
      }
      return;
    }
    const range=visible();
    if(range && previous && elapsed<=5000)add('text',previous[0],previous[1],lines.length,elapsed);
    else flush();
    previous=range;
  }
  function reset(){flush();previous=null;lastAudio=audio.currentTime;lastTick=Date.now()}
  function interact(){
    if(Date.now()-lastAction>1800000){reset();base.session=db.push(events).key}
    lastAction=Date.now();
  }
  for(const type of ['wheel','touchstart','touchmove','pointerdown','keydown','focus'])on(window,type,interact);
  for(const type of ['seeking','seeked','playing','ratechange','waiting'])on(audio,type,reset);
  on(audio,'pause',()=>{tick(true);reset()});
  on(audio,'ended',reset);
  on(audio,'timeupdate',()=>{if(!audio.paused && Date.now()-lastTick>=1000)tick()});
  on(window,'blur',reset);
  on(document,'visibilitychange',reset);
  on(window,'pagehide',reset);
  on(document,'reader-progress-changed',()=>{
    const index=window.readerPosition.bookmark()?.index;
    if(index!=null)send({mode:'bookmark',from:index+1,to:index+1,total:lines.length,ms:0});
  });
  button.hidden=false;
  button.disabled=false;
  on(button,'click',async()=>{
    button.disabled=true;flush();
    const ok=await send({mode:'finished',from:lines.length,to:lines.length,total:lines.length,ms:0});
    if(!current())return;
    button.disabled=ok;
    status.textContent=ok?'Marked as finished.':'Could not save. Please retry.';
  });
  if(audio.paused)previous=visible();
  const timer=setInterval(tick,2000);
  return ()=>{flush();controller.abort();clearInterval(timer);button.hidden=true;status.textContent=''};
}
