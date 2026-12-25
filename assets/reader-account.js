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
      const handle=claims.email?.split('@')[0];
      if (!current(s) || !handle || !claims.email_verified || provider!=='google.com')return;
      // Before the new rules are published this path is inaccessible. Use
      // the existing reader until permission is available, then switch once.
      try {
        await db.get(db.child(root,'readerProgressKeys/'+user.uid));
      } catch {
        if (!current(s)) return;
        use(s,user.uid);
        // Capture a verified handle for the admin's later migration even if
        // this reader leaves before the new rules are published.
        if (!s.legacyAttempted) {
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
    if (!user?.providerData.some(p=>p.providerId==='google.com')) return;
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
      if (!token.claims.email_verified || (token.signInProvider || token.claims.firebase?.sign_in_provider)!=='google.com')
        return notify(user);
      // Each account has its own rule-gated probe, including on direct visits.
      const features=await db.get(db.child(root,'readerPermissions/features')).then(()=>true,()=>false);
      if (!current()) return;
      if (!features) return notify(user);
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
