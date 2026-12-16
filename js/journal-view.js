// Journal page: shows one classification and lets the reviewer override each
// criterion and the verdict, add feedback, and save.

import { CRITERIA, STATES, STATE_CLS, CRIT_LABEL, VERDICT_LABEL, EVIDENCE } from "./config.js";
import { journals, reviews, reviewer, saveReview } from "./store.js";
import { origCrit, effCrit, effDiamond, expectedVerdicts } from "./review.js";
import { filtered } from "./list-view.js";
import { updateProgress } from "./header.js";
import { $, esc, linkify, pill, journalHash } from "./utils.js";

let current = null;  // journal on screen
let draft = null;    // unsaved edits for it
let dirty = false;

export const hasUnsavedChanges = () => dirty;
export const clearUnsavedChanges = () => { dirty = false; };

export function renderJournal(id) {
  const app = $("app");
  current = journals.find(x => x._id === id) || null;
  if (!current) {
    draft = null;
    app.innerHTML = `<div class="empty">Journal not found. <a href="#/">Back to list</a></div>`;
    return;
  }
  const j = current, r = reviews[id] || {};
  draft = {
    criteria: Object.fromEntries(CRITERIA.map(c => [c, { result: effCrit(j, c), feedback: r.criteria?.[c]?.feedback || "" }])),
    diamond: effDiamond(j),
    diamond_feedback: r.diamond_feedback || "",
    reviewed: !!r.reviewed,
  };
  dirty = false;

  // Prev/next follow the current list filters, so you can walk through e.g. only "To review".
  const list = filtered();
  const seq = list.includes(j) ? list : journals;
  const pos = seq.indexOf(j), prev = seq[pos - 1], next = seq[pos + 1];

  app.innerHTML = `
    <div class="navrow">
      <a class="btn" href="#/">← All journals</a>
      <span class="spacer"></span>
      <span class="muted">${pos + 1} of ${seq.length}</span>
      <button class="btn" id="prev" ${prev ? "" : "disabled"}>‹ Prev</button>
      <button class="btn" id="next" ${next ? "" : "disabled"}>Next ›</button>
    </div>
    ${headerHTML(j, r)}
    <div id="crits"></div>
    <div class="verdict" id="verdict"></div>
    <div class="savebar">
      <label><input type="checkbox" id="reviewed" ${draft.reviewed ? "checked" : ""}> Mark as reviewed</label>
      <span class="status" id="status">${r.updated_at ? "Saved" : `Not reviewed yet by ${esc(reviewer)}`}</span>
      <button class="btn primary" id="save">Save <kbd>⌘S</kbd></button>
      <button class="btn" id="savenext" ${next ? "" : "disabled"}>Save & next ›</button>
    </div>`;

  renderCrits(); renderVerdict();
  $("prev").onclick = () => { location.hash = journalHash(prev._id); };
  $("next").onclick = () => { location.hash = journalHash(next._id); };
  $("reviewed").onchange = e => { draft.reviewed = e.target.checked; markDirty(); };
  $("save").onclick = save;
  $("savenext").onclick = () => {
    draft.reviewed = true; $("reviewed").checked = true;
    if (save()) location.hash = journalHash(next._id);
  };
}

function headerHTML(j, r) {
  const assessed = j["assessed-url"];
  const status = j.journal_status || "unknown";
  const statusCls = status === "active" ? "y" : status === "ceased" ? "n" : "w";
  const warnings = j.site_warnings || [];
  return `
    <div class="jhead">
      <h2>${esc(j.journame)}</h2>
      <div class="meta">
        <span>Input URL: ${linkify(j["jour-url"])}</span>
        ${assessed && assessed !== j["jour-url"] ? `<span>Assessed URL: ${linkify(assessed)}</span>` : ""}
      </div>
      <div class="meta">
        <span>Journal status ${pill(statusCls, esc(status))}</span>
        <span>ISSN <b>${esc(j.ISSN || "—")}</b></span>
        <span>eISSN <b>${esc(j.EISSN || "—")}</b></span>
        <span>ISSN-L <b>${esc(j["ISSN-L"] || "—")}</b></span>
        <span>ISSN Portal ${j.issn_portal_verified ? pill("y", "verified") : pill("g", "not verified")}</span>
        <span>Source: ${esc(j._file)}</span>
        ${r.updated_at ? `<span>Last saved by ${esc(reviewer)} ${esc(r.updated_at.replace("T", " "))}</span>` : ""}
      </div>
      ${j["status-note"] ? `<div class="status-note"><b>Status note:</b> ${esc(j["status-note"])}</div>` : ""}
      ${warnings.length ? `<div class="warnings"><b>Site warnings (${warnings.length})</b>
        <ul>${warnings.map(w => `<li>${esc(w)}</li>`).join("")}</ul></div>` : ""}
    </div>`;
}

// Segmented control with one button per state.
function seg(value, labels, attrs) {
  return `<span class="seg" ${attrs}>${STATES.map(s =>
    `<button class="${STATE_CLS[s]} ${value === s ? "on" : ""}" data-v="${s}">${labels[s]}</button>`).join("")}</span>`;
}

// The classifier's value, always shown; highlighted when the reviewer's value differs.
const classifier = (labels, v, changed) =>
  `<span class="orig ${changed ? "changed" : ""}">Classifier: <b>${labels[v] || esc(v)}</b></span>`;

