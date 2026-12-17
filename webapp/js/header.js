// Top bar: current reviewer, review progress, export / import of the
// reviewer's file, and export of the classifications merged with their values.

import {
  journals, reviewer, reviews, reviewerNames, sharedReviews, sharedStatus, setReviewer, normalizeName,
  exportReviewerFile, parseReviewFile, importEntries, mergedExport,
} from "./store.js";
import { isReviewed } from "./review.js";
import { $, esc, downloadJSON, localTimestamp } from "./utils.js";

export function updateProgress() {
  $("reviewer-name").textContent = reviewer || "—";
  const n = journals.filter(isReviewed).length;
  const pct = journals.length ? 100 * n / journals.length : 0;
  $("progress").innerHTML = `${n} / ${journals.length} reviewed <span class="bar"><i style="width:${pct}%"></i></span>`;
  updateSharedInfo();
}

// Summary of the reviewer files read from reviews/ (details in the tooltip).
function updateSharedInfo() {
  const me = (reviewer || "").toLowerCase();
  const others = Object.entries(sharedReviews).filter(([k]) => k !== me).map(([, w]) => w);
  const mine = sharedReviews[me];
  const lines = others.map(w => `${w.name}: ${Object.keys(w.reviews).length} journal(s) (${w.files.join(", ")})`);
  if (mine) lines.push(`Your own uploaded file (${mine.files.join(", ")}) is not shown as another reviewer's; use Import review to continue it here.`);
  if (sharedStatus.errors.length) lines.push("", "Could not read:", ...sharedStatus.errors);
  const el = $("shared-info");
  el.title = lines.join("\n") || "No reviewer files found in reviews/";
  el.innerHTML = `Other reviewers: <b>${others.length}</b>`
    + (sharedStatus.errors.length ? ` <span class="mismatch">⚠</span>` : "")
    + (mine && !Object.keys(reviews).length ? ` · <span class="mismatch">your uploaded review is not imported here</span>` : "");
}

// Asks for a reviewer name. With required, the dialog cannot be dismissed.
// Resolves to the chosen name, or null if dismissed.
export function askReviewer({ required = false } = {}) {
  const dlg = $("reviewer-dialog"), input = $("reviewer-input");
  $("reviewer-names").innerHTML = reviewerNames().map(n => `<option value="${esc(n)}">`).join("");
  $("reviewer-cancel").hidden = required;
  $("reviewer-cancel").onclick = () => dlg.close("cancel");
  input.value = "";
  return new Promise(resolve => {
    dlg.onclose = () => {
      const name = dlg.returnValue === "ok" ? normalizeName(input.value) : "";
      if (!name && required) return dlg.showModal();  // ask again
      resolve(name || null);
    };
    dlg.oncancel = e => { if (required) e.preventDefault(); };
    dlg.returnValue = "";
    dlg.showModal();
    input.focus();
  });
}

const slug = s => s.normalize("NFKD").replace(/[^\w-]+/g, "_").replace(/^_+|_+$/g, "") || "reviewer";
const today = () => localTimestamp().slice(0, 10);

// canLeave(): false if the reviewer has unsaved changes they want to keep.
// onChange(): redraws the page after the reviewer or their reviews changed.
export function initHeader({ canLeave, onChange }) {
  $("switch-reviewer").onclick = async () => {
    if (!canLeave()) return;
    const name = await askReviewer();
    if (name) { setReviewer(name); onChange(); }
  };

  $("export-review").onclick = () =>
    downloadJSON(exportReviewerFile(), `review_${slug(reviewer)}_${today()}.json`);

  $("export").onclick = () =>
    downloadJSON(mergedExport(), `diamond_reviewed_${slug(reviewer)}_${today()}.json`);

  $("import-review").onclick = () => { if (canLeave()) $("import-file").click(); };
  $("import-file").onchange = async e => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const { reviewer: owner, entries } = parseReviewFile(JSON.parse(await file.text()));
      if (!owner) {
        if (!confirm(`${file.name} has no reviewer name (old format).\nImport it as the review of "${reviewer}"?`)) return;
      } else if (owner.toLowerCase() !== reviewer.toLowerCase()) {
        if (!confirm(`${file.name} is the review of "${owner}", but the current reviewer is "${reviewer}".\nSwitch to "${owner}" and import it?`)) return;
        setReviewer(owner);
      }
      const s = importEntries(entries);
      alert([
        `Imported the review of "${reviewer}" from ${file.name}: ${s.total} journal(s).`,
        `• ${s.added} new`,
        s.updated && `• ${s.updated} already reviewed here, replaced by the file's newer version`,
        s.kept && `• ${s.kept} already reviewed here and kept (this browser's version is the same or newer)`,
        s.unknown && `• ${s.unknown} not in the current data, skipped`,
        s.mismatch && `• ${s.mismatch} skipped: a different journal is at that position in the current data`,
        s.ids.length && `\nThe journals in the file are marked "Imported" in the list.`,
      ].filter(Boolean).join("\n"));
    } catch (err) {
      alert(`Could not import ${file.name}: ${err.message}`);
    }
    onChange();
  };
}
