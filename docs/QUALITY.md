# Quality bar

Spec §8: Lighthouse mobile on `/` and one article must reach **Performance ≥ 95, Accessibility 100,
Best Practices ≥ 95 and SEO 100**. Home and About must reach `GATE: PASS` or `GATE: OPEN` in the
taste-skill finish gate.

## How to run it

```bash
node scripts/lighthouse.mjs            # build dist-preview/ (SHOW_DRAFTS=1), serve it, audit, exit 1 below the bar
node scripts/lighthouse.mjs --no-build # audit the dist-preview/ already built
node scripts/lighthouse.mjs --runs 5   # five loads a page instead of three
node scripts/lighthouse.mjs --url https://blog.ryzeniclabs.com            # audit the live site: no build, no server
node scripts/lighthouse.mjs --url https://blog.ryzeniclabs.com --pages /  # live, Home only (samples still drafts)
node scripts/lighthouse.mjs --pages /,/about/                             # choose the paths (comma-separated)
```

- `--url <base>` skips the build and the local server and audits `<base><path>` for each page. It takes a
  plain http(s) URL (no query, fragment or credentials). Judge a live run by its median of 3: Home's
  margin is thin, and a single load on a busy machine has scored 87.
- `--pages <list>` replaces the default pair (`/` and the sample article). Reports are named from the path
  (`/` is `home`, `/about/` is `about`). On Git Bash, set `MSYS_NO_PATHCONV=1` so `/` is not rewritten
  into a Windows path.
- For a launch where the samples stay drafts the live article URL does not exist: audit live `/` only and
  take the article's score from the preview run.

- It builds with `SHOW_DRAFTS=1` (the launch state has no published article, so the article page exists
  only in a preview) into `dist-preview/` with its own content cache, so production `dist/` stays clean.
- A preview build writes root-path diagram URLs (`src/lib/site-urls.mjs`), so the local host serves them
  and no request is broken. Production keeps absolute URLs.
- `npx lighthouse@12`, mobile (its default form factor: Moto G Power, simulated 4× CPU and slow 4G),
  headless Chrome with a profile under `.taste-skill/chrome-lighthouse` (deleted after each load).
- Pages: `/` and `/articles/peek-lock-message-processing/`. Each page loads 3 times and the load with the
  median Performance score is judged. Its JSON is kept as `.lighthouse/<page>.json` (gitignored).

## Results (2026-12-13, Lighthouse 12, mobile)

| Run | Page | Performance | Accessibility | Best Practices | SEO |
|---|---|---|---|---|---|
| 1 (before fixes, one load) | `/` | **60** | 100 | 100 | 100 |
| 1 (before fixes, one load) | article | 98 | 100 | 100 | 100 |
| 2 (hero effect off on a phone, one load) | `/` | 98 | 100 | 100 | 100 |
| 2 | article | 98 | 100 | 100 | 100 |
| 3 (final, median of 3) | `/` | **97** (96, 97, 97) | 100 | 100 | 100 |
| 3 (final, median of 3) | article | **98** (98, 98, 98) | 100 | 100 | 100 |

| 4 (production launch state: no drafts, empty Home; 2026-12-14) | `/` | **98** (98, 98, 98) | 100 | 100 | 100 |

Run 4 audited the Home a visitor sees at launch with the samples still drafts (the empty state: no lead,
no cards), not the preview Home of runs 1 to 3. It was a production build (`SHOW_DRAFTS` and `SITE_URLS`
unset, own cache) into a scratch outDir, served with `astro preview` on 127.0.0.1, then
`node scripts/lighthouse.mjs --url http://127.0.0.1:<port> --pages /`. Informational audits were the same
as the preview Home's (render-blocking CSS, the kit's unminified JS and CSS).

One-load runs taken while another Chrome was busy on the same machine scored 87 and 89 (Lighthouse's
`benchmarkIndex` fell from about 2,000 to 800 to 900). That is why the script takes the median of 3 loads.

## Live results (2026-12-17, https://blog.ryzeniclabs.com, Lighthouse 12, mobile, median of 3)

`node scripts/lighthouse.mjs --url https://blog.ryzeniclabs.com --pages /,/articles/peek-lock-message-processing/,/about/`
after the three articles were published, the process copy removed and the official logo applied.

| Page | Performance | Accessibility | Best Practices | SEO |
|---|---|---|---|---|
| `/` | **99** | 100 | 100 | 100 |
| `/articles/peek-lock-message-processing/` | **100** | 100 | 100 | 100 |
| `/about/` | **100** (99, 100, 100) | 100 | 100 | 100 |

Informational audits left: GitHub Pages' 10-minute cache lifetime on static assets (not configurable on
Pages), render-blocking CSS (about 150 to 240 ms), the kit's unminified JS and CSS, and PNG covers that WebP
would make about 9 KiB smaller.

