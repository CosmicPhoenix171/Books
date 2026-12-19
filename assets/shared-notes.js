import {watchReaders} from "./reader-positions.js?v=1";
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
let session;
let selected = null;
const normalize = text => text.trim().replace(/\s+/g,' ');
const count = document.getElementById('count');
function filter() {
  for (const row of list.children) {
    const key = row.dataset.noteExcerpt;
    row.hidden = selected !== null && key !== selected &&
      !(key && selected && (key.includes(selected) || selected.includes(key)));
  }
}
document.addEventListener('chapter-note-selected',event => {
  selected = event.detail?.showAll ? null : normalize(event.detail?.excerpt || '');
  filter();
});
function updateLabels() {
  for (const tag of list.querySelectorAll('[data-author]')) {
    const uid = tag.dataset.author;
    tag.textContent = uid === session.user.uid ? 'You' : session.labels.get(uid) || 'Reader · '+uid.slice(-6);
  }
}
function control(name,action) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn small';
  btn.textContent = name;
  btn.onclick = action;
  return btn;
}
function comment(note,ctx) {
  const box = document.createElement('div');
  box.className = 'comment';
  const author = document.createElement('strong');
  author.dataset.author = note.uid;
  const body = document.createElement('p');
  body.textContent = note.text;
  const actions = document.createElement('div');
  actions.className = 'note-actions';
  const target = ctx.db.child(ctx.ref,note.id);
  async function change(value) {
    if (session !== ctx || !ctx.ready || ctx.auth.currentUser !== ctx.user) return;
    try {
      if (value === null) await ctx.db.remove(target);
      else await ctx.db.update(target,{text:value});
      if (session === ctx) status.textContent = value === null ? 'Note deleted.' : 'Note updated.';
    } catch {
      if (session === ctx) status.textContent = 'Could not change this note. Please try again.';
    }
  }
  const edit = control('Edit',() => {
    const input = document.createElement('textarea');
    input.maxLength = 2000;
    input.value = note.text;
    input.setAttribute('aria-label','Edit note');
    body.replaceWith(input);
    const cancel = () => {input.replaceWith(body);actions.replaceChildren(edit,del)};
    actions.replaceChildren(control('Save',() => {
      const text = input.value.trim();
      if (!text) {input.focus({preventScroll:true});return}
      if (text === note.text) cancel();
      else change(text);
    }),control('Cancel',cancel));
    input.focus({preventScroll:true});
  });
  const del = control('Delete',() => {if (confirm('Delete this note?')) change(null)});
  actions.append(edit,del);
  box.append(author,body,actions);
  return box;
}
function render(notes) {
  const groups = new Map();
  for (const note of notes) {
    const key = normalize(note.excerpt);
    if (!groups.has(key)) {
      const row = document.createElement('div');
      row.className = 'note note-group';
      row.dataset.noteExcerpt = key;
      if (key) {
        const quote = document.createElement('blockquote');
        quote.textContent = note.excerpt;
        row.append(quote);
      }
      groups.set(key,row);
    }
    groups.get(key).append(comment(note,session));
  }
  list.replaceChildren(...groups.values());
  updateLabels();
  filter();
  count.textContent = notes.length + (notes.length === 1 ? ' note' : ' notes');
  document.dispatchEvent(new CustomEvent('chapter-notes-loaded',{detail:notes}));
}
function reset() {
  session?.stopNotes?.();
  session?.stopReaders?.();
  session = null;
  retry.onclick = null;
  button.disabled = true;
  retry.hidden = true;
  render([]);
}
export async function loadNotes(api,user) {
  if (user !== session?.user) {
    draft.value = '';
    selected = null;
  }
  reset();
  if (!user) {status.textContent = 'Sign in to view notes.';return}
  const ctx = session = {...api,user,labels:new Map(),ready:false};
  const {db,auth,ref} = api;
  const current = () => session === ctx && auth.currentUser === user;
  const failed = () => {
    if (!current()) return;
    ctx.ready = false;
    button.disabled = true;
    render([]);
    status.textContent = 'Unable to load notes. Check your connection and try again.';
    retry.hidden = false;
  };
  status.textContent = 'Loading notes…';
  retry.onclick = () => {if (current()) loadNotes(api,user)};
  try {
    // Only the verified admin may read this path, even when the path is empty.
    const role = db.ref(db.getDatabase(auth.app),'readerPermissions/admin');
    const admin = await db.get(role).then(()=>true,()=>false);
    if (!current()) return;
    if (admin) ctx.stopReaders = watchReaders(api,user,labels => {
      if (current()) {ctx.labels = labels; updateLabels()}
    });
    const source = admin ? ref : db.query(ref,db.orderByChild('uid'),db.equalTo(user.uid));
    ctx.stopNotes = db.onValue(source,snapshot => {
      if (!current()) return;
      const notes = [];
      snapshot.forEach(child => {
        const note = child.val();
        if (typeof note?.text !== 'string' || typeof note.uid !== 'string' || (!admin && note.uid !== user.uid)) return;
        notes.push({id:child.key,uid:note.uid,text:note.text,excerpt:note.excerpt || '',created:note.created});
      });
      render(notes.sort((a,b)=>b.created-a.created));
      ctx.ready = true;
      button.disabled = !!ctx.posting;
      status.textContent = notes.length ? (admin ? 'All chapter notes · Admin' : 'Your chapter notes') : 'No notes yet.';
    },failed);
  } catch {failed()}
}
button.onclick = async () => {
  const ctx = session;
  if (!ctx?.ready || ctx.posting || ctx.auth.currentUser !== ctx.user) return;
  const text = draft.value.trim();
  const excerpt = chapter.querySelector('.active-note') ? document.getElementById('chosen').textContent.trim() : '';
  if (!text || text.length > 2000 || excerpt.length > 4000) {
    status.textContent = 'Enter a note of up to 2,000 characters and select up to 4,000 characters of text.';
    return;
  }
  selected = normalize(excerpt);
  button.disabled = ctx.posting = true;
  try {
    await ctx.db.push(ctx.ref,{uid:ctx.user.uid,text,excerpt,created:ctx.db.serverTimestamp()});
    if (session !== ctx) return;
    if (draft.value.trim() === text) draft.value = '';
    status.textContent = 'Note saved.';
  } catch {
    if (session === ctx) status.textContent = 'Could not save your note. Your draft is still here.';
  } finally {
    ctx.posting = false;
    if (session === ctx) button.disabled = !ctx.ready;
  }
};
