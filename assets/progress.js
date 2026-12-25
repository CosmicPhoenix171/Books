import {open,loadNotes} from './shared-notes.js?v=7';
import {isGuest,isReader,signInWithUsername,addGoogle} from './reader-account.js?v=4';
const el = id => document.getElementById(id);
const login = el('googleLogin'), resume = el('resumeLatest'), status = el('syncStatus');
const {book,chapter} = el('chapter').dataset;
let account, db, ref, saved, last, dirty = false, ready = false;
let otherPlace=null;
let features=false, stopKey=()=>{}, stopActivity=()=>{};
const params=new URLSearchParams(location.hash.slice(1));
const review=params.has('review');
const root=el('chapter');
const linesReady=new Promise(resolve=>{
  if(root.querySelector('.sentence'))resolve();
  else document.addEventListener('studio-ready',resolve,{once:true});
});
const content=linesReady.then(async()=>{
  const lines=[...root.querySelectorAll('.sentence')].map(x=>x.textContent.trim());
  root.dataset.contentId=await fingerprint(lines.join('\n'));
  return lines;
});
async function fingerprint(value){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes).slice(0,8),x=>x.toString(16).padStart(2,'0')).join('');
}
async function reviewPassage(owner){
  const lines=await content;
  let index=Number(params.get('review'));
  const excerpt=params.get('line');
  if(excerpt && await fingerprint(lines[index]?.slice(0,1500)||'')!==excerpt){
    const ids=await Promise.all(lines.map(x=>fingerprint(x.slice(0,1500))));
    if(ids[index]!==excerpt)index=ids.indexOf(excerpt)===ids.lastIndexOf(excerpt)?ids.indexOf(excerpt):-1;
  }else if(!excerpt && params.get('v')!==root.dataset.contentId)index=-1;
  if(owner!==account)return;
  const target=root.querySelectorAll('.sentence')[index];
  const msg=el('reviewStatus');
  msg.hidden=false;
  msg.textContent=target?'Review mode · Your saved place will not change.':'Review mode · The passage changed or could not be matched.';
  if(target){
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'center'});
    target.style.outline='2px solid currentColor';
  }
  if(params.has('notes'))el('notesJump').click();
}
let stopProgressWatch=()=>{};
const link=el('linkGoogle');
const signinGate=el('signinGate'),opening=el('chapterOpening');
let leaving=false,slowTimer,openingTimer;
window.addEventListener('pagehide',()=>{leaving=true},{capture:true});
window.addEventListener('pageshow',()=>{leaving=false},{capture:true});
function readingState(state,user){
  const pending=state==='opening';
  document.body.classList.toggle('auth-required',state!=='reading');
  document.body.classList.toggle('session-pending',pending);
  signinGate.hidden=state!=='guest';
  opening.hidden=!pending;
  login.hidden=pending;
  login.disabled=pending;
  login.textContent=pending?'':user?'Sign out':'Sign in with Google';
  link.hidden=pending||!isGuest(user);
  if(!pending){clearTimeout(slowTimer);clearTimeout(openingTimer)}
}
function unavailable(){
  clearTimeout(openingTimer);clearTimeout(slowTimer);
  if(opening.hidden || leaving)return;
  opening.querySelector('.status').textContent='Could not open the reader yet.';
  const retry=document.createElement('button');
  retry.className='btn small';
  retry.textContent='Retry';
  retry.onclick=()=>location.reload();
  opening.querySelector('button')?.remove();
  opening.append(retry);
}
openingTimer=setTimeout(()=>{opening.querySelector('.status').textContent='Opening chapter…'},700);
slowTimer=setTimeout(unavailable,15000);
const progressTime=p=>Number(p?.updatedAt)||0;
function save(){
  const p = window.readerPosition?.snapshot(!features);
  if (!ready || !dirty || !p) return;
  dirty=false;
  const key=JSON.stringify(p);
  if (key===last) return;
  const owner=account;
  last=key;
  db.update(ref, {['chapters/'+chapter]:{...p,url:location.pathname,...(features?{kind:'audio'}:{})},latest:chapter}).then(()=>{
    if(owner===account)status.textContent='Progress saved.';
  }).catch(()=>{
    if(owner===account){last=null;dirty=true;status.textContent='Sync failed. Check your connection or Firebase permissions.'}
  });
}
// Silent reading has its own position so scrolling never moves a bookmark.
let manualUntil = 0, viewPending = false, viewTimer, pendingBookmark=false, interacted=false;
function manualScroll() {
  if (!document.body.classList.contains('auth-required') && !document.body.classList.contains('notes-open')) {
    interacted=true;
    manualUntil=Date.now()+1500;
  }
}
window.addEventListener('wheel',manualScroll,{passive:true});
window.addEventListener('touchmove',manualScroll,{passive:true});
window.addEventListener('keydown',e=>{
  if (['ArrowDown','ArrowUp','PageDown','PageUp','Home','End',' '].includes(e.key)) manualScroll();
});
window.addEventListener('pointerdown',e=>{if (e.clientX >= document.documentElement.clientWidth) manualScroll()});
window.addEventListener('scroll',()=>{
  if (Date.now()>manualUntil || window.readerPosition?.narrating()) return;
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
document.addEventListener('reader-progress-changed',saveBookmark);
function saveBookmark(){
  if(review || document.body.classList.contains('auth-required'))return;
  interacted=true;
  if(!ready){pendingBookmark=true;return}
  pendingBookmark=false;
  viewPending=false;
  if(!features){dirty=true;save();return}
  const pos=window.readerPosition.bookmark(),owner=account;
  if(pos)db.set(db.child(ref,'bookmarks/'+chapter),{...pos,updatedAt:db.serverTimestamp()})
    .catch(()=>{if(owner===account)status.textContent='Bookmark saved on this device only.'});
}
resume.onclick=()=>{
  if(!ready)return;
  if(window.readerPosition.bookmark())el('restore').click();
  else if(otherPlace)location.assign(otherPlace.url);
  else if(saved)window.readerPosition.restore(saved);
};
function showSaved(state){
  otherPlace=null;
  const newest=Object.entries(state?.bookmarks||{}).filter(([,p])=>p).sort((a,b)=>progressTime(b[1])-progressTime(a[1]))[0];
  const number=newest?.[0]||String(state?.latest||chapter);
  if(number!==chapter && (newest||state?.chapters?.[number])){
    const link=Array.from(el('bookRoutes').content.querySelectorAll('a')).find(a=>a.dataset.number===number);
    if(link)otherPlace={url:link.getAttribute('href')+(newest?'#bookmark':''),label:(newest?'Bookmark':'Resume')+' · Ch. '+number};
  }
  const bookmark=window.readerPosition.bookmark();
  resume.hidden=!bookmark&&!saved&&!otherPlace;
  resume.textContent=bookmark?'Go to bookmark':otherPlace?otherPlace.label:saved?.kind==='audio'?'Resume audio':'Go to saved place';
}
login.disabled=true;
const nameForm=el('usernameLogin'),nameInput=el('usernameInput'),nameStatus=el('usernameStatus');
function loginError(code){
  if(code==='invalid-username')return 'Use 2 to 24 letters, numbers, dashes or underscores.';
  if(['auth/operation-not-allowed','auth/admin-restricted-operation','auth/configuration-not-found'].includes(code))
    return 'Username login is not switched on yet. Please use Google for now.';
  if(code==='auth/network-request-failed')return 'No connection. Please try again.';
  if(code==='auth/too-many-requests')return 'Too many tries. Please wait a little and try again.';
  return 'Could not log in. Please try again.';
}
open().then(api=>{
  const {auth,db:database,authSDK}=api;
  db=database;
  login.onclick=async()=>{
    try{
      if(auth.currentUser){
        if(isGuest(auth.currentUser) && !confirm('Sign out? You cannot get back to this saved place or these notes. To keep them, press Cancel, then Add Google.'))return;
        saveView();save();await authSDK.signOut(auth)}
      else await authSDK.signInWithPopup(auth,new authSDK.GoogleAuthProvider());
    }catch(e){status.textContent='Google sign-in could not finish ('+e.code+').'}
  };
  el('googleGate').onclick=login.onclick;
  link.onclick=async()=>{
    const user=auth.currentUser;
    if(!isGuest(user))return;
    saveView();save();
    link.disabled=true;
    try{
      if(await addGoogle(api) && auth.currentUser===user){link.hidden=true;status.textContent='Google added. Your notes and place are kept.'}
    }catch(e){if(!['auth/popup-closed-by-user','auth/cancelled-popup-request'].includes(e.code))status.textContent='Could not add Google. Please try again.'}
    finally{link.disabled=false}
  };
  nameForm.onsubmit=async event=>{
    event.preventDefault();
    if(auth.currentUser)return;
    const submit=nameForm.querySelector('button');
    submit.disabled=true;
    nameStatus.textContent='Logging in…';
    try{await signInWithUsername(api,nameInput.value);nameStatus.textContent=''}
    catch(e){nameStatus.textContent=loginError(e.code);nameInput.focus()}
    finally{submit.disabled=false}
  };
  let generation=0,studioUser=null;
  api.onAccess(async access=>{
    const {user,admin,checking}=access;
    if(checking && user && user===account)return;
    if(!checking && account && user===account && features===access.features && admin===root.hasAttribute('data-admin'))return;
    const id=++generation;
    stopActivity();stopKey();stopProgressWatch();
    otherPlace=null;
    stopKey=stopActivity=stopProgressWatch=()=>{};
    account=null;ready=dirty=false;last=saved=ref=null;

    resume.hidden=true;
    delete root.dataset.analyticsEnabled;
    root.toggleAttribute('data-admin',admin);
    el('reviewStatus').hidden=true;
    // A restored Google or username session is enough for ordinary chapters.
    // Analytics and review links still wait for their database permissions.
    const allowed=isReader(user) && (!review || admin);
    const nextUser=allowed?user:null;
    if(studioUser!==nextUser){
      studioUser=nextUser;
      clearTimeout(viewTimer);
      pendingBookmark=viewPending=interacted=false;manualUntil=0;
      window.readerPosition.account(studioUser?.uid||null);
      loadNotes(api,studioUser);
    }
    if(leaving || (checking && !allowed)){
      readingState('opening');
      status.textContent='';
      return;
    }
    readingState(allowed?'reading':user?'restricted':'guest',user);
    status.textContent=!allowed&&user?'This account does not have access.':'';
    if(!allowed || checking)return;
    account=user;
    features=access.features;
    if(features)root.dataset.analyticsEnabled='1';
    if(review){reviewPassage(user);return}
    if(features&&!admin)content.then(()=>import('./reader-activity.js?v=1')).then(module=>{
      if(id===generation)stopActivity=module.track(api,user);
    }).catch(()=>{ /* Progress and notes still work when measurements are unavailable. */ });
    status.textContent='Loading saved progress…';
    await linesReady;
    if(id!==generation)return;
    stopKey=api.onProgressKey(user,key=>{
      stopProgressWatch();
      ready=false;
      const target=ref=db.ref(db.getDatabase(auth.app),'readerProgress/'+key+'/'+book);
      const current=()=>id===generation && target===ref && auth.currentUser===user;
      stopProgressWatch=db.onValue(target,snapshot=>{
        if(!current())return;
        const state=snapshot.val();
        const remote=state?.chapters?.[chapter];
        const bookmark=state?.bookmarks?.[chapter];
        const studio=window.readerPosition;
        const local=studio.snapshot(!features);
        if(!pendingBookmark && bookmark && progressTime(bookmark)>=progressTime(studio.bookmark()))studio.setBookmark(bookmark);
        const newer=progressTime(local)>progressTime(remote);
        saved=newer?local:remote;
        if(remote && !pendingBookmark && !newer && (!ready||progressTime(remote)>progressTime(local)) && !studio.narrating()){
          studio.restore(remote,!ready && !interacted && String(state.latest)===chapter);
        }
        showSaved(state);
        if(!ready && location.hash==='#bookmark' && studio.bookmark())el('restore').click();
        if(!ready){
          ready=true;
          status.textContent='Progress sync is on.';
          if(pendingBookmark)saveBookmark();
          if(viewPending)saveView();
          if(newer){dirty=true;save()}
        }
      },()=>{if(current()){ready=false;status.textContent='Could not sync saved progress.'}});
    });
  });
}).catch(unavailable);
