# DeBug Dojo

Opening-move practice for timed coding assessments. Short reps train the first few minutes of each section: turning a dense problem statement into a plain ask, and choosing where to look first in a broken repository.

`project.md` is the brief: what the app is for, its screens, constraints, and what is out of scope. Mockups for screens that are not built yet go in `docs/mockups/` and are removed once the screen ships.

## Layout

- `index.html` and `src/` are the site. There is no build step; the browser loads these files as they are.
- `tests/` holds checks run with Node's built-in test runner. There are no npm dependencies.
- `wrangler.jsonc` and `.github/workflows/deploy-cloudflare.yml` publish the site to Cloudflare. `.siteignore` lists the repo files that are not part of the site.

## Run it

```sh
python3 -m http.server 8000   # then open http://localhost:8000
npm run test:run
```

A local server is needed because browsers won't load JavaScript modules from a `file://` page.

## Deploy

Every push to `main` publishes to `https://debug-dojo.rsterenchak.workers.dev`. The deploy step is skipped until the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` repository secrets exist.
