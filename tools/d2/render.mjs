/**
 * Renders D2 source to an SVG and a 2× PNG with the dealt theme (tools/d2/theme.mjs), the ELK
 * layout and the dealt body face (Red Hat Text).
 *
 * CLI: `npm run d2 -- <file.d2> [more.d2 ...] [--sketch]` writes <file>.svg and <file>.png (2×)
 * next to each source. Exits 1 on a D2 error and prints it with its line number.
 * Requires Node >= 22.18 (imports the site's TypeScript tokens and rasterizer directly).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { D2 } from '@terrastruct/d2';
import { tokens } from '../../src/design/tokens.ts';
import { FAMILY, FONT_FILES, toPng } from '../../src/covers/raster.ts';
import { d2Theme } from './theme.mjs';

const bytes = (p) => new Uint8Array(readFileSync(resolve(process.cwd(), p)));

let instance = null;
const d2 = () => (instance ??= new D2());

/** Stops the D2 worker so the process can exit. A later render starts a new one. */
export async function closeD2() {
  const d = instance;
  instance = null;
  if (d) await d.dispose();
}

/** D2 rejects with a JSON list of `{ errmsg: "index:<line>:<col>: <message>" }`; make it readable. */
function d2Error(e) {
  const raw = e instanceof Error ? e.message : String(e);
  let list;
  try {
    list = JSON.parse(raw);
  } catch {
    return new Error(`d2: ${raw}`);
  }
  const lines = (Array.isArray(list) ? list : [list]).map((x) => {
    const msg = String(x?.errmsg ?? x?.message ?? JSON.stringify(x));
    const m = msg.match(/^[^:\s]*:(\d+):(\d+):\s*(.*)$/s);
    return m ? `line ${m[1]}, column ${m[2]}: ${m[3]}` : msg;
  });
  return new Error(`d2: ${lines.join('\n')}`);
}

/**
 * D2 output that is not a theme colour code: sketch mode's streak textures are black or white at
 * low alpha. Repaint them with the ink and white tokens at the same opacity, so every colour in
 * the file is a token value. (Luminance masks use white/black; they are never painted and stay.)
 */
function tokenizeTextures(svg) {
  return svg.replace(/fill="rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)"/g, (all, r, g, b, a) => {
    const lum = (Number(r) + Number(g) + Number(b)) / 3;
    const colour = lum < 128 ? tokens.light.ink : tokens.light.accentInk;
    return `fill="${colour}" fill-opacity="${a}"`;
  });
}

/**
 * resvg cannot read the woff2 faces D2 embeds, so the copy that is rasterized names the TTF
 * families toPng loads. Layout was measured with the same faces (Red Hat Text 400/500; D2's mono,
 * Source Code Pro, and IBM Plex Mono share a 600/1000 advance), so the text fits the same boxes.
 */
function forRaster(svg) {
  // The dealt face first, then the bundled Noto fallbacks for glyphs its latin subset lacks.
  const body = FAMILY.body.split(/,\s*/).map((f) => `'${f}'`).join(',');
  return svg
    .replace(/font-family:\s*d2-[\w-]+-font-regular/g, `font-family:${body}`)
    .replace(/font-family:\s*d2-[\w-]+-font-(?:bold|semibold)/g, `font-family:${body};font-weight:500`)
    .replace(/font-family:\s*d2-[\w-]+-font-italic/g, `font-family:${body}`)
    .replace(/font-family:\s*d2-[\w-]+-font-mono[\w-]*/g, `font-family:'${tokens.fonts.mono}'`);
}

/** The outer viewBox width of a D2 SVG. */
export function svgWidth(svg) {
  const m = svg.match(/<svg\b[^>]*\bviewBox="\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+[\d.]+\s*"/);
  if (!m) throw new Error('d2: rendered SVG has no viewBox');
  return Number(m[1]);
}

/**
 * @param {string} source D2 source
 * @param {{ sketch?: boolean }} [opts]
 * @returns {Promise<{ svg: string; png: Buffer }>}
 */
export async function renderD2(source, opts = {}) {
  const regular = bytes(FONT_FILES.body);
  const medium = bytes(FONT_FILES.bodyMedium);
  let svg;
  try {
    svg = await d2().renderSVG(source, {
      layout: 'elk',
      sketch: Boolean(opts.sketch),
      ...d2Theme(tokens),
      fontRegular: regular,
      fontItalic: regular,
      fontBold: medium,
      fontSemibold: medium,
      pad: 40,
      noXMLTag: true,
    });
  } catch (e) {
    throw d2Error(e);
  }
  svg = tokenizeTextures(svg);
  const png = toPng(forRaster(svg), Math.round(svgWidth(svg) * 2));
  return { svg, png };
}

async function main(argv) {
  const sketch = argv.includes('--sketch');
  const files = argv.filter((a) => a !== '--sketch');
  if (!files.length) {
    console.error('usage: npm run d2 -- <file.d2> [more.d2 ...] [--sketch]');
    return 2;
  }
  let code = 0;
  try {
    for (const file of files) {
      const base = file.replace(/\.d2$/, '');
      try {
        const { svg, png } = await renderD2(readFileSync(file, 'utf8'), { sketch });
        writeFileSync(`${base}.svg`, svg);
        writeFileSync(`${base}.png`, png);
        console.log(`wrote ${base}.svg and ${base}.png (${svgWidth(svg) * 2}px wide)`);
      } catch (e) {
        console.error(`${file}: ${e.message}`);
        code = 1;
      }
    }
  } finally {
    await closeD2();
  }
  return code;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((c) => process.exit(c));
}
