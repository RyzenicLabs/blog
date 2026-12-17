# Design deal

The look of the blog is dealt by the taste-skill 2.5.1 kit, not picked by taste (SKILL.md §4,
steps 0–4). This file records every result, the command that dealt it, and one sentence on why it
fits. The same summary is the comment at the top of `<body>` in `src/layouts/Base.astro`. The deal
history is in `.taste-skill/` (`history.json`, `layout-history.json`), so later deals differ.

`<skill>` = the taste-skill 2.5.1 plugin's skill directory (`skills/taste-skill` inside the installed plugin).
Every command ran from the repository root on 2026-12-13.

## The brief (step 1)

- **Kind:** software (page type `software`, site-kind `software`): a software studio's engineering blog (spec §7).
- **Category:** engineering blog. **Primary action:** Read the latest article.
- **Gate:** `node <skill>/scripts/gate.mjs --start dist/index.html --root dist --kind software --category "engineering blog" --primary "Read the latest article"`, which printed `gate: build started for dist/index.html (software), 3 rounds`. The marker is `.taste-skill/build.json`.

## The stack (step 0)

The kit's `assets/` is copied unchanged into `public/assets/` and loaded from there as plain files
(`/assets/system.js`, `/assets/motion/motion.js`, `/assets/motion/motion.css`). Task 8 pruned the copy to
the 18 files the built pages load (`scripts/prune-kit.mjs`, checked by `test/assets.test.ts`) plus the
kit's MIT licence (`public/assets/LICENSE`); a new deal that needs another kit file copies it back unchanged. `src/styles/system.css`
is the kit's `assets/system.css` unchanged, followed by the dealt `:root` block exactly as printed,
and then the blog's theme blocks. Never edit either kit copy. Refresh both from the kit when the
skill updates, because the gate's `kit-edited` check compares them.

## The deal (step 4)

| Part | Result | Command | Why it fits |
|---|---|---|---|
| Hero | **collage** (UI collage cut by its frame: words on span-5, the product window on a lit ground on span-6 start-7, one small result card over its lower-left corner) | `node <skill>/assets/layout/deal.mjs --type software --has ui --history .taste-skill/layout-history.json` | A blog's "product UI" is the article itself, so a window showing a page of an article (a heading, a code block, a diagram) cut by the frame reads as "this is what you get here". |
| Palette | **stone-blueprint** (Stone and blueprint: bg `#dfdedb`, surface `#d3d2ce`, ink `#26251e`, accent `#2456d6`) | `node <skill>/scripts/start.mjs deal --page software --trade devtool --history .taste-skill/history.json` | A warm stone ground with a blueprint blue reads as a technical drawing on paper, which suits long technical reading without the cold of pure white. |
| Pairing | **red-hat**: Red Hat Display / Red Hat Text + IBM Plex Mono (display 500, tracking −3.5% at hero size) | same deal (the first pairing) | A neo-grotesk with a matching text face and a real engineering mono gives steady, approachable headings and a code face that is built for code. |
| CSS | the `:root` block below | `node <skill>/scripts/start.mjs css --page software --palette stone-blueprint --type red-hat --radius sharp --history .taste-skill/history.json` | It is the kit's own output and is kept as printed. |
| Radius | **sharp** (4/6/8, buttons 4) | the brief | The audience is developers. The kit's rule is that developer tools take `sharp`. |
| Nav | **nav-mega** | the kind's list one-liner (below) | The Topics word can open a full-width panel of topic columns, which is how a reader browses a blog by subject. |
| Footer | **footer-columns** | list | A blog footer is a directory of a few link groups (Read, Follow) under the name, with no sales close. |
| Close | **close-word** | list | The name set large across the wrap under one line and the main button ends Home calmly without a pitch. |
| Rhythm | **space** | list | One ground with sections parted by space keeps long reading pages quiet. |
| Buttons | **solid** | list | One plain filled button for the one main action, with no decoration that competes with the text. |
| Mark | **dots**, since replaced by the official RyzenicLabs logo (see Deviations) | list | Three dots and a square read as nodes in a system, beside the name in the nav, the footer and the favicon. |
| Lit ground | **sage** (`<html data-ground="sage">`) | `node -e "…" "sand\|sky\|sage"` | A soft green behind UI windows sits well next to the warm stone and the blue accent. |
| Moments | **pinned-chapters** (scroll · section) and **liquid-type** (pointer · hero/statement) | `node <skill>/scripts/moments.mjs pick --page software --count 2 --fits section,statement --history .taste-skill/history.json` (seed `1beb3a2d`) | Pinned chapters can walk through how an article is made (draft, diagram, review) one step at a time. Liquid type can set the blog's promise as a statement that answers the pointer. |

The list deal printed, in order: `nav-mega`, `footer-columns`, `close-word`, `space`, `solid`, `dots`.
It came from `node -e "for(const l of process.argv.slice(1)){const o=l.split('|');console.log(o[Math.floor(Math.random()*o.length)])}" "nav-mega|nav-cards|nav-centre" "footer-dark|footer-statement|footer-columns" "close-type|close-word" "dark-band|surface-pairs|space" "solid|pill|tonal|arrow" "wordmark|initial|arc|ring|stack|dots"`.

