// Small, generic helpers for building HTML and handling files.

export const $ = id => document.getElementById(id);

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export const linkify = u => u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>` : "<i>none</i>";

export const pill = (cls, text) => `<span class="pill ${cls}">${text}</span>`;

// Local time as YYYY-MM-DDTHH:MM:SS (same format the old Python server wrote).
export function localTimestamp(d = new Date()) {
  const p = n => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function downloadJSON(obj, filename) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 0);
}

// Location hash of a journal's page.
export const journalHash = id => "#/j/" + encodeURIComponent(id);
