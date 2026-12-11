// List page: filters, sortable table, one row per journal.

import { CRITERIA, STATES, STATE_CLS, CRIT_LABEL, VERDICT_LABEL, EVIDENCE, JOURNAL_STATUS } from "./config.js";
import { journals, lastImported } from "./store.js";
import { origCrit, effCrit, effDiamond, isReviewed, nCompliant, isInaccessible, hasChanges, hasFeedback } from "./review.js";
import { $, esc, pill, journalHash } from "./utils.js";

// Filter and sort state; kept while moving between pages.
const state = {
  q: "", diamond: "all", reviewed: "all", changed: "all", access: "ok",
  nc: "all", ncState: "not-compliant-any", sort: "num", dir: 1,
};

// Sortable columns. dir: direction on first click (1 ascending, -1 descending).
const COLUMNS = [
  { key: "num", label: "#", get: j => j._idx, dir: 1 },
  { key: "name", label: "Journal", get: j => (j.journame || "").toLowerCase(), dir: 1 },
  { key: "issn", label: "ISSN", get: j => j.ISSN || null, dir: 1 },
  { key: "eissn", label: "eISSN", get: j => j.EISSN || null, dir: 1 },
  { key: "crit", label: "Criteria", get: nCompliant, dir: -1, title: "Sort by number of Compliant criteria" },
  { key: "diamond", label: "Diamond", get: j => STATES.length - STATES.indexOf(effDiamond(j)), dir: -1 },
  { key: "review", label: "Review", get: j => isReviewed(j) ? 1 : 0, dir: 1 },
];

// Filter <select>s: element id -> state key.
const SELECTS = { fd: "diamond", fr: "reviewed", fc: "changed", fa: "access", fnc: "nc", fns: "ncState" };

// Journals matching the current filters, in the current sort order.
// Also used by the journal page for Prev / Next.
export function filtered() {
  const q = state.q.toLowerCase();
  const hit = r => state.ncState === "not-compliant-any" ? r !== "Compliant" : r === state.ncState;
  return journals.filter(j => {
    const text = `${j.journame} ${j["jour-url"]} ${j["assessed-url"] || ""} ${j.ISSN || ""} ${j.EISSN || ""} ${j["ISSN-L"] || ""}`;
    if (q && !text.toLowerCase().includes(q)) return false;
    if (state.diamond !== "all" && effDiamond(j) !== state.diamond) return false;
    if (state.reviewed === "imported" ? !lastImported.has(j._id)
        : state.reviewed !== "all" && String(isReviewed(j)) !== state.reviewed) return false;
    if (state.changed === "changed" && !hasChanges(j)) return false;
    if (state.changed === "feedback" && !hasFeedback(j)) return false;
    if (state.access === "ok" && isInaccessible(j)) return false;
    if (state.access === "blocked" && !isInaccessible(j)) return false;
    if (state.nc !== "all") {
      const hits = CRITERIA.filter(c => hit(effCrit(j, c)));
      if (state.nc === "any" && !hits.length) return false;
      if (state.nc === "none" && hits.length) return false;
      if (CRITERIA.includes(state.nc) && !hits.includes(state.nc)) return false;
    }
    return true;
  }).sort(compare);
}

function compare(a, b) {
  const { get } = COLUMNS.find(c => c.key === state.sort);
  const va = get(a), vb = get(b);
  if (va === null || vb === null) {            // missing ISSNs always go last
    if (va !== vb) return va === null ? 1 : -1;
  } else if (va !== vb) {
    return (typeof va === "string" ? va.localeCompare(vb) : va - vb) * state.dir;
  }
  return a._idx - b._idx;                       // stable tie-break: original order
}

