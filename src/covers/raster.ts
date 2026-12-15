import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import * as fontkit from 'fontkit';
import type { Font } from 'fontkit';
import { tokens } from '../design/tokens.ts';

/**
 * resvg cannot read woff2, so the dealt faces have TTF copies of the same @fontsource files in
 * src/covers/fonts (see tools/cover/README.md for sources). The paths follow tokens.fonts, so a
 * new deal that changes the woff2 names also changes these. Noto Sans and Noto Emoji
 * (src/covers/fonts/fallback) catch every glyph the latin subsets lack.
 */
const ttfOf = (woff2: string) => woff2.replace(/^public\/fonts\//, 'src/covers/fonts/').replace(/\.woff2$/, '.ttf');

export const FONT_FILES = {
  heading: ttfOf(tokens.fonts.headingFile),
  body: ttfOf(tokens.fonts.bodyFile),
  bodyMedium: 'src/covers/fonts/red-hat-text-latin-500-normal.ttf',
  mono: 'src/covers/fonts/ibm-plex-mono-latin-400-normal.ttf',
  sans: 'src/covers/fonts/fallback/NotoSans-Regular-subset.ttf',
  emoji: 'src/covers/fonts/fallback/NotoEmoji-Medium-subset.ttf',
} as const;

/** The font-family lists covers and OG cards use; the fallbacks follow the dealt face. */
export const FAMILY = {
  heading: `${tokens.fonts.heading}, Noto Sans, Noto Emoji`,
  body: `${tokens.fonts.body}, Noto Sans, Noto Emoji`,
} as const;

export type Face = 'heading' | 'body';

const abs = (p: string) => resolve(process.cwd(), p);
const fonts = new Map<string, Font>();
function font(path: string): Font {
  let f = fonts.get(path);
  if (!f) {
    f = fontkit.create(readFileSync(abs(path))) as Font;
    fonts.set(path, f);
  }
  return f;
}
/** A TTF from FONT_FILES (or any repo-relative path), parsed once. */
export const loadFont = font;
const stack = (face: Face) => [face === 'heading' ? FONT_FILES.heading : FONT_FILES.body, FONT_FILES.sans, FONT_FILES.emoji].map(font);

/** Code points that select or join glyphs but never draw one themselves. */
const invisible = (cp: number) =>
  cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0020 && cp <= 0xe007f) || cp === 0x20e3 || /\s/u.test(String.fromCodePoint(cp));

/** Characters in `text` that no font in the face's stack can draw (they would render as boxes). */
export function missingGlyphs(text: string, face: Face = 'heading'): string[] {
  const fs = stack(face);
  const out = new Set<string>();
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (invisible(cp)) continue;
    if (!fs.some((f) => f.hasGlyphForCodePoint(cp))) out.add(ch);
  }
  return [...out];
}

/** `text` with every undrawable character replaced by "?", so nothing renders as a box. */
export function drawable(text: string, face: Face = 'heading'): string {
  const missing = new Set(missingGlyphs(text, face));
  if (!missing.size) return text;
  return [...text].map((ch) => (missing.has(ch) ? '?' : ch)).join('');
}

/** Width of `text` in px at `size`, as resvg lays it out: runs per font, kerned, plus tracking (em). */
export function measureText(text: string, size: number, face: Face = 'heading', tracking = 0): number {
  const fs = stack(face);
  let width = 0;
  let run = '';
  let runFont: Font | null = null;
  const flush = () => {
    if (run && runFont) width += (runFont.layout(run).advanceWidth / runFont.unitsPerEm) * size;
    run = '';
  };
  let count = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    const f: Font = invisible(cp) && runFont ? runFont : (fs.find((x) => x.hasGlyphForCodePoint(cp)) ?? fs[0]);
    if (f !== runFont) {
      flush();
      runFont = f;
    }
    run += ch;
    count++;
  }
  flush();
  return width + Math.max(0, count - 1) * tracking * size;
}

const graphemes = (s: string) => [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(s)].map((g) => g.segment);

/**
 * Greedy word wrap to `maxWidth`, breaking a word that is wider than a line between graphemes.
 * More than `maxLines` lines: the last kept line ends with "…" and still fits.
 */
export function wrapText(
  text: string,
  opts: { size: number; maxWidth: number; maxLines: number; face?: Face; tracking?: number },
): string[] {
  const { size, maxWidth, maxLines, face = 'heading', tracking = 0 } = opts;
  const fits = (s: string) => measureText(s, size, face, tracking) <= maxWidth;
  const lines: string[] = [];
  let line = '';
  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (fits(joined)) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    if (fits(word)) {
      line = word;
      continue;
    }
    // An unbroken token wider than the line: cut it into line-wide pieces.
    let piece = '';
    for (const g of graphemes(word)) {
      if (piece && !fits(piece + g)) {
        lines.push(piece);
        piece = '';
      }
      piece += g;
    }
    line = piece;
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = graphemes(kept[maxLines - 1]);
  while (last.length && !fits(`${last.join('').trimEnd()}…`)) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last.join('').trimEnd()}…`;
  return kept;
}

/** Rasterize an SVG to PNG at `width` px wide with the dealt fonts and the bundled fallbacks only. */
export function toPng(svg: string, width: number): Buffer {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
    font: {
      fontFiles: Object.values(FONT_FILES).map(abs),
      loadSystemFonts: false,
      defaultFontFamily: tokens.fonts.body,
      sansSerifFamily: tokens.fonts.body,
      monospaceFamily: tokens.fonts.mono,
    },
    logLevel: 'off',
  });
  return resvg.render().asPng();
}
