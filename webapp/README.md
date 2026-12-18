# Diamond Journal Review

Static web app for reviewing the Diamond Open Access classifications of journals.
It has no backend, so it can be hosted on GitHub Pages (or any static host).

## Structure

```
webapp/
├── index.html          page shell (top bar + <main id="app">)
├── css/styles.css      all styles
├── data/
│   ├── manifest.json   list of classification files to load
│   └── *.json          classification files (never modified by the app)
├── reviews/            exported reviewer files, uploaded by hand
└── js/
    ├── main.js         entry point: loading, routing, global listeners
    ├── config.js       criteria, result states, labels, constants
    ├── store.js        loads the data; reviews per reviewer in localStorage; export / import
    ├── review.js       domain rules: effective values, changes, expected verdict
    ├── header.js       top bar: reviewer, progress, export / import buttons
    ├── list-view.js    list page: filters, sorting, table
    ├── journal-view.js journal page: per-criterion review, verdict, save
    └── utils.js        HTML escaping, links, downloads, timestamps
```

## Data

Put the classification files in `data/` and list them in `data/manifest.json`:

```json
{ "files": ["evaluation_files.json"] }
```

Each journal's review id is `<file name without .json>__<index in file>`, the same
id the old Python review app used, so the old `reviews.json` can still be imported.
If you rename a file or reorder its journals, the ids change.

## Reviewers and where reviews are kept

On first use the app asks for the reviewer's name (**Switch reviewer** changes it). There is
no login: the name only labels the reviews. Each reviewer edits only their own values; other
reviewers' values are shown read-only from the files uploaded to `reviews/` (see below).

The classifier's values are never changed. When a reviewer saves a different value, it is
stored only in that reviewer's review, in the browser's `localStorage`. Reviews stay in the
browser where they were made, and clearing the site data deletes them.

- **Export my review**: downloads `review_<name>_<date>.json` (format below).
- **Import review**: loads such a file. If it belongs to another reviewer, the app offers to
  switch to that reviewer first. For a journal already reviewed in this browser, the more
  recently saved version is kept. A summary reports new, updated and already reviewed
  journals, and the journals in the file get an **Imported** tag and their own filter
  ("In last imported file"). Reviews from the old Python app (`reviews.json`, no name) can be
  imported too.
- **Export reviewed JSON**: the classifications with the current reviewer's values merged in;
  the classifier's values are kept in `original_result` and `original_Diamond`.

To collect reviews in the repository, upload the exported files to `reviews/`
(see `reviews/README.md`).

### Other reviewers' reviews

On load the app reads every file listed in `reviews/manifest.json` and shows, read-only:

- on each journal page, the other reviewers who reviewed it, and under each criterion and the
  verdict their value and feedback, flagged when it differs from the value selected on the page;
- in the list, an **N others** tag (names in the tooltip, values in the criteria dots' tooltips),
  a **Disagreement** tag when reviewers' values differ (the current reviewer's saved review
  included), and an "other reviews" filter (reviewed by others / not / reviewers disagree);
- in the top bar, the number of other reviewers; the tooltip lists the files read and any
  that could not be read.

The current reviewer's own uploaded file is not shown as someone else's: their browser copy
is the one they edit (use **Import review** to load it into a new browser). A reviewer with
several files gets, for each journal, the most recently saved review. Reviews are not live:
they appear once a reviewer uploads a new export and the page is reloaded (GitHub Pages may
take a few minutes to publish it).

`reviews/manifest.json` is not in the repository: the Pages workflow
(`.github/workflows/pages.yml`, at the root of the repository) writes it at every deploy, so
reviewers only upload their file. When running locally, write it first (see below).

### Reviewer file format

```json
{
  "format": "diamond-review",
  "version": 1,
  "reviewer": "Anna",
  "exported_at": "2026-12-11T12:31:10",
  "data_files": ["evaluation_files.json"],
  "reviews": {
    "evaluation_files__0": {
      "position": 1,
      "journame": "Currents. A Journal of Young English Philology Thought and Review",
      "ISSN": "2545-0387",
      "EISSN": "2449-8769",
      "reviewed": true,
      "updated_at": "2026-12-11T12:31:05",
      "criteria": {
        "No fees": { "classifier": "Compliant", "result": "Not-compliant", "feedback": "APC found on the submissions page" },
        "…": "one entry for each of the 6 criteria"
      },
      "diamond_classifier": "Ambiguous",
      "diamond": null,
      "diamond_feedback": ""
    }
  }
}
```

`result` / `diamond` are `null` when the reviewer kept the classifier's value. Only journals
the reviewer saved that are in the loaded data are included; reviews of journals from an earlier data file stay in the browser but are left out. `position`, the identifiers and the `classifier` values are
there to make the file readable on its own; on import only `result`, `feedback`, `diamond`,
`diamond_feedback`, `reviewed` and `updated_at` are read, and `journame` is used to check
that the journal is still at the same position in the data.

## Run locally

The app uses ES modules, so it must be served over HTTP. Opening `index.html` directly
as a file will not work.

```sh
cd webapp
# list the reviewer files (on GitHub Pages the deploy workflow does this)
python3 -c "import json,pathlib; d=pathlib.Path('reviews'); json.dump({'files': sorted(p.name for p in d.glob('*.json') if p.name != 'manifest.json')}, open(d/'manifest.json','w'), indent=2)"
python3 -m http.server 8000   # then open http://localhost:8000
```

## Publish on GitHub Pages

`.github/workflows/pages.yml` publishes only `webapp/` at every push to `main` (and on demand
from the Actions tab), so the app is at `https://<user>.github.io/<repo>/`. One-time setup:
**Settings → Pages → Build and deployment → Source: GitHub Actions**.
