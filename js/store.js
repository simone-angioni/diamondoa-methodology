// Data layer: loads the classification files and keeps each reviewer's edits in
// localStorage, separately per reviewer. The classification files are never modified.

import { DATA_DIR, MANIFEST, STORAGE_KEY, REVIEWER_KEY, LEGACY_STORAGE_KEY, EXPORT_FORMAT, EXPORT_VERSION, CRITERIA, LEGACY_STATES, REVIEWS_DIR, REVIEWS_MANIFEST } from "./config.js";
import { localTimestamp } from "./utils.js";

export let journals = [];
export let dataFiles = [];
export let reviewer = null;  // name of the current reviewer
export let reviews = {};     // the current reviewer's reviews: journal id -> review
export let lastImported = new Set();  // ids of the journals in the last imported file (this session)

// Reviews uploaded to reviews/ by every reviewer (read-only):
//   sharedReviews  lowercased name -> { name, files: [file names], reviews: { journal id -> review } }
//   sharedStatus   { files: number of files read, errors: ["file: message"] }
export let sharedReviews = {};
export let sharedStatus = { files: 0, errors: [] };

// All reviewers kept in this browser: name -> { journal id -> review }.
let byReviewer = {};

// Loads every file listed in data/manifest.json. Each journal gets
//   _id   "<file name without .json>__<index>"  (key of its review)
//   _file the source file name
//   _idx  its position in the full list (original order)
export async function loadJournals() {
  const manifest = await fetchJSON(MANIFEST);
  dataFiles = manifest.files;
  const batches = await Promise.all(dataFiles.map(name => fetchJSON(DATA_DIR + name)));
  journals = batches.flatMap((data, f) => {
    const stem = dataFiles[f].replace(/\.json$/i, "");
    return data.map((j, i) => normalizeJournal({ ...j, _id: `${stem}__${i}`, _file: dataFiles[f] }));
  });
  journals.forEach((j, i) => { j._idx = i; });
  byReviewer = readStorage(STORAGE_KEY) || {};
  Object.values(byReviewer).forEach(rs => Object.values(rs).forEach(normalizeReview));
  const last = localStorage.getItem(REVIEWER_KEY);
  if (last && byReviewer[last]) setReviewer(last);
  await loadSharedReviews();
}

// Reads every reviewer file listed in reviews/manifest.json. A missing manifest
// or an unreadable file is reported in sharedStatus, never fatal. A reviewer with
// several files (e.g. exports of different days) gets, for each journal, the most
// recently saved review. Reviews of journals not in the data, or whose journal
// name no longer matches, are left out.
async function loadSharedReviews() {
  sharedReviews = {};
  sharedStatus = { files: 0, errors: [] };
  let files;
  try {
    files = (await fetchJSON(REVIEWS_MANIFEST, { cache: "no-cache" })).files || [];
  } catch (e) {
    sharedStatus.errors.push(`manifest: ${e.message}`);
    return;
  }
  const byId = Object.fromEntries(journals.map(j => [j._id, j]));
  const results = await Promise.allSettled(files.map(f => fetchJSON(REVIEWS_DIR + f, { cache: "no-cache" })));
  results.forEach((res, i) => {
    const file = files[i];
    try {
      if (res.status === "rejected") throw res.reason;
      const { reviewer: name, entries } = parseReviewFile(res.value);
      if (!name) throw new Error("no reviewer name");
      const key = name.toLowerCase();
      const who = sharedReviews[key] ||= { name, files: [], reviews: {} };
      who.files.push(file);
      for (const [id, e] of Object.entries(entries)) {
        const j = byId[id];
        if (!j || (e.journame && e.journame !== j.journame)) continue;
        const prev = who.reviews[id];
        if (prev && (prev.updated_at || "") >= (e.updated_at || "")) continue;
        who.reviews[id] = normalizeReview({
          reviewed: !!e.reviewed,
          criteria: Object.fromEntries(CRITERIA.map(c => [c, {
            result: e.criteria?.[c]?.result ?? null,
            feedback: e.criteria?.[c]?.feedback ?? "",
          }])),
          diamond: typeof e.diamond === "string" ? e.diamond : null,
          diamond_feedback: e.diamond_feedback ?? "",
          updated_at: e.updated_at ?? null,
        });
      }
      sharedStatus.files++;
    } catch (e) {
      sharedStatus.errors.push(`${file}: ${e.message}`);
    }
  });
}

