# Diamond Journal Review

The review app is in [`webapp/`](webapp/): see [`webapp/README.md`](webapp/README.md).

- Reviewer files go in [`webapp/reviews/`](webapp/reviews/).
- `.github/workflows/pages.yml` publishes `webapp/` on GitHub Pages at every push to `main`,
  after writing `webapp/reviews/manifest.json` (the list of reviewer files the app reads).
