import {moveProgress,migrateKnown} from './progress-storage.js?v=1';
const sdk = 'https://www.gstatic.com/firebasejs/11.10.0/';
const config = {
  apiKey: 'AIzaSyCHzlVoWG1WqTb1llACxqcBEmMfHtUehY0',
  authDomain: 'blackwell-45fb8.firebaseapp.com',
  databaseURL: 'https://blackwell-45fb8-default-rtdb.firebaseio.com',
  projectId: 'blackwell-45fb8',
  appId: '1:863206331351:web:c7efc55bc179a1b97a7192'
};
let connection;
// A username login is a Firebase guest account kept in this browser. Its
// notes, progress and activity use the same records as a Google reader.
const NAME=/^[A-Za-z0-9_-]{2,24}$/;
let chosenName='';
export const isGuest=user=>!!user?.isAnonymous;
export const isReader=user=>isGuest(user) || !!user?.providerData.some(p=>p.providerId==='google.com');
// Adding Google keeps the same account ID, so nothing has to be moved.
export async function addGoogle({auth,authSDK}) {
  const provider=new authSDK.GoogleAuthProvider();
  try {
    await authSDK.linkWithPopup(auth.currentUser,provider);
    return true;
  } catch (error) {
    if (error.code!=='auth/credential-already-in-use') throw error;
    const credential=authSDK.GoogleAuthProvider.credentialFromError(error);
    if (!credential || !confirm('This Google account already has its own saved place and notes. Switch to it? The notes and place from this username will not come with you.')) return false;
    await authSDK.signInWithCredential(auth,credential);
    return true;
  }
}
export async function signInWithUsername({auth,authSDK},value) {
  const name=value.trim();
  if (!NAME.test(name)) throw Object.assign(new Error('Invalid username'),{code:'invalid-username'});
  chosenName=name; // Available before Firebase announces the new session.
  const {user}=await authSDK.signInAnonymously(auth);
  try {await authSDK.updateProfile(user,{displayName:name})} catch { /* The saved record also keeps the name. */ }
}
async function connect() {
  const [appSDK,db,authSDK] = await Promise.all(['firebase-app.js','firebase-database.js','firebase-auth.js'].map(name => import(sdk + name)));
  const app = appSDK.initializeApp(config,'book-notes');
  const api = {db,auth:authSDK.getAuth(app),authSDK};
  // The reports page must never migrate or write reader records.
  if (!document.getElementById('reportsGate')) watchAccount(api);
  watchAccess(api);
  return api;
}
export function openAccount() {
  connection ||= connect().catch(error => {connection = null; throw error});
  return connection;
}

function warning(id,visible) {
  const node = document.getElementById(id);
  if (node) node.hidden = !visible;
}