// Other reviewers' uploaded reviews of one journal (not the current reviewer's
// own upload: their browser copy is the one they edit), sorted by name.
export function sharedFor(id) {
  const me = (reviewer || "").toLowerCase();
  return Object.entries(sharedReviews)
    .filter(([key, who]) => key !== me && who.reviews[id])
    .map(([, who]) => ({ name: who.name, review: who.reviews[id] }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

// ---------- Old state names ----------

const normState = v => LEGACY_STATES[v] ?? v;

function normalizeJournal(j) {
  j.Diamond = normState(j.Diamond);
  Object.values(j.Criterias || {}).forEach(c => { c.result = normState(c.result); });
  return j;
}

function normalizeReview(r) {
  if (!r || typeof r !== "object") return r;
  if (typeof r.diamond === "string") r.diamond = normState(r.diamond);
  Object.values(r.criteria || {}).forEach(c => { if (c?.result) c.result = normState(c.result); });
  return r;
}

async function fetchJSON(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.json();
}

function readStorage(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(byReviewer));
}

// ---------- Reviewers ----------

export const reviewerNames = () => Object.keys(byReviewer).sort((a, b) => a.localeCompare(b));

export const normalizeName = s => String(s ?? "").trim().replace(/\s+/g, " ");

// Makes `name` the current reviewer, creating it if new. A name matching an
// existing reviewer except for case is treated as that reviewer.
export function setReviewer(name) {
  name = normalizeName(name);
  if (!name) throw new Error("Empty reviewer name");
  name = reviewerNames().find(n => n.toLowerCase() === name.toLowerCase()) || name;
  if (!byReviewer[name]) {
    byReviewer[name] = {};
    // Reviews saved by the earlier single-reviewer version go to the first reviewer.
    const legacy = readStorage(LEGACY_STORAGE_KEY);
    if (legacy && Object.keys(legacy).length) {
      Object.values(legacy).forEach(normalizeReview);
      byReviewer[name] = legacy;
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    }
    persist();
  }
  if (name !== reviewer) lastImported = new Set();
  reviewer = name;
  reviews = byReviewer[name];
  localStorage.setItem(REVIEWER_KEY, name);
  return name;
}

// ---------- Saving ----------

// Stores one journal's review for the current reviewer. Throws if storage fails.
export function saveReview(id, payload) {
  const review = { ...payload, updated_at: localTimestamp() };
  const previous = reviews[id];
  reviews[id] = review;
  try { persist(); } catch (e) { reviews[id] = previous; throw e; }
  return review;
}

// ---------- Export / import of one reviewer's file ----------

// The current reviewer's reviews as a self-describing file. Each review also
// carries the journal's identifiers and the classifier's values, for reading
// the file on its own; only result / feedback / reviewed are read back on import.
export function exportReviewerFile() {
  const byId = Object.fromEntries(journals.map(j => [j._id, j]));
  const out = {};
  for (const [id, r] of Object.entries(reviews)) {
    // Reviews of journals no longer in the data (e.g. an earlier data file) stay
    // in the browser but are not exported.
    const j = byId[id];
    if (!j) continue;
    out[id] = {
      position: j._idx + 1,
      journame: j.journame,
      ISSN: j.ISSN ?? null,
      EISSN: j.EISSN ?? null,
      reviewed: !!r.reviewed,
      updated_at: r.updated_at ?? null,
      criteria: Object.fromEntries(CRITERIA.map(c => [c, {
        classifier: j.Criterias?.[c]?.result ?? null,
        result: r.criteria?.[c]?.result ?? null,
        feedback: r.criteria?.[c]?.feedback ?? "",
      }])),
      diamond_classifier: j.Diamond ?? null,
      diamond: typeof r.diamond === "string" ? r.diamond : null,
      diamond_feedback: r.diamond_feedback ?? "",
    };
  }
  return {
    format: EXPORT_FORMAT, version: EXPORT_VERSION,
    reviewer, exported_at: localTimestamp(), data_files: dataFiles,
    reviews: out,
  };
}

// Reads a reviewer file (or a reviews.json from the old Python app, which has
// no reviewer name). Returns { reviewer, entries }.
export function parseReviewFile(data) {
  if (data?.format === EXPORT_FORMAT) {
    if (!normalizeName(data.reviewer)) throw new Error("The file has no reviewer name");
    return { reviewer: normalizeName(data.reviewer), entries: data.reviews || {} };
  }
  if (data && typeof data === "object" && !Array.isArray(data)) return { reviewer: null, entries: data };
  throw new Error("Not a review file");
}

// Merges entries into the current reviewer's reviews. For a journal already
// reviewed here, the more recently saved version is kept.
// Returns counts plus the ids of the file's journals that exist in the data.
export function importEntries(entries) {
  const byId = Object.fromEntries(journals.map(j => [j._id, j]));
  const s = { total: 0, added: 0, updated: 0, kept: 0, unknown: 0, mismatch: 0, ids: [] };
  for (const [id, e] of Object.entries(entries)) {
    s.total++;
    const j = byId[id];
    if (!j) { s.unknown++; continue; }
    // The id is a position in the data file: a different name means the data has changed.
    if (e.journame && e.journame !== j.journame) { s.mismatch++; continue; }
    s.ids.push(id);
    const mine = reviews[id];
    if (mine && (mine.updated_at || "") >= (e.updated_at || "")) { s.kept++; continue; }
    s[mine ? "updated" : "added"]++;
    reviews[id] = normalizeReview({
      journame: j.journame,
      reviewed: !!e.reviewed,
      criteria: Object.fromEntries(CRITERIA.map(c => [c, {
        result: e.criteria?.[c]?.result ?? null,
        feedback: e.criteria?.[c]?.feedback ?? "",
      }])),
      diamond: typeof e.diamond === "string" ? e.diamond : null,
      diamond_feedback: e.diamond_feedback ?? "",
      updated_at: e.updated_at ?? localTimestamp(),
    });
  }
  persist();
  lastImported = new Set(s.ids);
  return s;
}

// ---------- Export of the classifications merged with this reviewer's values ----------

// Original values are kept under original_result / original_Diamond.
export function mergedExport() {
  return journals.map(j => {
    const r = reviews[j._id] || {};
    const item = Object.fromEntries(Object.entries(j).filter(([k]) => !k.startsWith("_")));
    item.Criterias = Object.fromEntries(Object.entries(j.Criterias || {}).map(([crit, val]) => {
      const rc = r.criteria?.[crit] || {};
      return [crit, { ...val, original_result: val.result, result: rc.result || val.result, feedback: rc.feedback || "" }];
    }));
    item.original_Diamond = j.Diamond;
    if (typeof r.diamond === "string") item.Diamond = r.diamond; // true/false overrides from the old format are ignored
    item["Diamond-feedback"] = r.diamond_feedback || "";
    item.reviewer = reviewer;
    item.reviewed = r.reviewed || false;
    item.reviewed_at = r.updated_at || null;
    item.source_file = j._file;
    return item;
  });
}
