export const DAY=86400000;
const calendar=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Chicago'});
export const day=at=>calendar.format(at);
export const unique=(rows,key='uid')=>new Set(rows.map(e=>e[key])).size;
export function group(rows,key){
  const groups=new Map();
  for(const e of rows){
    const k=typeof key==='function'?key(e):e[key];
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(e);
  }
  return groups;
}
export function union(ranges){
  let total=0,right=-Infinity;
  for(const [a,b] of ranges.sort((a,b)=>a[0]-b[0])){
    total+=Math.max(0,b-Math.max(a,right));
    right=Math.max(right,b);
  }
  return total;
}
// Audio takes precedence when a second device shows text at the same time.
export function time(rows){
  let total=0,audio=0,active=0,returning=0;
  for(const data of group(rows.filter(e=>e.ms),'uid').values()){
    const span=e=>[e.at-e.ms,e.at];
    const ms=union(data.map(span));
    total+=ms;
    audio+=union(data.filter(e=>e.mode==='audio').map(span));
    if(ms>=30000){
      active++;
      if(new Set(data.map(e=>day(e.at))).size>1)returning++;
    }
  }
  return {total,text:total-audio,audio,active,returning};
}
export function coverage(rows,mode){
  const data=rows.filter(e=>e.mode===mode);
  let covered=0,possible=0,played=0,gaps=0;
  for(const list of group(data,e=>[e.uid,e.book,e.chapter,e.revision,e.total].join('/')).values()){
    const ranges=list.map(e=>[mode==='audio'?e.from:e.from-1,e.to]);
    const n=union(ranges);
    covered+=n;
    possible+=list[0].total;
    played+=ranges.reduce((sum,[a,b])=>sum+b-a,0);
    gaps+=ranges.reduce((right,range)=>Math.max(right,range[1]),0)-n;
  }
  return {covered,possible,repeat:played-covered,gaps:Math.max(0,gaps)};
}
export const reached=e=>e.ms>0 && (e.to===e.total || (e.mode==='audio' && e.to>=e.total-300 && e.total>300));
export function retention(rows,later,next,now){
  const starts=group(rows.filter(e=>e.ms>0),'uid');
  const following=group(later.filter(e=>e.ms>0),'uid');
  let continued=0,eligible=0,waiting=0;
  const stalled=[];
  if(next)for(const [uid,items] of starts){
    const first=items.reduce((a,b)=>a.at<=b.at?a:b);
    // A chapter published later gets a fresh window. Without a known
    // release date, leave that cohort pending instead of inferring a loss.
    const start=first.next?first.at:next.released;
    if(!start || start+7*DAY>now){waiting++;continue}
    eligible++;
    if(following.get(uid)?.some(e=>e.at>=start && e.at<=start+7*DAY))continued++;
    else stalled.push(uid);
  }
  return {started:starts.size,continued,eligible,waiting,stalled,
    ended:unique(rows.filter(reached)),finished:unique(rows.filter(e=>e.mode==='finished'))};
}
export function directory(progress,admin){
  const users=new Map();
  for(const [key,entry] of Object.entries(progress||{})){
    if(!entry)continue;
    const uid=entry.ownerUid||key;
    if(uid===admin || (users.has(uid)&&!entry.ownerUid))continue;
    const name=entry.handle?entry.handle+(key.match(/~\d+$/)?.[0]||''):'Reader · '+uid.slice(-6);
    users.set(uid,{uid,name,entry});
  }
  return users;
}
export function savedPlaces(entry,chapters){
  const places=[];
  for(const c of chapters){
    const state=entry?.[c.book];
    for(const [field,type] of [['reading','Text'],['bookmarks','Bookmark'],['chapters','Audio']]){
      const p=state?.[field]?.[c.chapter];
      if(p)places.push({...p,c,type:type==='Audio'&&!p.kind?'Saved place':type});
    }
  }
  return places.sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
}

// Older daily summaries have no account or chapter IDs. Only elapsed time
// can be added across those days without counting returning readers twice.
export function activityWindow(events,notes,archive,book,days,now){
  const lifetime=days==='all';
  const cutoff=lifetime?0:now-days*DAY;
  const matches=e=>(!book||e.book===book) && e.at>=cutoff;
  const history=[];
  let text=0,audio=0;
  if(lifetime){
    for(const date of Object.keys(archive).sort().reverse()){
      for(const [key,summary] of Object.entries(archive[date])){
        if(book && book!==key)continue;
        history.push({date,book:key,...summary});
        text+=summary.text;
        audio+=summary.audio;
      }
    }
  }
  // The archive may have advanced between the activity and summary reads.
  const rows=events.filter(e=>matches(e) && !(history.length && archive[day(e.at)]?.[e.book]));
  return {rows,feedback:notes.filter(matches),history,text,audio};
}
