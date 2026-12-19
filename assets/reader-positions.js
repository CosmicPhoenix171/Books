const chapter = document.getElementById('chapter');
const panel = document.getElementById('readerPositions');
const results = document.getElementById('positionList');
const {book,chapter:number} = chapter.dataset;

// Firebase keys exclude periods and a few other characters. Keep the original
// spelling in the value and use the UID under each label to handle duplicates.
function directoryKey(name) {
  return name.replace(/[%.,#$\[\]\/]/g, c => c === '.' ? ',' : '%' + c.charCodeAt(0).toString(16).toUpperCase());
}
export async function registerReader({auth,db},user) {
  const {claims} = await user.getIdTokenResult();
  if (auth.currentUser !== user || !claims.email_verified || claims.firebase?.sign_in_provider !== 'google.com') return;
  const handle = claims.email?.split('@')[0];
  if (!handle) return;
  await db.update(db.ref(db.getDatabase(auth.app)),{
    ['readerProgress/'+user.uid+'/handle']:handle,
    ['readersByName/'+directoryKey(handle)+'/'+user.uid]:handle
  });
}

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
    const readers = Object.entries(snapshot.val() || {});
    const labels = new Map();
    const counts = new Map();
    const rows = [];
    for (const [,reader] of readers) {
      if (reader.handle) counts.set(reader.handle,(counts.get(reader.handle) || 0)+1);
    }
    for (const [uid,reader] of readers) {
      const {handle} = reader;
      const label = !handle ? 'Reader · '+uid.slice(-6)
        : counts.get(handle)>1 ? handle+' · '+uid.slice(-6) : handle;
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
  },() => { if (active) clearReaders() });
  return () => { active = false; stop(); clearReaders() };
}
function clearReaders() {
  panel.hidden = true;
  panel.open = false;
  results.replaceChildren();
  document.getElementById('positionStatus').textContent = '';
}
