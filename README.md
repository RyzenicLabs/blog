# RyzenicLabs Engineering Blog

Static Astro site deployed to https://blog.ryzeniclabs.com via GitHub Pages.

- `npm run dev` start the dev server
- `npm test` build the site and run the test suite
- `npm run build` validate content, type-check and build into `dist/`
- `SHOW_DRAFTS=1 npm run dev` (or `astro build`) a local preview that also builds drafts; its diagram URLs are
  root paths, so a local host shows them. Production builds write absolute diagram URLs
  (`https://blog.ryzeniclabs.com/...`); `SITE_URLS=root` or `SITE_URLS=absolute` overrides either way
  (`src/lib/site-urls.mjs`)
- `node scripts/lighthouse.mjs` the quality bar: builds a `SHOW_DRAFTS=1` preview into `dist-preview/`, runs
  Lighthouse 12 mobile on `/` and one article (median of 3 loads) and exits 1 below the bar
  (`docs/QUALITY.md`). Reports go to `.lighthouse/` (gitignored)
- `node scripts/prune-kit.mjs <dist> [...]` trims `public/assets` (the taste-skill kit) to the files the given
  builds load; `test/assets.test.ts` fails if a page names a kit file that is gone (copy it back from the
  skill's `assets/`)
