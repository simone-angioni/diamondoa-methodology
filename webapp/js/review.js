// Domain rules: effective values (reviewer override or original) and verdict consistency.

import { CRITERIA } from "./config.js";
import { reviews, sharedFor } from "./store.js";

export const origCrit = (j, c) => j.Criterias?.[c]?.result;

export const effCrit = (j, c) => reviews[j._id]?.criteria?.[c]?.result || origCrit(j, c);

export function effDiamond(j) {
  const o = reviews[j._id]?.diamond;
  return typeof o === "string" ? o : j.Diamond; // true/false overrides from the old format are ignored
}

export const isReviewed = j => !!reviews[j._id]?.reviewed;

export const nCompliant = j => CRITERIA.filter(c => effCrit(j, c) === "Compliant").length;

// The classifier could not read the site at all.
export const isInaccessible = j => j.Diamond === "Not-accessible";

export function hasChanges(j) {
  if (!reviews[j._id]) return false;
  return CRITERIA.some(c => effCrit(j, c) !== origCrit(j, c)) || effDiamond(j) !== j.Diamond;
}

export function hasFeedback(j) {
  const r = reviews[j._id];
  return !!r && !!(r.diamond_feedback || Object.values(r.criteria || {}).some(x => x.feedback));
}

// Verdicts consistent with the criteria. A mix of Ambiguous and Not-accessible (no
// Not-compliant) can go either way: the classifier uses both.
export function expectedVerdicts(results) {
  if (results.includes("Not-compliant")) return ["Not-compliant"];
  const na = results.includes("Not-accessible"), tc = results.includes("Ambiguous");
  if (na && tc) return ["Ambiguous", "Not-accessible"];
  if (na) return ["Not-accessible"];
  if (tc) return ["Ambiguous"];
  return ["Compliant"];
}

// ---------- Other reviewers (uploaded files in reviews/) ----------

// A review's value: its override, or the classifier's value when it kept it.
export const reviewCrit = (j, r, c) => r?.criteria?.[c]?.result || origCrit(j, c);
export const reviewDiamond = (j, r) => (typeof r?.diamond === "string" ? r.diamond : j.Diamond);

export const nOthers = j => sharedFor(j._id).length;

// True when at least two reviewers (other reviewers' uploads plus the current
// reviewer's saved review, if any) differ on a criterion or on the verdict.
export function reviewersDisagree(j) {
  const all = sharedFor(j._id).map(o => o.review);
  if (reviews[j._id]) all.push(reviews[j._id]);
  if (all.length < 2) return false;
  const key = r => [...CRITERIA.map(c => reviewCrit(j, r, c)), reviewDiamond(j, r)].join("|");
  return new Set(all.map(key)).size > 1;
}