### Feed (W3C Feed Validation Service, 2026-12-17)

`https://blog.ryzeniclabs.com/rss.xml` is valid RSS 2.0. The first check gave two warnings, both fixed:

- Missing `atom:link rel="self"`: the channel now links to its own URL.
- "style attribute contains potentially dangerous content": the code highlighter's inline colours are
  dropped from item content (feed readers strip them anyway). The site itself keeps its highlighting.

`test/pages.test.ts` (rss) pins both. Validate with `https://validator.w3.org/feed/check.cgi?url=https%3A%2F%2Fblog.ryzeniclabs.com%2Frss.xml`;
GitHub Pages caches the feed for 10 minutes after a deploy.

### What was fixed

- **Home Performance 60 → 97.** Total Blocking Time was 3,250 ms, and 4.8 s of the 6 s of script time was
  `assets/effects/fx.js`. On a phone the kit draws the hero's painterly-landscape ground once and keeps it
  as a picture (system.js: under 640px nothing loops). It bakes at the device pixel ratio (1.75 in
  Lighthouse's phone), and headless Chrome runs the shader on the CPU (SwiftShader), so that one frame
  cost about 1.2 s of main thread before the 4× slowdown. GPU flags did not change it.
  - Fix: the effect is mounted on its own layer, `.hero__ground` (`data-fx` moved from `.hero__art` to a
    child that fills the frame under its windows). Under 640px the layer is `display: none`.
  - The kit bakes a ground only when it nears the screen, so on a phone it never draws, never loads the
    effect module and makes no WebGL context. The frame keeps the CSS lit ground it already had (the
    page's sage with one soft light).
  - From 640px nothing changes: the effect moves in the hero as dealt.
- **Diagrams.** The article's diagram URLs were absolute (`https://blog.ryzeniclabs.com/...`) in every
  build, so a preview host showed broken diagrams and counted broken requests. `SITE_URLS` now chooses:
  absolute by default (production, RSS), root paths for a `SHOW_DRAFTS=1` preview or `SITE_URLS=root`.
- Accessibility, Best Practices and SEO were already 100 on both pages.

### What is left (informational audits, not below the bar)

- Render-blocking CSS: the one Astro stylesheet and the kit's `motion.css` (about 0.3 to 0.9 s of estimated
  savings).
- Unminified kit JS and CSS (25 KiB on Home): they are the kit's files, served verbatim and never edited.
- The article's diagram PNGs are 2× renders served as they are (the spec forbids re-encoding), so
  "properly size images" and "next-gen formats" flag about 215 KiB on a phone.

## Taste-skill gate (after the Task 8 changes)

Both runs were on a `SHOW_DRAFTS=1` build in `dist/` (`gate.mjs <page> --root dist`). Each was armed with
`--start … --new`, kind software, category "engineering blog", primary "Read the latest article".

| Page | Round | Last line | Notes |
|---|---|---|---|
| Home `dist/index.html` | 1 | **GATE: PASS** | no open FAIL. The `hero-lines` waiver matched nothing here (it is About's). |
| About `dist/about/index.html` | 1 | GATE: FAIL 1 (round 1 of 3) | `section-gaps` at 1440: 759px between the hero and `#how` |
| About `dist/about/index.html` | 2 | **GATE: PASS** | 1 waiver (`hero-lines`, from Task 7) |

The About FAIL was real, and it was older than Task 8. Task 7's gates ran under reduced motion, so the
pinned-chapters moment was only ever seen at rest. Live, `#how` kept the section's own centring and
136px top padding. Its sticky stage therefore started half a screen down: a visitor entering the
section saw a screen of empty ground, and the stage was held for only 0.3 of a screen. Now the live
section starts its stage at the top, as the kit's live rule intends, and the gate measures the hold as
1 screen.

WARNs kept, not blocking:

**Home**
- `copy-length` on `#latest`: 132 words, which are the three cards' descriptions.
- `visual-caption` on the lead window's topic line: it is the window's own UI, not a caption.
- `empty-area` on the statement: 44% of the section, the liquid-type moment's room.

**About**
- `pinned`: expected inside a dealt moment.
- `cta` on `#how`: a two-screen moment with no link.
- `section-gaps`: uneven space at the grounds' edges (64/245px, 314px, 293px, 140px).
- `container-edges`: the step list's 26px inset is the moment's own step rule.

## Shots read

The shots are in `shots/t8/` and are not committed.

- **Dark, from `shoot.mjs --dark`:**
  - Home, About and the article at 1440 and 390.
  - Read against the §5 "Your eyes" line.
  - The About fix shows the pinned steps held in place.
- **Light, from Playwright with `prefers-color-scheme: light`:**
  - The same pages and widths.
  - Close-ups of the About moment, the article's top, a diagram and a code block.
  - The footer word at 390, before and after the fix.
  - The theme toggle.