// Both public pages and chapters receive restored sessions. Chapter code
// subscribes to the resolved path without resetting the user's login.
function watchAccount(api) {
  const {auth,authSDK,db}=api;
  const root=db.ref(db.getDatabase(auth.app));
  const listeners=new Set();
  let session;
  api.onProgressKey=(user,fn)=>{
    const accept=s=>{if(s?.user===user && s.key)fn(s.key)};
    listeners.add(accept);
    accept(session);
    return ()=>listeners.delete(accept);
  };
  const current=s=>session===s && auth.currentUser===s.user;
  function use(s,key) {
    if (!current(s) || s.key===key) return;
    s.key=key;
    for(const notify of listeners)notify(s);
  }
  function retry(s) {
    if (!current(s)) return;
    clearTimeout(s.timer);
    s.timer=setTimeout(()=>sync(s),s.delay);
    s.delay=Math.min(s.delay*2,60000);
  }
  async function sync(s) {
    if(!current(s) || s.busy || s.done || !navigator.onLine)return;
    s.busy=true;
    clearTimeout(s.timer);
    const user=s.user;
    try {
      const token=await user.getIdTokenResult();
      const {claims}=token;
      const provider=token.signInProvider || claims.firebase?.sign_in_provider;
      const guest=provider==='anonymous';
      const handle=guest ? user.displayName || chosenName || 'Reader' : claims.email?.split('@')[0];
      if (!current(s) || !handle || !(guest || claims.email_verified && provider==='google.com'))return;
      // Before the new rules are published this path is inaccessible. Use
      // the existing reader until permission is available, then switch once.
      try {
        await db.get(db.child(root,'readerProgressKeys/'+user.uid));
      } catch {
        if (!current(s)) return;
        use(s,user.uid);
        // Capture a verified handle for the admin's later migration even if
        // this reader leaves before the new rules are published.
        if (!guest && !s.legacyAttempted) {
          s.legacyAttempted=true;
          try {await db.set(db.child(root,'readerProgress/'+user.uid+'/handle'),handle)} catch {}
        }
        retry(s);
        return;
      }
      if (!current(s)) return;
      if (!s.key || s.key===user.uid) {
        const key=await moveProgress(api,user,user.uid,handle);
        if (!current(s)) return;
        use(s,key);
        warning('identityStatus',false);
      }
      const admin=await db.get(db.child(root,'readerPermissions/admin')).then(()=>true,()=>false);
      if (!current(s)) return;
      if (admin && !document.getElementById('chapter')) await migrateKnown(api,user);
      if (!current(s)) return;
      warning('indexStatus',false);
      s.done=true;
    } catch {
      if (!current(s)) return;
      warning(s.key && s.key!==user.uid ? 'indexStatus' : 'identityStatus',true);
      retry(s);
    } finally {s.busy=false}
  }
  authSDK.onIdTokenChanged(auth,user=>{
    if (session?.user!==user) {
      clearTimeout(session?.timer);
      session=null;
      warning('identityStatus',false);
      warning('indexStatus',false);
    }
    if (!isReader(user)) return;
    session ||= {user,delay:3000};
    sync(session);
  });
  const resume=()=>{if (!document.hidden && session)sync(session)};
  window.addEventListener('online',resume);
  window.addEventListener('pageshow',resume);
  document.addEventListener('visibilitychange',resume);
}


function watchAccess(api) {
  const {db,auth,authSDK}=api;
  const root=db.ref(db.getDatabase(auth.app));
  const link=document.getElementById('adminAnalytics');
  const listeners=new Set();
  let state, epoch=0, cancel=()=>{};
  function notify(user,admin=false,features=false,checking=false) {
    state={user,admin,features,checking};
    if (admin && document.body.classList.contains('home-page')) {
      import('./reader-archive.js?v=1').then(module=>module.maintain(api,user))
        .catch(error=>console.warn(error.code||error.name,'Daily analytics maintenance will retry on the next library visit.'));
    }
    if (link) {
      link.hidden=!admin;
      link.style.display=admin?'':'none';
    }
    for (const fn of listeners) fn(state);
  }
  api.onAccess=fn=>{
    listeners.add(fn);
    if (state) fn(state);
    return ()=>listeners.delete(fn);
  };
  function check(user) {
    const id=++epoch;
    cancel();
    notify(user,false,false,!!user);
    if (!user) return;
    const current=()=>epoch===id && auth.currentUser===user;
    user.getIdTokenResult().then(async token=>{
      if (!current()) return;
      const provider=token.signInProvider || token.claims.firebase?.sign_in_provider;
      const guest=provider==='anonymous';
      if (!guest && (!token.claims.email_verified || provider!=='google.com'))
        return notify(user);
      // The rules accept this claim from the author's verified email only.
      // Every other rule then checks the saved account ID.
      if (!guest && document.getElementById('reportsGate')) {
        const claim=db.child(root,'readerAdmin');
        await db.get(claim).then(saved=>{if(saved.val()!==user.uid)throw 0}).catch(()=>db.set(claim,user.uid)).catch(()=>{});
        if (!current()) return;
      }
      // Each account has its own rule-gated probe, including on direct visits.
      const features=await db.get(db.child(root,'readerPermissions/features')).then(()=>true,()=>false);
      if (!current()) return;
      if (!features || guest) return notify(user,false,features);
      cancel=db.onValue(db.child(root,'readerPermissions/analytics/'+user.uid),
        ()=>{if(current())notify(user,true,true)},
        ()=>{if(current())notify(user,false,true)});
    }).catch(()=>{if(current())notify(user)});
  }
  authSDK.onIdTokenChanged(auth,check);
  window.addEventListener('online',()=>check(auth.currentUser));
  window.addEventListener('pagehide',()=>{epoch++;cancel();notify(null)});
  window.addEventListener('pageshow',e=>{if(e.persisted)check(auth.currentUser)});
}