### Deviations, each with its reason

- **The official logo, not the dealt mark.** The kit deals a mark only for a client with no logo. RyzenicLabs has
  one, so the nav, the footer, the favicon and the apple-touch-icon use the official artwork from ryzeniclabs.com
  (`public/brand/`: `ryzeniclabs-mark.png` as published, `ryzeniclabs-mark-96.png` trimmed of its transparent
  margin and resized with sharp, and the site's own `favicon-32x32.png` and `apple-touch-icon.png` unchanged).
  The logo's cyan-to-violet gradient is brand artwork and exempt from the no-violet rule, which governs the
  palette tokens, covers and diagrams. The kit's `.mark` CSS stays in `system.css` unchanged (never edit the
  kit copy); no page uses it.

- **Trade word.** `start.mjs deal --trade "engineering blog"` stops with "names no trade", because the
  script reads only a fixed list. `devtool` is the nearest trade on it (the readers are developers), so the deal ran with `--trade devtool`.
- **Second palette, not the first.** The deal printed `soot-pale-lime` (near-black ground, lime
  accent) first, then `stone-blueprint`, then `green-black-bone`. The first has a dark ground, and the
  site's binding constraint is a **light default theme** (plan Global Constraints, spec §7). The kit
  allows the next palette when the first clashes with the client's own material, and here that material is the light default. `stone-blueprint` is the first light palette dealt. None of the three is
  violet, so no violet redeal was needed.
- **Fonts self-hosted.** `start.mjs css` prints Google Fonts links. The plan forbids a font CDN, so
  those links are dropped and the same faces are served from `public/fonts` (`@fontsource` 5.3.x
  latin woff2, OFL-1.1): display 500, text 400 and 500, and mono 400. That is four files, the kit's limit. The family
  names match the printed `:root` exactly (`src/styles/fonts.css`).
- **No main button in the nav.** The nav's links are exactly Articles, Topics, About and RSS (plan),
  so the bar has no `.btn--primary`. Its one action is the theme toggle: at the right end from
  1024 up, beside the menu button from 640 to 1023, and in the menu sheet under 640. The kit
  wants a primary button beside the menu on a tablet. That is not possible without a fifth link, and it is noted for Task 7.
