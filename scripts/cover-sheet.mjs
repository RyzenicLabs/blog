// npm run covers:sheet: a contact sheet of the demo cover (at 1600 and at a 360px card), every
// fallback motif for two slugs, and two OG cards, written to shots/cover-sheet.png (gitignored).
// Read it after any change to the kit, the fallback or the OG card.
// Requires Node >= 22.18 (it imports the site's TypeScript modules directly).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fallbackCoverSvg } from '../src/covers/fallback.ts';
import { ogSvg } from '../src/covers/og.ts';
import { toPng } from '../src/covers/raster.ts';
import { sanitizeSvg } from '../src/covers/sanitize.ts';
import { MOTIFS } from '../src/motifs.ts';
import { tokens } from '../src/design/tokens.ts';

const DEMO = 'tools/cover/examples/rust-ownership.svg';
const OUT = process.argv[2] ?? 'shots/cover-sheet.png';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const uri = (png) => `data:image/png;base64,${png.toString('base64')}`;

const demo = sanitizeSvg(readFileSync(DEMO, 'utf8'));
const tiles = [{ label: 'demo: rust-ownership (1600)', png: toPng(demo, 800), w: 800, h: 450, span: 2 }];
tiles.push({ label: 'demo at 360px card width', png: toPng(demo, 360), w: 360, h: 203, span: 1 });
const slugs = ['tcp-handshakes', 'why-caches-lie'];
for (const motif of MOTIFS)
  for (const slug of slugs)
    tiles.push({ label: `${motif} · ${slug}`, png: toPng(fallbackCoverSvg({ slug, title: slug, topic: 'networking', motif }), 380), w: 380, h: 214, span: 1 });
tiles.push({
  label: 'OG: demo, long title',
  png: toPng(ogSvg({ title: 'Ownership in Rust: why the borrow checker says no, and how to make it say yes', topicLabel: 'Software design', coverSvg: demo }), 600),
  w: 600, h: 315, span: 2,
});
tiles.push({
  label: 'OG: fallback, non-ASCII title',
  png: toPng(ogSvg({ title: 'Naïve retries – and why 🔁 fails', topicLabel: 'Distributed systems', coverSvg: fallbackCoverSvg({ slug: 'naive-retries', title: 'x', topic: 'distributed-systems' }) }), 600),
  w: 600, h: 315, span: 2,
});

// Simple row packing: 4 units per row, a unit is 400px wide.
const UNIT = 400;
const GAP = 24;
const LABEL = 34;
let x = GAP;
let y = GAP;
let rowH = 0;
let body = '';
for (const t of tiles) {
  const wUnits = t.span * UNIT + (t.span - 1) * GAP;
  if (x + wUnits > 4 * (UNIT + GAP)) {
    x = GAP;
    y += rowH + GAP;
    rowH = 0;
  }
  body += `<image x="${x}" y="${y}" width="${t.w}" height="${t.h}" href="${uri(t.png)}"/>`;
  body += `<text x="${x}" y="${y + t.h + 24}" font-family="${tokens.fonts.body}" font-size="18" fill="${tokens.light.muted}">${esc(t.label)}</text>`;
  rowH = Math.max(rowH, t.h + LABEL);
  x += wUnits + GAP;
}
const width = 4 * (UNIT + GAP) + GAP;
const height = y + rowH + GAP;
const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${tokens.light.panel}"/>${body}</svg>`;
mkdirSync('shots', { recursive: true });
writeFileSync(OUT, toPng(sheet, width));
console.log(`wrote ${OUT} (${width}×${height}, ${tiles.length} tiles)`);
