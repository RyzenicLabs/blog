# Content contract (interface to Plan 3)

## Layout

```
src/content/articles/<slug>/index.md
src/content/articles/<slug>/diagrams/*.png         # 2x render, required; the only diagram type served
src/content/articles/<slug>/cover.svg              # optional, 1600x900 viewBox
src/content/authors/<id>.json
```

## Frontmatter

Validated at build time (`src/schema.ts`). A failed check fails the build.

| field | type | rule |
|---|---|---|
| `title` | string | at most 90 chars |
| `description` | string | 50-200 chars; cards, meta and OG |
| `date` | ISO date | publish date |
| `updated` | ISO date? | optional |
| `author` | string | must match an `authors/<id>.json` |
| `topic` | string | one of the ids in `src/topics.ts` |
| `tags` | string[] | 0-6, each `^[a-z0-9-]+$` |
| `coverAlt` | string | required, at most 160 chars |
| `coverMotif` | string? | one of `flow, layers, network, handshake, queue, tree, grid` (`src/motifs.ts`); hint for the fallback cover |
| `aiDrafted` | boolean | defaults to `true`; recorded in front matter only, never shown on the page |
| `draft` | boolean | defaults to `false`; drafts never build in production |

Topics: networking, security, databases, distributed-systems, api-design, frontend, mobile, testing, devops, operating-systems, software-design, ai-engineering, developer-tooling.

Author JSON: `id` (must equal the file name: `authors/<id>.json`), `name`, `role`, `bio` (at most 200 chars), optional `avatar`, optional `links: {github?, linkedin?}` (URLs).

## Body checks (`scripts/validate-content.mjs`)

- the folder name is the slug: lowercase kebab-case, `^[a-z0-9]+(-[a-z0-9]+)*$`
- no `# ` (h1) in the body; headings start at `##`
- **no raw HTML** in the body: no HTML block, inline tag or comment (`<script>`, `<img onerror=…>`,
  `<iframe>`, `<!-- … -->`, `<b>` …). The body is parsed with remark (GFM, as the site renders it) and every
  mdast `html` node is an error with its body line. HTML inside a code fence or inline code is fine, and so
  are autolinks (`<https://…>`) and escaped text (`\<tag>`). Write Markdown instead.
- **link rule** for every link, reference definition and image URL (code fences and inline code are exempt):
  links may be `http:`, `https:`, `mailto:`, a relative URL (`../other/`, `/path`) or a `#fragment`; an image
  must be a relative path (`./diagrams/<name>.png`). Everything else fails: `javascript:`, `vbscript:`,
  `data:`, `file:`, any other scheme, and protocol-relative `//host`. The check normalises first, as a browser
  does (case, leading/trailing spaces and control characters, tabs and newlines inside the scheme), so
  `JaVaScRiPt:` and `java<TAB>script:` are caught. One allow-list, `src/lib/url-policy.mjs`.
- at least one `./diagrams/*.png` reference, every referenced diagram exists, every PNG is at most 2 MB;
  a reference to any other type (an `.svg` too) is an error
- every `authors/<file>.json` has `"id"` equal to `<file>` (articles reference the file name)
- the body ends with a `## Sources` section containing at least one link
- when `cover.svg` exists it must pass `tools/cover/check.mjs` (skipped until that module exists)

Defence in depth: the site's Markdown processor (`astro.config.mjs`, `remarkRehype.allowDangerousHtml:
false`) drops raw HTML too, so if the validator were bypassed it would still reach neither the page nor the
RSS feed (`test/raw-html.test.ts`). Likewise `rehypeSafeUrls` (`src/lib/rehype-safe-urls.mjs`, same allow-list)
removes a disallowed `href` or `src` from the rendered HTML, which is also the RSS `content:encoded`
(`test/unsafe-urls.test.ts`). Diagram SVGs are never served (below), so no diagram can run script on
the blog's origin.

Run it alone with `node scripts/validate-content.mjs [dir]` (default `src/content`).

## Who sets what

- Plan 3 sets the slug to the topic's slug: kebab-case, unique, never reused.
- Publish sets `date` to the merge day.
- The writer sets `author` from the engine config (the owner for now).

## Diagrams

Diagrams are written in [D2](https://d2lang.com) and rendered with the site's dealt theme. Mermaid is a fallback only.

```
src/content/articles/<slug>/diagrams/<name>.d2    # the source, kept for later edits
src/content/articles/<slug>/diagrams/<name>.png   # 2x raster, referenced from index.md
src/content/articles/<slug>/diagrams/<name>.svg   # same diagram as SVG: kept for review, never served
```

- Only the PNG is served (`/articles/<slug>/diagrams/<name>.png`, byte-identical). The `.svg` is never
  served and must not be referenced from `index.md`: an SVG opened on the blog's origin can run script, and
  an agent-written one is not reviewed byte by byte. Reference the PNG.
- Render: `npm run d2 -- <file.d2> [more.d2 ...] [--sketch]` writes `<name>.svg` and `<name>.png` next to
  each source. It exits 1 on a D2 error and prints the message with its line and column. Reference the PNG
  in the article: `![Alt text that says what the diagram shows](./diagrams/<name>.png)`.
- API: `renderD2(source, { sketch? })` in `tools/d2/render.mjs` returns `{ svg, png }`. Call `closeD2()`
  when done so the D2 worker exits.
- Theme: `tools/d2/theme.mjs` maps every D2 colour code (`N1`–`N7`, `B1`–`B6`, `AA2`, `AA4`, `AA5`,
  `AB4`, `AB5`; D2 has no `AA3`) to a value from `src/design/tokens.ts`: the background is the light
  diagram panel, text is ink and muted, strokes and arrows are the blueprint accent, fills are white, panel
  and stone. Diagrams sit on the light panel in both site themes, so the dark overrides use the same light
  roles. Do not set colours in D2 source (`style.fill`, `style.stroke`, `theme-overrides` vars): every
  colour must stay a token (`test/d2.test.ts` checks the rendered output for the theme, not for your source).
- Layout is ELK. Labels are set in the body face (Red Hat Text; 500 for shape labels). The PNG is 2x the
  SVG's width.
- Use `shape: sequence-diagram` (not the legacy `sequence_diagram`) and `sql-table` / `primary-key`;
  D2 prints deprecation warnings for the old spellings.
- Render, look, fix: open the PNG after every render and fix overlapping labels, clipped text and
  crossing arrows before committing (shorter labels, `direction`, splitting one diagram into two).
  Keep diagrams readable in the 860px column: turn a very wide pipeline `direction: down` or split it.

## Publish

Plan 3's Publish job must run `npm run build` (content validation, `astro check`, `astro build`). A non-zero exit means the article is malformed and must not ship.

Every pull request (and every push to a branch other than `main`) runs `.github/workflows/ci.yml`:
`npm ci`, `npm run build` and `npm test`, with no deploy. A red check means the PR must not be merged.
Only a push to `main` deploys (`.github/workflows/deploy.yml`).
