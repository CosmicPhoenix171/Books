const chapter = document.getElementById('chapter');
const banner = document.getElementById('chapterUpdates');
const summary = document.getElementById('chapterUpdatesSummary');
const viewButton = document.getElementById('chapterUpdatesView');
const drawer = document.getElementById('chapterUpdateDrawer');
const closeButton = document.getElementById('closeChapterUpdate');
const list = document.getElementById('chapterChangeList');
const meta = document.getElementById('chapterUpdateMeta');
const highlight = document.getElementById('highlightChapterChanges');
const repository = chapter?.dataset.repository;
const sourcePath = chapter?.dataset.sourcePath;
const seenKey = repository && sourcePath ? `sv:chapter-update:${repository}:${sourcePath}` : '';
let currentUpdate;

function openDrawer() {
  drawer.classList.add('is-open');
  drawer.setAttribute('aria-hidden', 'false');
  document.body.classList.add('chapter-updates-open');
  closeButton.focus();
}

function closeDrawer() {
  drawer.classList.remove('is-open');
  drawer.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('chapter-updates-open');
  viewButton.focus();
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? 'Recently' : date.toLocaleString();
}

function changedLines(patch) {
  let oldLine = 0;
  let newLine = 0;
  let frontMatter = false;
  const changes = [];
  for (const line of patch.split('\n')) {
    const header = line.match(/^@@ -(\d+)/);
    const newHeader = line.match(/\+(\d+)/);
    if (header && newHeader) {
      oldLine = Number(header[1]);
      newLine = Number(newHeader[1]);
      continue;
    }
    if (line.startsWith('+++') || line.startsWith('---')) continue;
    const sourceLine = line.slice(1);
    if (sourceLine.trim() === '---') {
      frontMatter = !frontMatter;
      continue;
    }
    if (line.startsWith('+')) {
      if (!frontMatter) changes.push({line, label:`L${newLine}`, className:'chapter-change-added'});
      newLine++;
    } else if (line.startsWith('-')) {
      if (!frontMatter) changes.push({line, label:`L${oldLine}`, className:'chapter-change-removed'});
      oldLine++;
    } else if (line.startsWith(' ')) {
      oldLine++;
      newLine++;
    }
  }
  return changes;
}

function showChanges(update) {
  currentUpdate = update;
  const changes = changedLines(update.patch);
  list.replaceChildren(...(changes.length ? changes : [{line:'No manuscript prose changes were found in this update.',label:'',className:''}]).map(change => {
    const item = document.createElement('li');
    item.className = change.className;
    item.textContent = change.label ? `${change.label} ${change.line}` : change.line;
    return item;
  }));
  meta.textContent = `${update.message} · ${formatDate(update.date)} · ${changes.length} changed line${changes.length === 1 ? '' : 's'}`;
  summary.textContent = `${changes.length} line${changes.length === 1 ? '' : 's'} changed in this chapter`;
  banner.hidden = false;
  document.dispatchEvent(new CustomEvent('chapter-changes-loaded', {detail:{lines:changes.filter(change => change.className === 'chapter-change-added').map(change => change.line.slice(1))}}));
}

async function loadUpdate() {
  if (!repository || !sourcePath) return;
  try {
    const commitsResponse = await fetch(`https://api.github.com/repos/${repository}/commits?path=${encodeURIComponent(sourcePath)}&per_page=1`, {headers: {Accept: 'application/vnd.github+json'}});
    if (!commitsResponse.ok) throw new Error(`GitHub commits request failed (${commitsResponse.status})`);
    const [commit] = await commitsResponse.json();
    if (!commit?.sha) return;
    const commitResponse = await fetch(`https://api.github.com/repos/${repository}/commits/${commit.sha}`, {headers: {Accept: 'application/vnd.github+json'}});
    if (!commitResponse.ok) throw new Error(`GitHub commit request failed (${commitResponse.status})`);
    const details = await commitResponse.json();
    const file = details.files?.find(item => item.filename === sourcePath);
    // A chapter's first publication has no earlier text to compare.
    if (!file?.patch || file.status === 'added') return;
    showChanges({sha:commit.sha,patch:file.patch,message:details.commit?.message?.split('\n')[0] || 'Chapter updated',date:details.commit?.author?.date || details.commit?.committer?.date});
    let seen = '';
    try { seen = localStorage.getItem(seenKey) || ''; } catch {}
    if (seen === commit.sha) banner.hidden = true;
  } catch (error) {
    console.warn('Chapter update notification unavailable:', error);
  }
}

viewButton?.addEventListener('click', () => {
  if (!currentUpdate) return;
  try { localStorage.setItem(seenKey, currentUpdate.sha); } catch {}
  banner.hidden = true;
  openDrawer();
});
closeButton?.addEventListener('click', closeDrawer);
highlight?.addEventListener('change', () => {
  document.dispatchEvent(new CustomEvent('chapter-change-highlighting', {detail:{enabled:highlight.checked}}));
});
drawer?.addEventListener('click', event => { if (event.target === drawer) closeDrawer(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && drawer?.classList.contains('is-open')) closeDrawer(); });
loadUpdate();
