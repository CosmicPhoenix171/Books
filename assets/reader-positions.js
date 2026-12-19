const chapter = document.getElementById('chapter');
const panel = document.getElementById('readerPositions');
const results = document.getElementById('positionList');
const {book,chapter:number} = chapter.dataset;

function element(tag,text) {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
}
function goToPassage(position) {
  const lines = Array.from(chapter.querySelectorAll('.sentence'));
  const matches = line => line?.textContent.trim().slice(0,1500) === position.excerpt;
  let target = lines[position.index];
  if (!matches(target)) {
    const candidates = lines.filter(matches);
    if (candidates.length !== 1) {
      document.getElementById('positionStatus').textContent = 'This passage has changed or appears more than once.';
      return;
    }
    target = candidates[0];
  }
  document.getElementById('positionStatus').textContent = '';
  target.focus({preventScroll:true});
  target.scrollIntoView({block:'center'});
}
function renderPositions(rows) {
  results.replaceChildren();
  document.getElementById('positionStatus').textContent = rows.length ? '' : 'No recorded positions in this chapter yet.';
  for (const {label,position} of rows) {
    const row = document.createElement('li');
    const date = new Date(position.updatedAt);
    const time = position.updatedAt && Number.isFinite(+date) ? date.toLocaleString() : 'Time unavailable';
    row.append(element('strong',label),element('small','Passage '+(position.index+1)+' · '+time));
    if (position.excerpt) {
      row.append(element('p',position.excerpt));
      const jump = element('button','Go to passage');
      jump.type = 'button';
      jump.className = 'btn small';
      jump.onclick = () => goToPassage(position);
      row.append(jump);
    }
    results.append(row);
  }
}
export function watchReaders({auth,db},user,onLabels) {
  let active = true;
  let previous = '';
  const stop = db.onValue(db.ref(db.getDatabase(auth.app),'readerProgress'),snapshot => {
    if (!active || auth.currentUser !== user) return;
    const readers = new Map();
    snapshot.forEach(child=>{
      const entry=child.val();
      const uid=entry.ownerUid || child.key;
      if (!readers.has(uid) || entry.ownerUid) readers.set(uid,{...entry,key:child.key});
    });
    const labels = new Map();
    const counts = new Map();
    const missing=Array.from(readers.values()).filter(reader=>!reader.handle).length;
    const waiting=document.getElementById('missingHandles');
    waiting.hidden=!missing;
    waiting.textContent=missing ? (missing===1 ? '1 account still needs' : missing+' accounts still need')+' a username. These records move when the readers next visit while signed in.' : '';
    const rows = [];
    for (const [,reader] of readers) {
      if (reader.handle) counts.set(reader.handle,(counts.get(reader.handle) || 0)+1);
    }
    for (const [uid,reader] of readers) {
      const {handle} = reader;
      const label = !handle ? 'Reader · '+uid.slice(-6)
        : counts.get(handle)>1 && reader.ownerUid ? reader.key.replaceAll(',', '.') : handle;
      labels.set(uid,label);
      const state = reader[book];
      const saved = state?.chapters?.[number];
      const viewed = state?.reading?.[number];
      const position = viewed && (!saved || viewed.updatedAt >= (saved.updatedAt || 0)) ? viewed : saved;
      if (position) rows.push({label,position});
    }
    onLabels(labels);
    rows.sort((a,b)=>(b.position.updatedAt||0)-(a.position.updatedAt||0));
    const current = JSON.stringify(rows);
    if (previous !== current) renderPositions(rows);
    previous = current;
    panel.hidden = false;
  },() => { if (active) {clearReaders()} });
  return () => { active = false;  stop(); clearReaders() };
}
function clearReaders() {
  panel.hidden = true;
  panel.open = false;
  results.replaceChildren();
  document.getElementById('missingHandles').textContent = '';
  document.getElementById('positionStatus').textContent = '';
}
