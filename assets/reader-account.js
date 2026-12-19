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
  watchAccount(api);
  return api;
}
export function openAccount() {
  connection ||= connect().catch(error => {connection = null; throw error});
  return connection;
}
// Firebase keys exclude periods and a few other characters. Keep the original
// spelling in the value and use the UID under each label to handle duplicates.
function directoryKey(name) {
  return name.replace(/[%.,#$\[\]\/]/g, c => c === '.' ? ',' : '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

function showWarning(id,visible) {
  const node = document.getElementById(id);
  if (node) node.hidden = !visible;
}

// Project only saved positions into the name-first admin view. The original
// UID paths remain authoritative, including when an older client is open.
function projection(reader) {
  const record = {handle:reader.handle};
  for (const [book,state] of Object.entries(reader)) {
    if (!state || book === 'handle' || typeof state !== 'object') continue;
    const data = {};
    if (typeof state.latest === 'string') data.latest = state.latest;
    for (const kind of ['chapters','reading']) {
      const entries = {};
      for (const [number,p] of Object.entries(state[kind] || {})) {
        if (!p || typeof p.index !== 'number') continue;
        const item = {index:p.index};
        for (const field of ['seconds','excerpt','updatedAt','url']) {
          if (['string','number'].includes(typeof p[field])) item[field] = p[field];
        }
        entries[number] = item;
      }
      if (Object.keys(entries).length) data[kind] = entries;
    }
    if (Object.keys(data).length) record[book] = data;
  }
  return record;
}

export function namedProgress({auth,db},user,statusId) {
  const root = db.ref(db.getDatabase(auth.app),'readerProgressByName');
  const saved = new Map();
  const pending = new Map();
  let active = true, busy = false, timer, delay = 3000;
  const current = () => active && auth.currentUser === user;
  function schedule(ms) {
    if (!current() || !pending.size || busy) return;
    clearTimeout(timer);
    timer = setTimeout(flush,ms);
  }
  async function flush() {
    if (!current() || busy || !pending.size || !navigator.onLine) return;
    busy = true;
    // Each account is independent. A simultaneous bookmark change should
    // only retry that reader's projection, never block the rest of the list.
    const batch = Array.from(pending.entries());
    await Promise.all(batch.map(async ([uid,item]) => {
      try {
        await db.set(db.child(root,directoryKey(item.record.handle)+'/'+uid),item.record);
        if (!current()) return;
        saved.set(uid,item.key);
        if (pending.get(uid) === item) pending.delete(uid);
      } catch { /* Retry after reconnect or a rules update. */ }
    }));
    busy = false;
    if (!current()) return;
    showWarning(statusId,pending.size > 0);
    schedule(delay);
    delay = pending.size ? Math.min(delay*2,60000) : 3000;
  }
  const resume = () => {if (!document.hidden) schedule(100)};
  window.addEventListener('online',resume);
  window.addEventListener('pageshow',resume);
  document.addEventListener('visibilitychange',resume);
  return {
    sync(readers) {
      if (!current()) return;
      const live = new Set();
      for (const [uid,reader] of readers) {
        if (!reader?.handle || typeof reader.handle !== 'string') continue;
        live.add(uid);
        const record = projection(reader);
        const key = JSON.stringify(record);
        if (pending.get(uid)?.key === key || (!pending.has(uid) && saved.get(uid) === key)) continue;
        pending.set(uid,{key,record});
      }
      for (const uid of pending.keys()) if (!live.has(uid)) pending.delete(uid);
      schedule(350);
    },
    stop() {
      active = false;
      clearTimeout(timer);
      pending.clear();
      saved.clear();
      window.removeEventListener('online',resume);
      window.removeEventListener('pageshow',resume);
      document.removeEventListener('visibilitychange',resume);
      showWarning(statusId,false);
    }
  };
}

function watchAccount(api) {
  const {auth,authSDK,db} = api;
  const root = db.ref(db.getDatabase(auth.app));
  let session;
  function reset() {
    if (!session) return;
    const old = session;
    session = null;
    clearTimeout(old.timer);
    old.stop?.();
    old.index.stop();
    showWarning('identityStatus',false);
  }
  function current(s) {
    return session === s && auth.currentUser === s.user;
  }
  function retry(s) {
    if (!current(s)) return;
    showWarning('identityStatus',true);
    clearTimeout(s.timer);
    s.timer = setTimeout(()=>sync(s),s.delay);
    s.delay = Math.min(s.delay*2,60000);
  }
  async function sync(s) {
    if (!current(s) || s.busy || !navigator.onLine) return;
    clearTimeout(s.timer);
    s.busy = true;
    try {
      const token = await s.user.getIdTokenResult();
      if (!current(s)) return;
      const {claims} = token;
      const provider = token.signInProvider || claims.firebase?.sign_in_provider;
      const handle = claims.email?.split('@')[0];
      if (!handle || !claims.email_verified || provider !== 'google.com') return;
      const uid = s.user.uid;
      const path = 'readerProgress/'+uid;
      if (s.handle !== handle) {
        await db.update(root,{
          [path+'/handle']:handle,
          ['readersByName/'+directoryKey(handle)+'/'+uid]:handle
        });
        if (!current(s)) return;
        s.handle = handle;
      }
      showWarning('identityStatus',false);
      s.delay = 3000;
      if (!s.stop) {
        s.stop = db.onValue(db.child(root,path),snapshot=>{
          if (!current(s)) return;
          const record = snapshot.val();
          if (record?.handle === s.handle) s.index.sync([[uid,record]]);
          else {s.handle = null;retry(s)}
        },()=>{
          if (!current(s)) return;
          s.stop = null;
          retry(s);
        });
      }
    } catch {retry(s)}
    finally {s.busy = false}
  }
  // The first token event also runs for restored sessions. Token refreshes
  // do not reset bookmarks, re-open notes or move the reading position.
  authSDK.onIdTokenChanged(auth,user=>{
    if (!user || user !== session?.user) reset();
    if (!user || !user.providerData.some(p=>p.providerId==='google.com')) return;
    session ||= {user,delay:3000,index:namedProgress(api,user,'nameIndexStatus')};
    sync(session);
  });
  const resume = () => {
    if (!document.hidden && session && (!session.handle || !session.stop)) sync(session);
  };
  window.addEventListener('online',resume);
  window.addEventListener('pageshow',resume);
  document.addEventListener('visibilitychange',resume);
}
