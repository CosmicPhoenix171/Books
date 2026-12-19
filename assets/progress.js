import {open,loadNotes} from './shared-notes.js?v=5';
const el = id => document.getElementById(id);
const login = el('googleLogin'), resume = el('resumeLatest'), status = el('syncStatus');
const {book,chapter} = el('chapter').dataset;
let account, db, ref, saved, last, dirty = false, ready = false;
let lastChapter, stopKey=()=>{};
let stopProgressWatch=()=>{};
document.body.classList.add('auth-required');
const signinGate=el('signinGate');
function setReadingAccess(allowed){
  document.body.classList.toggle('auth-required',!allowed);
  if(signinGate)signinGate.hidden=allowed;
}
const progressTime=p=>Number(p?.updatedAt)||0;
function save(){
  const p = window.readerPosition?.snapshot();
  if (!ready || !dirty || !p) return;
  dirty=false;
  const key=JSON.stringify(p);
  if (key===last) return;
  const owner=account;
  last=key;
  db.update(ref, {['chapters/'+chapter]:{...p,url:location.pathname},latest:chapter}).then(()=>{
    if(owner===account)status.textContent='Progress saved.';
  }).catch(()=>{
    if(owner===account){last=null;dirty=true;status.textContent='Sync failed. Check your connection or Firebase permissions.'}
  });
}
// Silent reading has its own position so scrolling never moves a bookmark.
let manualUntil = 0, viewPending = false, viewTimer;
function manualScroll() {
  if (ready && !document.body.classList.contains('notes-open')) manualUntil = Date.now()+1500;
}
window.addEventListener('wheel',manualScroll,{passive:true});
window.addEventListener('touchmove',manualScroll,{passive:true});
window.addEventListener('keydown',e=>{
  if (['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(e.key)) manualScroll();
});
window.addEventListener('pointerdown',e=>{if (e.clientX >= document.documentElement.clientWidth) manualScroll()});
window.addEventListener('scroll',()=>{
  if (!ready || Date.now()>manualUntil || window.readerPosition?.narrating()) return;
  viewPending=true;
  clearTimeout(viewTimer);
  viewTimer=setTimeout(saveView,900);
},{passive:true});
function saveView() {
  if (!ready || !viewPending) return;
  viewPending=false;
  const lines=el('chapter').querySelectorAll('.sentence');
  const y=innerHeight*0.4;
  if (!lines.length || lines[0].getBoundingClientRect().top>innerHeight ||
      lines[lines.length-1].getBoundingClientRect().bottom<0) return;
  let lo=0,hi=lines.length-1;
  while (lo<hi) {
    const mid=(lo+hi)>>1;
    if (lines[mid].getBoundingClientRect().bottom<y) lo=mid+1;
    else hi=mid;
  }
  const owner=account;
  db.set(db.child(ref,'reading/'+chapter),{
    index:lo,excerpt:lines[lo].textContent.trim().slice(0,1500),updatedAt:db.serverTimestamp()
  }).catch(()=>{if(owner===account)status.textContent='Could not sync your last viewed passage.'});
}
const audio=el('studioAudio');
audio.addEventListener('timeupdate',()=>{if(ready&&!audio.paused){viewPending=false;dirty=true}});
audio.addEventListener('pause',save);
setInterval(()=>{if(ready && window.readerPosition?.narrating())dirty=true;save()},5000);
document.addEventListener('visibilitychange',()=>{if(document.hidden){saveView();save()}});
document.addEventListener('reader-progress-changed',()=>{if(ready){viewPending=false;dirty=true;save()}});
resume.onclick=()=>{
  if(!saved){window.resumeLatest?.();return}
  if(!saved)return;
  if(lastChapter!==chapter){
    const to=sessionStorage.getItem('readerResumeUrl:'+book+':'+lastChapter);
    if(to && new URL(to,location.origin).origin===location.origin){location.href=to;return}
  }
  if(window.readerPosition?.restore(saved)){dirty=false;last=JSON.stringify(saved);status.textContent='Saved place restored.'}
};
login.disabled=true;
open().then(api=>{
  const {auth,db:database,authSDK}=api;
  db=database;
  login.disabled=false;
  login.onclick=async()=>{
    try{
      if(account){saveView();save();await authSDK.signOut(auth)}
      else await authSDK.signInWithPopup(auth,new authSDK.GoogleAuthProvider());
    }catch(e){status.textContent='Google sign-in could not finish ('+e.code+').'}
  };
  authSDK.onAuthStateChanged(auth,async user=>{
    stopKey();
    stopProgressWatch();
    stopProgressWatch=()=>{};
    account=user?.providerData.some(p=>p.providerId==='google.com')?user:null;
    ready=false;dirty=false;last=null;saved=null;
    clearTimeout(viewTimer);
    viewPending=false;manualUntil=0;
    resume.hidden=true;
    loadNotes(api,account);
    login.textContent=account?'Sign out':'Sign in with Google';
    setReadingAccess(Boolean(account));
    if(!account){status.textContent='';return}
    const owner=account;
    status.textContent='Loading saved progress…';
    stopKey=api.onProgressKey(user,async key=>{
      stopProgressWatch();
      ready=false;
      const target=db.ref(db.getDatabase(auth.app),'readerProgress/'+key+'/'+book);
      ref=target;
      try{
        const snapshot=await db.get(ref);
        if(owner!==account || target!==ref)return;
        const state=snapshot.val();
        lastChapter=String(state?.latest||chapter);
        const remoteSaved=state?.chapters?.[chapter];
        const localSaved=window.readerPosition?.snapshot();
        const keepLocal=localSaved && progressTime(localSaved)>progressTime(remoteSaved);
        saved=keepLocal?localSaved:remoteSaved;
        const restoreCurrent=!keepLocal && Boolean(remoteSaved) && lastChapter===chapter;
        resume.textContent='Go to bookmark';
        if(!keepLocal && lastChapter!==chapter && state?.chapters?.[lastChapter]?.url){
          const url=new URL(state.chapters[lastChapter].url,location.origin);
          if(url.origin===location.origin && url.pathname.startsWith('/Books/')){
            sessionStorage.setItem('readerResumeUrl:'+book+':'+lastChapter,url.pathname);
            saved=state.chapters[lastChapter];resume.textContent='Go to bookmark';
          }
        }else resume.textContent='Go to bookmark';
        if(restoreCurrent)window.readerPosition?.restore(remoteSaved);
        if(saved)resume.hidden=false;
        ready=true;
        if(keepLocal){
          dirty=true;
          save();
        }
        stopProgressWatch=db.onValue(ref,liveSnapshot=>{
          if(owner!==account || target!==ref)return;
          const liveState=liveSnapshot.val();
          const remote=liveState?.chapters?.[chapter];
          const local=window.readerPosition?.snapshot();
          if(!remote || !local || progressTime(remote)<=progressTime(local))return;
          saved=remote;
          lastChapter=String(liveState?.latest||chapter);
          if(lastChapter===chapter)window.readerPosition?.restore(remote);
          status.textContent='A newer saved place was synced.';
        });
        status.textContent=saved?'Signed in. Your saved place is available.':'Signed in. Progress sync is on.';
      }catch{if(owner===account && ref===target)status.textContent='Signed in. Firebase denied or could not load saved progress.'}
    });
  });
}).catch(()=>{login.disabled=true;status.textContent='Google sign-in is unavailable.'});
