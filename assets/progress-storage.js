// The display handle is also the Firebase key. Reserve ~ for duplicate names.
function encode(handle) {
  return handle.replace(/[%.,#$\[\]\/]/g,c => c === '.' ? ',' : '%'+c.charCodeAt(0).toString(16).toUpperCase());
}
function containsCopy(source,target) {
  if (source === null || typeof source !== 'object') return source === target;
  return target != null && Object.entries(source).every(([field,value]) =>
    value === null || containsCopy(value,target[field]));
}
function ensureCurrent(auth,user) {
  if (auth.currentUser !== user) throw new Error('Account changed');
}
export async function moveProgress({auth,db},user,uid,handle) {
  const root = db.ref(db.getDatabase(auth.app));
  const read = async path => (await db.get(db.child(root,path))).val();
  const pointer = 'readerProgressKeys/'+uid;
  const source = 'readerProgress/'+uid;
  const prefix = encode(handle).replaceAll('~','%7E');
  let key = await read(pointer);
  ensureCurrent(auth,user);
  const legacy = await read(source);
  if (legacy?.ownerUid) {
    if (key) return key;
    throw new Error('Account key conflict');
  }
  if (!key) {
    // Legacy paths are read-only under the migration rules. Never replace a
    // claimed destination. Save the new record and its routing key together.
    const record = {...legacy,handle,ownerUid:uid};
    for (let i=1;i<=20 && !key;i++) {
      const candidate = i===1 ? prefix : prefix+'~'+i;
      if (candidate === uid) continue;
      ensureCurrent(auth,user);
      try {
        await db.update(root,{[pointer]:candidate,['readerProgress/'+candidate]:record});
        key = candidate;
      } catch (error) {
        if (!/permission.denied/i.test(error.code || error.message)) throw error;
        key = await read(pointer); // Another tab or the admin may have won.
        if (!key && i===20) throw error;
      }
    }
  }
  if (!key) throw new Error('No progress key');
  if (legacy) {
    // A restart can interrupt either phase. Only retire the old path after
    // Firebase accepted the copy and every original value is accounted for.
    const [before,after] = await Promise.all([read(source),read('readerProgress/'+key)]);
    if (before && !before.ownerUid && after?.ownerUid === uid && containsCopy(before,after)) {
      ensureCurrent(auth,user);
      const label = encode(after.handle);
      try {
        await db.update(root,{
          [source]:null,
          ['readerProgressByName/'+label+'/'+uid]:null,
          ['readersByName/'+label+'/'+uid]:null
        });
      } catch (error) {
        if (await read(source)) throw error;
      }
    } else if (before) {
      throw new Error('Progress copy could not be verified');
    }
  }
  return key;
}

// Only the admin can read the collection. Unidentified records stay intact
// until their owners return with a verified Google handle.
export async function migrateKnown(api,user) {
  const {auth,db}=api;
  const data=await db.get(db.ref(db.getDatabase(auth.app),'readerProgress'));
  const pending=[];
  data.forEach(child=>{
    const record=child.val();
    if (child.key!==user.uid && !record.ownerUid && typeof record.handle==='string' && record.handle) {
      pending.push([child.key,record.handle]);
    }
  });
  let failed=false;
  for (const [uid,handle] of pending) {
    ensureCurrent(auth,user);
    try {await moveProgress(api,user,uid,handle)} catch {failed=true}
  }
  if (failed) throw new Error('Some older records are waiting to migrate');
}
