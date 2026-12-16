// Static vocabulary of the classification: criteria, result states and their labels.

export const CRITERIA = [
  "Persistent identification",
  "Scholarly journal",
  "Open Access with open licences",
  "No fees",
  "Open to all authors",
  "Community-owned",
];

// Result states used for each criterion and for the overall Diamond verdict.
export const STATES = ["Compliant", "Ambiguous", "Not-compliant", "Not-accessible"];

// Older data files and saved reviews call "Ambiguous" "To-check".
export const LEGACY_STATES = { "To-check": "Ambiguous" };

// CSS class suffix for each state (y = yes, w = warning, n = no, g = grey).
export const STATE_CLS = { "Compliant": "y", "Ambiguous": "w", "Not-compliant": "n", "Not-accessible": "g" };

export const CRIT_LABEL = {
  "Compliant": "Compliant", "Ambiguous": "Ambiguous", "Not-compliant": "Not compliant", "Not-accessible": "Not accessible",
};

export const VERDICT_LABEL = {
  "Compliant": "Diamond", "Ambiguous": "Ambiguous", "Not-compliant": "Not Diamond", "Not-accessible": "Not accessible",
};

// evidence_basis -> [label, CSS class, description]
export const EVIDENCE = {
  explicit: ["Explicit evidence", "y", "The site states it explicitly; the statements are quoted below."],
  absent_after_full_check: ["Not explicit: absent after full check", "w", "Every relevant page was checked and no statement was found."],
  not_extracted: ["Not explicit: not extracted", "g", "The pages could not be read, so no evidence was extracted."],
};

// Journal statuses worth flagging in the list (active journals get no tag).
export const JOURNAL_STATUS = { moved: "Moved", renamed: "Renamed", ceased: "Ceased", unknown: "Status unknown" };

// Folder holding the classification files, and the manifest that lists them
// (a static host cannot list a directory, so the manifest names each file).
export const DATA_DIR = "data/";
export const MANIFEST = DATA_DIR + "manifest.json";

// localStorage keys: all reviewers' edits (name -> reviews), the last reviewer
// used, and the single-reviewer store of the first version (migrated on first use).
export const STORAGE_KEY = "diamond-review:by-reviewer";
export const REVIEWER_KEY = "diamond-review:reviewer";
export const LEGACY_STORAGE_KEY = "diamond-review:reviews";

// Marker and version written in exported reviewer files.
export const EXPORT_FORMAT = "diamond-review";
export const EXPORT_VERSION = 1;
