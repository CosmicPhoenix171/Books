const sdk = 'https://www.gstatic.com/firebasejs/11.10.0/';
const config = {
  apiKey: 'AIzaSyCHzlVoWG1WqTb1llACxqcBEmMfHtUehY0',
  authDomain: 'blackwell-45fb8.firebaseapp.com',
  databaseURL: 'https://blackwell-45fb8-default-rtdb.firebaseio.com',
  projectId: 'blackwell-45fb8',
  appId: '1:863206331351:web:c7efc55bc179a1b97a7192'
};
const chapter = document.getElementById('chapter');
const button = document.getElementById('publishNote');
const draft = document.getElementById('noteText');
const status = document.getElementById('publicStatus');
const list = document.getElementById('publicNotes');
const path = 'bookReaderNotes/' + chapter.dataset.book + '/' + chapter.dataset.chapter;
let connection;
let noteRows = [];
let selectedNoteKey = '__none__';
async function connect() {
  const [appSDK,db,authSDK] = await Promise.all(['firebase-app.js','firebase-database.js','firebase-auth.js'].map(name => import(sdk + name)));
  const app = appSDK.initializeApp(config,'book-notes');
  const ref = db.ref(db.getDatabase(app),path);
  return {ref,db,auth:authSDK.getAuth(app),authSDK};
}
export function open() {
  connection ||= connect().catch(error => {connection = null; throw error});
  return connection;
}
const retry = document.getElementById('retryNotes');
async function loadNotes() {
  retry.hidden = true;
  status.textContent = 'Loading public notes…';
  try {
    const {ref,db} = await open();
    const query = db.query(ref,db.orderByKey(),db.limitToLast(100));
    db.onValue(query, snapshot => {
      const notes = [];
      snapshot.forEach(child => {
        const note = child.val();
        if (typeof note?.text === 'string') notes.push({id:child.key,text:note.text,excerpt:note.excerpt || '',created:note.created});
      });
      notes.reverse();
      const groups = new Map();
      for (const note of notes) {
        const key = note.excerpt.trim().replace(/\s+/g, ' ') || '__general__';
        const group = groups.get(key);
        if (group) group.notes.push(note);
        else groups.set(key, {excerpt:note.excerpt,notes:[note]});
      }
      const rows = Array.from(groups.entries()).map(([key,group]) => {
        const row = document.createElement('div');
        row.className = 'note note-group';
        row.dataset.noteExcerpt = key;
        if (group.excerpt) {
          const quote = document.createElement('blockquote');
          quote.textContent = group.excerpt;
          row.append(quote);
        }
        if (group.notes.length > 1) {
          const details = document.createElement('details');
          details.className = 'note-thread';
          const summary = document.createElement('summary');
          summary.textContent = group.excerpt
            ? group.notes.length + (group.notes.length === 1 ? ' note' : ' notes') + ' on this passage'
            : group.notes.length + (group.notes.length === 1 ? ' general note' : ' general notes');
          details.append(summary);
          for (const note of group.notes) {
            const comment = document.createElement('p');
            comment.textContent = note.text;
            details.append(comment);
          }
          row.append(details);
        } else {
          const comment = document.createElement('p');
          comment.textContent = group.notes[0].text;
          row.append(comment);
        }
        return row;
      });
      list.replaceChildren(...rows);
      noteRows = rows;
      filterNotes(selectedNoteKey);
      document.getElementById('count').textContent = notes.length + (notes.length === 1 ? ' note' : ' notes');
      status.textContent = notes.length
        ? (selectedNoteKey === '__none__' ? 'Select a highlighted passage to view its notes.' : 'Showing the latest public notes.')
        : 'No public notes yet.';
      document.dispatchEvent(new CustomEvent('chapter-notes-loaded',{detail:notes}));
    }, loadFailed);
  } catch {loadFailed()}
}
function loadFailed() {
  status.textContent = 'Public notes could not be loaded.';
  retry.hidden = false;
}
function filterNotes(excerpt, showAll=false) {
  selectedNoteKey = showAll ? null : (excerpt || '__none__');
  for (const row of noteRows) row.hidden = selectedNoteKey !== null && row.dataset.noteExcerpt !== selectedNoteKey;
  if (noteRows.length) {
    status.textContent = selectedNoteKey === '__none__'
      ? 'Select a highlighted passage to view its notes.'
      : selectedNoteKey === null
        ? 'Showing the latest public notes.'
        : 'Showing notes for this passage.';
  }
}
document.addEventListener('chapter-note-selected', event => {
  const excerpt = event.detail?.excerpt;
  filterNotes(typeof excerpt === 'string' ? excerpt.trim().replace(/\s+/g, ' ') : undefined, event.detail?.showAll === true);
});
retry.onclick = loadNotes;
loadNotes();
button.onclick = async () => {
  const text = draft.value.trim();
  const selected = chapter.querySelector('.active-note');
  const excerpt = selected ? document.getElementById('chosen').textContent.trim() : '';
  if (!text || text.length > 2000 || excerpt.length > 4000) {
    status.textContent = 'Enter a note of up to 2,000 characters and select up to 4,000 characters of text.';
    return;
  }
  button.disabled = true;
  try {
    const {ref,db,auth,authSDK} = await open();
    await auth.authStateReady();
    const user = auth.currentUser || (await authSDK.signInAnonymously(auth)).user;
    await db.push(ref,{uid:user.uid,text,excerpt,created:db.serverTimestamp()});
    if (draft.value.trim() === text) draft.value = '';
    status.textContent = 'Published.';
  } catch {status.textContent = 'Publication failed. Your draft is still here.'}
  finally {button.disabled = false}
};
