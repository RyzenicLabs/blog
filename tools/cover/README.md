# Cover kit

Every article can have a `cover.svg` in its folder (`src/content/articles/<slug>/cover.svg`). It is an
illustration, not a diagram: a real logo for the subject, a few cartoony emoji objects, and our own shapes,
on the stone ground. Articles without one get a seeded fallback (`src/covers/fallback.ts`). The build
sanitizes the SVG, then serves `/articles/<slug>/cover.svg`, `/articles/<slug>/cover.png` (1600×900) and
the OG card `/og/<slug>.png` (1200×630).

Requires Node 22.18 or newer (`engines` says so), because the kit imports the site's TypeScript modules (tokens, raster) without a build step.

## Making a cover

1. Write a small `.mjs` that composes the scene with the kit and writes `cover.svg` into the article folder.
   `examples/rust-ownership.mjs` is the worked example (`node tools/cover/examples/rust-ownership.mjs`).
2. `npm run cover -- render <path>/cover.svg` writes `cover.preview.png` (1600) and `cover.preview.card.png`
   (360, the card width) beside it and prints the `checkCover` result. It exits 1 on any problem. Read both
   previews and fix the cover until it looks finished at both sizes. The previews are gitignored.
3. `npm run covers:sheet` writes `shots/cover-sheet.png` (the demo, every fallback motif and two OG cards).
   Run it after any change to the kit, the fallback or the OG card.

## API

- `icon(name, size)` (`assets.mjs`) returns `<g data-asset="name"><svg …>…</svg></g>`, which fits a `size` box.
  Only `logos:<id>` (SVG Logos, CC0) and `fluent-emoji-flat:<id>` (Fluent Emoji Flat, MIT) are allowed, and
  both are read offline from `@iconify-json/*`. Anything else throws `unknown icon`. Find ids with
  `npm run cover -- icons logos rust` or `npm run cover -- icons fluent-emoji-flat crab`, and print one with
  `npm run cover -- icon logos:rust 128`. Place the group with an outer `<g transform="translate(x y)">`.
  Mirror it with `translate(size 0) scale(-1 1)`.
- `frame({ theme: 'light' })` (`frame.mjs`) returns `{ width: 1600, height: 900, safe, palette, defs, wrap }`.
  `palette` is `tokens.light`. `mix(a, b, t)` makes tints between two token colours. `defs` (included by `wrap`)
  has two filters: `url(#sticker)` gives an icon a paper outline and a soft shadow, and `url(#shadow)` is the
  shadow alone. `sketch(kind, args, options)` gives hand-drawn roughjs paths (seeded).
- `checkCover(svg)` (`check.mjs`) returns a list of problems, and an empty list when the cover is clean.
  - Security comes from the allow-list in `policy.mjs`, which `sanitizeSvg` also applies:
    - Elements: only unprefixed SVG-namespace elements on the list are allowed. There is no script, no
      foreignObject, no animation and no `<a>`. Namespaces are resolved by the kit itself.
    - Attributes: only names on the list, plus `data-*`, `aria-*`, `xlink:href` and `xml:space`.
      Anything starting with `on` is refused.
    - href: the value must be `#…` or `data:image/…`.
    - Refused values: `javascript:`, an external `url()`, `@import`, `expression()` and any CSS
      backslash escape.
  - It also flags:
    - a viewBox other than `0 0 1600 900`
    - a file over 400 KB
    - a ground or shape colour with hue 250°–300° at saturation ≥ 25%, except inside `data-asset` groups
    - text under 28px (text with no size counts as 16px)
  - `scripts/validate-content.mjs` runs it before every build.

## Composition rules

- Keep the subject inside the safe zone (`x 96–1504`, `y 72–828`), and keep what matters in the upper
  60%. The OG card covers the bottom third with the title.
- No title on the cover. The page and the OG card set the title in type. Short code chips (`let b = a;`,
  `move`) are fine at 28px or more, in IBM Plex Mono.
- Colours for grounds and shapes come only from `palette` (and `mix` of palette colours). Logos and emoji
  keep their own colours inside their `data-asset` group.

## Fonts for rasterizing

resvg cannot read woff2, so `toPng` (`src/covers/raster.ts`) loads TTF files. It never uses system fonts.

| File | Face | Source | Licence |
|---|---|---|---|
| `src/covers/fonts/red-hat-display-latin-500-normal.ttf` | Red Hat Display 500 | `https://cdn.jsdelivr.net/fontsource/fonts/red-hat-display@5.3.1/latin-500-normal.ttf` (the same @fontsource 5.3.1 build as the site's woff2) | OFL-1.1 (`OFL-red-hat.txt`) |
| `src/covers/fonts/red-hat-text-latin-400-normal.ttf` | Red Hat Text 400 | `…/red-hat-text@5.3.1/latin-400-normal.ttf` | OFL-1.1 (`OFL-red-hat.txt`) |
| `src/covers/fonts/red-hat-text-latin-500-normal.ttf` | Red Hat Text 500 | `…/red-hat-text@5.3.1/latin-500-normal.ttf` | OFL-1.1 (`OFL-red-hat.txt`) |
| `src/covers/fonts/ibm-plex-mono-latin-400-normal.ttf` | IBM Plex Mono 400 | `…/ibm-plex-mono@5.3.2/latin-400-normal.ttf` | OFL-1.1 (`OFL-ibm-plex-mono.txt`) |
| `src/covers/fonts/fallback/NotoSans-Regular-subset.ttf` | Noto Sans 400 | `google/fonts` `ofl/notosans/NotoSans[wdth,wght].ttf` (sha256 `bfb7bb69…6b3d`), pinned to wght 400 / wdth 100 and subset with fontTools 4.68 to Latin, Latin Extended A/B/Additional, IPA, combining marks, Greek, Cyrillic, punctuation, super/subscripts, currency, letterlike, number forms, arrows, maths, geometric shapes and U+FFFD | OFL-1.1 (`OFL-noto-sans.txt`) |
| `src/covers/fonts/fallback/NotoEmoji-Medium-subset.ttf` | Noto Emoji 500 (monochrome) | `google/fonts` `ofl/notoemoji/NotoEmoji[wght].ttf` (sha256 `de6c1883…7551`), pinned to wght 500 and subset to the emoji ranges (U+1F000–1FAFF, U+2600–27BF, arrows, keycaps, ZWJ, VS16, tags) with layout features kept | OFL-1.1 (`OFL-noto-emoji.txt`) |

The fallback stack is the dealt face, then Noto Sans, then Noto Emoji. `missingGlyphs(text)` checks a string
against those fonts' cmaps. The OG card replaces any character that none of them can draw with `?`, so a glyph never renders as a box.