function renderCrits() {
  const j = current, el = $("crits");
  el.innerHTML = CRITERIA.map((c, i) => {
    const o = j.Criterias?.[c] || {}, d = draft.criteria[c], changed = d.result !== o.result;
    const [bLabel, bCls, bDesc] = EVIDENCE[o.evidence_basis] || [o.evidence_basis || "Unknown", "g", ""];
    const pages = o.pages_checked || [];
    return `<div class="crit ${STATE_CLS[d.result] || ""} ${changed ? "changed" : ""}">
      <h3>${i + 1}. ${esc(c)} <span class="spacer"></span>
        ${classifier(CRIT_LABEL, o.result, changed)}
        <span class="seg-label">Your value</span> ${seg(d.result, CRIT_LABEL, `data-key="${esc(c)}"`)}</h3>
      <div class="reason">${esc(o.Reason || "No reason given.")}</div>
      <div class="basis">${pill(bCls, esc(bLabel))} <span>${esc(bDesc)}</span></div>
      ${evidenceHTML(o.evidence)}
      <div class="evidence">Evidence page: ${linkify(o.URL)}</div>
      <details class="pages" open>
        <summary>Pages checked (${pages.length})</summary>
        <ol>${pages.map(p => `<li class="${p === o.URL ? "main" : ""}">${linkify(p)}</li>`).join("")}</ol>
      </details>
      <span class="label">Your feedback</span>
      <textarea data-fb="${esc(c)}" placeholder="Notes on this criterion…">${esc(d.feedback)}</textarea>
    </div>`;
  }).join("");
  el.querySelectorAll(".seg").forEach(s => s.querySelectorAll("button").forEach(b => b.onclick = () => {
    draft.criteria[s.dataset.key].result = b.dataset.v; markDirty(); renderCrits(); renderVerdict();
  }));
  el.querySelectorAll("textarea").forEach(t => t.oninput = () => { draft.criteria[t.dataset.fb].feedback = t.value; markDirty(); });
}

// Statements quoted from the site: quote, optional English translation and note, source page.
function evidenceHTML(list) {
  if (!Array.isArray(list) || !list.length) return "";
  return `<details class="quotes" open>
    <summary>Quoted evidence (${list.length})</summary>
    <ul>${list.map(e => {
      const url = e.url || e.URL;
      return `<li>
        <blockquote>${esc(e.quote)}</blockquote>
        ${e.translation ? `<div class="translation"><b>Translation:</b> ${esc(e.translation)}</div>` : ""}
        ${e.note ? `<div class="qnote"><b>Note:</b> ${esc(e.note)}</div>` : ""}
        ${url ? `<div class="source">Source: ${linkify(url)}</div>` : ""}
      </li>`;
    }).join("")}</ul>
  </details>`;
}

function renderVerdict() {
  const j = current, el = $("verdict");
  const results = CRITERIA.map(c => draft.criteria[c].result);
  const expected = expectedVerdicts(results);
  const counts = STATES.map(s => [s, results.filter(r => r === s).length]).filter(([, n]) => n)
    .map(([s, n]) => `${n} ${CRIT_LABEL[s].toLowerCase()}`).join(" · ");
  el.innerHTML = `
    <h3>Diamond Open Access ${pill(STATE_CLS[draft.diamond], VERDICT_LABEL[draft.diamond] || esc(draft.diamond))}
      <span class="spacer"></span>
      ${classifier(VERDICT_LABEL, j.Diamond, draft.diamond !== j.Diamond)}
      <span class="seg-label">Your verdict</span> ${seg(draft.diamond, VERDICT_LABEL, 'id="dseg"')}</h3>
    <div class="reason">${esc(j["Diamond-Reason"] || "")}</div>
    <div class="hint">Criteria: ${counts}.
      ${expected.includes(draft.diamond) ? "" : `<b class="mismatch">The verdict does not match the criteria.</b>
        <button class="btn small" id="sync">Set to ${VERDICT_LABEL[expected[0]]}</button>`}</div>
    <span class="label">Your feedback on the verdict</span>
    <textarea id="dfb" placeholder="General notes on this journal…">${esc(draft.diamond_feedback)}</textarea>`;
  const setVerdict = v => { draft.diamond = v; markDirty(); renderVerdict(); };
  el.querySelectorAll("#dseg button").forEach(b => b.onclick = () => setVerdict(b.dataset.v));
  if ($("sync")) $("sync").onclick = () => setVerdict(expected[0]);
  $("dfb").oninput = e => { draft.diamond_feedback = e.target.value; markDirty(); };
}

function setStatus(text, warn) {
  const s = $("status");
  if (s) { s.textContent = text; s.className = warn ? "status dirty" : "status"; }
}

function markDirty() {
  dirty = true;
  setStatus("Unsaved changes", true);
}

// Saves the draft of the journal on screen. Returns true on success.
export function save() {
  if (!current || !draft) return false;
  const j = current;
  // Store an override only when it differs from the original, so the export stays clean.
  const payload = {
    journame: j.journame,
    reviewed: draft.reviewed,
    criteria: Object.fromEntries(CRITERIA.map(c => {
      const d = draft.criteria[c];
      return [c, { result: d.result === origCrit(j, c) ? null : d.result, feedback: d.feedback }];
    })),
    diamond: draft.diamond === j.Diamond ? null : draft.diamond,
    diamond_feedback: draft.diamond_feedback,
  };
  try {
    saveReview(j._id, payload);
  } catch {
    setStatus("Save failed: browser storage is unavailable or full", true);
    return false;
  }
  dirty = false;
  setStatus("Saved ✓");
  updateProgress();
  return true;
}