- **Mega panel.** nav-mega's panel holds link columns and one picture card. The blog has no
  photographs for the card (the kit's rule: a picture part with no picture is dropped, never drawn),
  and `/topics/<t>/` exists only for topics with articles (Task 7). So `Base.astro` takes a
  `navTopics` prop and renders the Topics panel only when it is given. With no articles there is no
  panel.

## The palette tokens

The `:root` block exactly as `start.mjs css` printed it (in `src/styles/system.css` after the kit's file):

```css
:root {
  --p-bg: #dfdedb; --p-surface: #d3d2ce; --p-ink: #26251e; --p-muted: #5a5850;
  --p-accent: #2456d6; --p-accent-ink: #ffffff; --p-action: #2456d6; --p-action-ink: #ffffff;
  --p-inv-bg: #26251e; --p-inv-surface: #313029; --p-inv-ink: #dfdedb; --p-inv-muted: #9e9d99;
  --p-inv-accent: #dfdedb; --p-inv-accent-ink: #26251e; --p-inv-action: #dfdedb; --p-inv-action-ink: #26251e;
  --font-display: "Red Hat Display", system-ui, sans-serif;
  --font-text: "Red Hat Text", system-ui, sans-serif;
  --font-mono: "IBM Plex Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
  --display-weight: 500;
  --display-tracking: -0.025em;
  --display-tracking-xl: -0.035em;
}
```

**Two blog tokens** that the kit does not print, so covers and diagrams get solid hex values:

- `--p-line`: the kit's hairline (`--line` = ink at 11% over the ground) flattened to a solid colour. It is `#cbcac6` light and `#3a3933` dark.
- `--p-panel`: the light panel that diagrams sit on in both themes, bg mixed halfway to white: `#efefed`.

**The dark theme** comes from the kit's own mechanism. The deal prints no dark block, but every palette
carries its inverse set (`--p-inv-*`), which the kit uses for dark grounds (`.ground-inverse`, `nav--tone`).
The dark theme makes that inverse set the page palette and the light set the inverse. It uses the same hues and no
new colour, so no violet. Its accent is the inverse accent, the stone ink `#dfdedb`. In dark mode, links and the
focus ring are pale stone, as the kit sets them on its own dark grounds. It applies under
`@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }` and under `:root[data-theme="dark"]`,
with identical values in both. A test holds them equal.

`src/design/tokens.ts` mirrors all of this, and `test/tokens.test.ts` enforces it. Covers (Task 4) and the D2 theme (Task 6) read
colours only from `tokens`.

| Token | light | dark | contrast on bg (light / dark) |
|---|---|---|---|
| bg | `#dfdedb` | `#26251e` | |
| surface | `#d3d2ce` | `#313029` | |
| ink | `#26251e` | `#dfdedb` | 11.43 / 11.43 |
| muted | `#5a5850` | `#9e9d99` | 5.30 / 5.66 |
| accent | `#2456d6` | `#dfdedb` | 4.62 / 11.43 |
| accentInk | `#ffffff` | `#26251e` | 6.22 on accent / 11.43 on accent |
| line | `#cbcac6` | `#3a3933` | |
| panel | `#efefed` | `#efefed` | |

Fonts in `tokens.fonts`: heading `Red Hat Display` (`public/fonts/red-hat-display-latin-500-normal.woff2`), body
`Red Hat Text` (`public/fonts/red-hat-text-latin-400-normal.woff2`), mono `IBM Plex Mono`.

## Dealt for later pages (Task 7 uses these; do not deal them again)

- **Home hero:** `collage` (the measurements are in the deal output above and in `<skill>/assets/layout/heroes.json`). Build it from
  `<skill>/assets/layout/hero-collage.html`'s `<section class="hero …" data-enter>` only. The h1 is at most 3 lines and 48 characters.
  The art sits on span-6 start-7 at 628×716 (1440) on the lit ground (`sage`). The window is cut by the frame's right and bottom edges,
  with one small card over its lower-left corner. The hero lists `cursor-spotlight` as its own moment, grounds
  `topglow|dots|ruled`, and effects `grain-gradient|painterly-landscape|gradient-mesh|ruled-grounds`. The one effect and the
  CSS grounds are not dealt yet. Deal them in Task 7 with `<skill>/assets/backgrounds/pick.mjs` and per `effects-usage.md`.
- **Moments:** `pinned-chapters` and `liquid-type` (two, for a long Home). One page may use one. Mount them only as
  `references/moments.md` says. Never put a moment in the article reading column.
- **Close:** `close-word`, which goes in Base's `close` slot: `<div slot="close" class="closing__cta close--word">` with
  `h2#close-h`, one line, the main button and `p.close__word` RyzenicLabs. The placeholder home has it. The kit sizes
  the word for 8 letters, so page CSS sets it to `13vw` under 640px.
- **Rhythm** `space` (one ground). **Buttons** `solid`. **Mark** `dots`. **Nav** `nav-mega` (pass `navTopics`). **Footer** `footer-columns`.
- **Share image:** replaced in Task 7 (below).

## Dealt in Task 7

| Part | Result | Command | Why it fits |
|---|---|---|---|
| Home effect | **painterly-landscape** on the hero art frame (`data-fx` on `.hero__art`, mounted by `system.js`) | `node <skill>/scripts/effects.mjs pick --page software --palette light --slots hero --quiet --exclude <the no-UI effects> --seed 7d2c91 --history .taste-skill/effects-history.json` | A soft painted landscape behind the window reads as the lit sage ground with depth, and it never competes with the window's words. |
| Home grounds | latest **bg-mist**, topics **bg-dots**, statement plain | `node <skill>/assets/backgrounds/pick.mjs --type software --sections latest,topics,statement --mode light --effect --history .taste-skill/bg-history.json` | A mist under the cards and a dot field under the topic tiles part the sections without colour. The statement stands on the plain page for the liquid-type headline. |
| About hero | **split** (words on span-5, a picture on span-6 start-7, one float card lower left) | `node <skill>/assets/layout/deal.mjs --type software --has ui --history .taste-skill/layout-history.json` | The picture is a drawn review window, the checks every article passes, with the AI note as the float card. |
| About grounds | how **bg-dusk**, authors **bg-halo**, rules plain | `node <skill>/assets/backgrounds/pick.mjs --type software --sections how,authors,rules --mode light --history .taste-skill/bg-history.json` | The dusk tone holds the two-screen pinned section. A halo lights the author tile. |
| Moments placed | **liquid-type** on Home's statement h2 ("Each article answers one question"); **pinned-chapters** on About's "How it works" (4 steps, `--h: 2`) | the deal above | One moment per page. Neither sits in an article's reading column. |

- **Close word:** Base sets `footer .close__word` to `clamp(40px, 10.4vw, 156px)` at every width, which is 8/11 of the kit's size for the eleven letters of RyzenicLabs. This replaces the old `13vw` phone rule.
- **Windows:** the drawn windows and cards (`src/styles/windows.css`) restate the kit's demo `.d-win` and `.d-card`, because `demo.css` is never linked.
- **Share image:** `public/share.jpg` is the real Home hero at 1440×900, light theme, shot on 2026-12-17 from the root-path preview build of the published articles (no drafts), after the process copy was removed from Home and About.

## Cover style (Task 4)

Covers sit on the stone ground (`bg`) under a faint blueprint grid (`line`). Shapes are flat token fills (paper `panel`, blueprint `accent` and its `mix` tints, and `ink`) with thick ink outlines and a hard offset ink shadow.
Logos and emoji are stickers placed in the scene (paper outline, soft shadow, `url(#sticker)`) and keep their own colours. The tone is friendly-cartoony, like a technical drawing with stickers on it, never a diagram and never a title card (kit and rules: `tools/cover/README.md`).
