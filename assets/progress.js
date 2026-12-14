import {open} from './shared-notes.js?v=2';
const el = id => document.getElementById(id);
const login = el('googleLogin'), resume = el('resumeLatest'), status = el('syncStatus');
const {book,chapter} = el('chapter').dataset;
let account, db, ref, saved, last, dirty = false, ready = false;
let lastChapter;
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
window.addEventListener('scroll',()=>{const bounds=el('chapter').getBoundingClientRect();if(ready && bounds.top < innerHeight*.4 && bounds.bottom > innerHeight*.4)dirty=true},{passive:true});
const audio=el('studioAudio');
audio.addEventListener('timeupdate',()=>{if(ready&&!audio.paused)dirty=true});
audio.addEventListener('pause',save);
setInterval(()=>{if(ready && window.readerPosition?.narrating())dirty=true;save()},5000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)save()});
document.addEventListener('reader-progress-changed',()=>{if(ready){dirty=true;save()}});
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
open().then(({auth,db:database,authSDK})=>{
  db=database;
  login.disabled=false;
  login.onclick=async()=>{
    try{
      if(account){save();await authSDK.signOut(auth)}
      else await authSDK.signInWithPopup(auth,new authSDK.GoogleAuthProvider());
    }catch(e){status.textContent='Google sign-in could not finish ('+e.code+').'}
  };
  authSDK.onAuthStateChanged(auth,async user=>{
    stopProgressWatch();
    stopProgressWatch=()=>{};
    account=user?.providerData.some(p=>p.providerId==='google.com')?user:null;
    ready=false;dirty=false;last=null;saved=null;
    login.textContent=account?'Sign out':'Sign in with Google';
    setReadingAccess(Boolean(account));
    if(!account){status.textContent='';return}
    const owner=account;
    ref=db.ref(db.getDatabase(auth.app),'readerProgress/'+user.uid+'/'+book);
    try{
      const snapshot=await db.get(ref);
      if(owner!==account)return;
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
        if(owner!==account)return;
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
    }catch{if(owner===account)status.textContent='Signed in. Firebase denied or could not load saved progress.'}
  });
}).catch(()=>{login.disabled=true;status.textContent='Google sign-in is unavailable.'});
