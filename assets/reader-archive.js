import {DAY,day,time,group} from './analytics-model.js';

// Keep the last 90 days plus any partial Chicago day. Server timestamps
// prevent readers from inserting backdated activity into a closed day.
export async function archive(now,getExpired,commit){
  const cutoff=now-90*DAY;
  const last=day(cutoff);
  const events=await getExpired(cutoff);
  const complete=Object.entries(events||{}).filter(([,e])=>e.at<cutoff && day(e.at)<last);
  for(const [date,entries] of group(complete,([,e])=>day(e.at))){
    for(const [book,items] of group(entries,([,e])=>e.book)){
      const {text,audio,active}=time(items.map(([,e])=>e));
      const changes={['readerDaily/'+date+'/'+book]:{text,audio,active}};
      for(const [key] of items)changes['readerActivity/'+key]=null;
      // Each daily summary and retirement of its own events is one atomic
      // operation. Concurrent jobs cannot replace an existing daily total.
      await commit(changes);
    }
  }
}

export async function maintain({db,auth},user){
  const database=db.getDatabase(auth.app);
  const key='sv:archive:'+user.uid;
  const now=Date.now();
  try{if(localStorage.getItem(key)===day(now))return}catch{}
  if(user!==auth.currentUser)return;
  const offset=await new Promise(resolve=>db.onValue(db.ref(database,'.info/serverTimeOffset'),snap=>resolve(snap.val()||0),()=>resolve(0),{onlyOnce:true}));
  await archive(now+offset,async cutoff=>{
    const query=db.query(db.ref(database,'readerActivity'),db.orderByChild('at'),db.endBefore(cutoff));
    return (await db.get(query)).val();
  },changes=>{
    if(auth.currentUser!==user)throw new Error('Session changed');
    return db.update(db.ref(database),changes);
  });
  try{localStorage.setItem(key,day(now))}catch{}
}
