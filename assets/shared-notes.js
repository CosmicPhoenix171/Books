import {openAccount,readerId,identify} from './reader-account.js?v=5';
const chapter = document.getElementById('chapter');
const button = document.getElementById('publishNote');
const draft = document.getElementById('noteText');
const status = document.getElementById('publicStatus');
const list = document.getElementById('publicNotes');
const path = 'bookReaderNotes/' + chapter.dataset.book + '/' + chapter.dataset.chapter;
export async function open() {
  const api = await openAccount();
  const {db,auth} = api;
  return {...api,ref:db.ref(db.getDatabase(auth.app),path)};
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
    tag.textContent = uid === session.id ? 'You' : session.labels.get(uid) || 'Reader · '+uid.slice(-6);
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
  const ctx = session = {...api,user,id:readerId(user),labels:new Map(),ready:false};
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
    await identify(api,user);
    if (!current()) return;
    // Only the verified admin may read this path, even when the path is empty.
    const role = db.ref(db.getDatabase(auth.app),'readerPermissions/admin');
    const admin = await db.get(role).then(()=>true,()=>false);
    if (!current()) return;
    // Resolve only the people who actually commented in this chapter.
    async function label(uid) {
      if (!admin || uid===ctx.id || ctx.labels.has(uid) || !/^[\w-]+$/.test(uid)) return;
      ctx.labels.set(uid,'Reader · '+uid.slice(-6));
      try {
        const root=db.ref(db.getDatabase(auth.app));
        const key=(await db.get(db.child(root,'readerProgressKeys/'+uid))).val();
        if (!current()) return;
        const handle=(await db.get(db.child(root,'readerProgress/'+(key||uid)+'/handle'))).val();
        if (current() && handle) {ctx.labels.set(uid,handle+(key?.match(/~\d+$/)?.[0]||''));updateLabels()}
      } catch { /* Keep the short account label if the handle is unavailable. */ }
    }
    const source = admin ? ref : db.query(ref,db.orderByChild('uid'),db.equalTo(ctx.id));
    ctx.stopNotes = db.onValue(source,snapshot => {
      if (!current()) return;
      const notes = [];
      snapshot.forEach(child => {
        const note = child.val();
        if (typeof note?.text !== 'string' || typeof note.uid !== 'string' || (!admin && note.uid !== ctx.id)) return;
        notes.push({id:child.key,uid:note.uid,text:note.text,excerpt:note.excerpt || '',created:note.created});
      });
      for (const note of notes) label(note.uid);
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
    const note={uid:ctx.id,text,excerpt,created:ctx.db.serverTimestamp()};
    if (chapter.dataset.analyticsEnabled && chapter.dataset.contentId) {
      note.revision=chapter.dataset.contentId;
      const line=chapter.querySelector('.active-note');
      if (line && excerpt) note.passage=Number(line.dataset.i);
    }
    await ctx.db.push(ctx.ref,note);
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
