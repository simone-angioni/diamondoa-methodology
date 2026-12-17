# Diamond Journal Review

Static web app for reviewing the Diamond Open Access classifications of journals.
It has no backend, so it can be hosted on GitHub Pages (or any static host).

## Structure

```
app/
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
no login: the name only labels the reviews. Each reviewer sees the classifier's values and
their own values, never another reviewer's.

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
(see `reviews/README.md`). The app does not read that folder yet.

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
cd app && python3 -m http.server 8000   # then open http://localhost:8000
```

## Publish on GitHub Pages

Push the repository, then in **Settings → Pages** publish the branch that contains it.
If `app/` is not the root of the repository, open `https://<user>.github.io/<repo>/app/`.
You can also use a GitHub Actions Pages workflow that uploads only `app/`.
Everything in `data/` is public once published.
