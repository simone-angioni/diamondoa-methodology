// Entry point: loads the data, asks who is reviewing, routes between the list and
// journal pages, and wires the global listeners (unsaved-changes guard, ⌘S / Ctrl+S).

import { loadJournals, reviewer, setReviewer } from "./store.js";
import { initHeader, updateProgress, askReviewer } from "./header.js";
import { renderList } from "./list-view.js";
import { renderJournal, save, hasUnsavedChanges, clearUnsavedChanges } from "./journal-view.js";
import { $, esc } from "./utils.js";

const journalId = () => location.hash.match(/^#\/j\/(.+)$/)?.[1];

function route() {
  updateProgress();
  const id = journalId();
  if (id) renderJournal(decodeURIComponent(id)); else renderList();
  window.scrollTo(0, 0);
}

const canLeave = () => !hasUnsavedChanges() || confirm("You have unsaved changes. Discard them?");

window.addEventListener("hashchange", e => {
  if (hasUnsavedChanges() && !confirm("You have unsaved changes. Leave this page anyway?")) {
    history.replaceState(null, "", e.oldURL.slice(e.oldURL.indexOf("#")));
    return;
  }
  clearUnsavedChanges();
  route();
});

window.addEventListener("beforeunload", e => {
  if (hasUnsavedChanges()) { e.preventDefault(); e.returnValue = ""; }
});

document.addEventListener("keydown", e => {
  if ((e.metaKey || e.ctrlKey) && e.key === "s" && journalId()) { e.preventDefault(); save(); }
});

initHeader({ canLeave, onChange: () => { clearUnsavedChanges(); route(); } });

async function start() {
  await loadJournals();
  if (!reviewer) setReviewer(await askReviewer({ required: true }));
  route();
}

start().catch(err => {
  $("app").innerHTML = `<div class="empty">Could not load the journal data: ${esc(err.message)}</div>`;
});