export function renderList() {
  $("app").innerHTML = `
    <div class="filters">
      <input id="q" placeholder="Search name, URL or ISSN…" value="${esc(state.q)}">
      <select id="fd">
        <option value="all">All verdicts</option>
        ${STATES.map(s => `<option value="${s}">${VERDICT_LABEL[s]}</option>`).join("")}
      </select>
      <select id="fr">
        <option value="all">Any review status</option><option value="false">To review</option><option value="true">Reviewed</option>
        ${lastImported.size ? `<option value="imported">In last imported file</option>` : ""}
      </select>
      <select id="fc">
        <option value="all">All</option><option value="changed">Values changed</option><option value="feedback">With feedback</option>
      </select>
      <select id="fa">
        <option value="ok">Accessible sites only</option><option value="blocked">Not accessible only</option><option value="all">All sites</option>
      </select>
      <select id="fnc">
        <option value="all">Any criteria</option>
        <option value="any">At least one criterion</option>
        <option value="none">No criterion</option>
        <optgroup label="Criterion…">
          ${CRITERIA.map((c, i) => `<option value="${esc(c)}">${i + 1}. ${esc(c)}</option>`).join("")}
        </optgroup>
      </select>
      <select id="fns">
        <option value="not-compliant-any">is not Compliant</option>
        ${STATES.filter(s => s !== "Compliant").map(s => `<option value="${s}">is ${CRIT_LABEL[s]}</option>`).join("")}
      </select>
      <span class="count" id="count"></span>
    </div>
    <table><thead><tr id="heads"></tr></thead><tbody id="rows"></tbody></table>`;

  $("q").addEventListener("input", e => { state.q = e.target.value; renderRows(); });
  for (const [id, key] of Object.entries(SELECTS)) {
    $(id).value = state[key];
    $(id).addEventListener("input", e => { state[key] = e.target.value; renderRows(); });
  }
  renderRows();
}

function renderHeads() {
  const tr = $("heads");
  tr.innerHTML = COLUMNS.map(({ key, label, title }) => {
    const active = state.sort === key;
    const arrow = active ? (state.dir === 1 ? " ▲" : " ▼") : "";
    return `<th class="sortable ${active ? "active" : ""}" data-key="${key}"${title ? ` title="${title}"` : ""}>${label}${arrow}</th>`;
  }).join("");
  tr.querySelectorAll("th").forEach(th => th.onclick = () => {
    const key = th.dataset.key;
    if (state.sort === key) state.dir = -state.dir;
    else { state.sort = key; state.dir = COLUMNS.find(c => c.key === key).dir; }
    renderRows();
  });
}

function renderRows() {
  renderHeads();
  $("fns").disabled = state.nc === "all";
  const list = filtered();
  $("count").textContent = `Showing ${list.length} of ${journals.length} journals`;
  const tb = $("rows");
  tb.innerHTML = list.length
    ? list.map(rowHTML).join("")
    : `<tr><td colspan="${COLUMNS.length}" class="empty">No journals match the filters.</td></tr>`;
  tb.querySelectorAll("tr.row").forEach(tr => tr.onclick = () => { location.hash = journalHash(tr.dataset.id); });
}

function rowHTML(j) {
  const dots = CRITERIA.map(c => {
    const v = effCrit(j, c), o = origCrit(j, c), changed = v !== o;
    const basis = j.Criterias?.[c]?.evidence_basis;
    const tip = `${c}: ${CRIT_LABEL[v] || v}${changed ? ` (changed from ${CRIT_LABEL[o] || o})` : ""} · ${EVIDENCE[basis]?.[0] || basis || ""}`;
    return `<span class="dot ${STATE_CLS[v] || ""} ${changed ? "changed" : ""}" title="${esc(tip)}"></span>`;
  }).join("");
  const d = effDiamond(j);
  const tags = [
    isReviewed(j) ? pill("y", "Reviewed") : pill("g", "To review"),
    lastImported.has(j._id) ? pill("g o", "Imported") : "",
    hasChanges(j) ? pill("w", "Changed") : "",
    hasFeedback(j) ? pill("g", "Feedback") : "",
    JOURNAL_STATUS[j.journal_status] ? pill("g o", JOURNAL_STATUS[j.journal_status]) : "",
  ].join(" ");
  return `<tr class="row" data-id="${esc(j._id)}">
    <td class="num">${j._idx + 1}</td>
    <td><b>${esc(j.journame)}</b><br><span class="muted">${esc(j["jour-url"])}</span></td>
    <td class="issn">${esc(j.ISSN || "—")}</td>
    <td class="issn">${esc(j.EISSN || "—")}</td>
    <td><div class="dots">${dots}<span class="ncrit">${nCompliant(j)}/${CRITERIA.length}</span></div></td>
    <td>${pill(STATE_CLS[d], VERDICT_LABEL[d] || esc(d))}</td>
    <td>${tags}</td></tr>`;
}
