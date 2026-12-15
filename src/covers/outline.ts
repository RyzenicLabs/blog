import { DOMParser } from 'linkedom';
import type { Font } from 'fontkit';
import { SVG_NS } from '../../tools/cover/policy.mjs';
import { tokens } from '../design/tokens.ts';
import { FONT_FILES, loadFont } from './raster.ts';

/**
 * A cover is shown with <img>, and an SVG loaded as an image cannot use the page's web fonts, so
 * its <text> would fall back to a serif. outlineText replaces every <text> with a <g> of <path>
 * outlines drawn from the same TTF faces toPng uses (the dealt faces first, then Noto Sans and
 * Noto Emoji for glyphs they lack), so the cover looks the same in every browser and in the PNG.
 *
 * Honoured: font-family / font-size / font-weight / text-anchor / letter-spacing (attribute or
 * style, inherited from ancestors), x / y / dx / dy on the text and its <tspan>s (first value
 * only), fill / opacity / stroke and the like (kept as attributes on the <g>, overridable per
 * tspan), and transforms (the <g> keeps the text's own transform, ancestors stay untouched).
 * Not honoured: CSS classes, rotate, textLength, textPath geometry (its text is laid out flat),
 * baseline shifts other than dominant-baseline middle / central.
 */

const MIN_WEIGHT_BOLD = 600;

type Style = { family: string; size: number; weight: number; anchor: string; spacing: number; baseline: string };
type Run = { text: string; style: Style; paint: Record<string, string>; x?: number; y?: number; dx: number; dy: number };

/** Attributes that only matter for laying text out; they are consumed, not copied to the <g>. */
const TEXT_ONLY = new Set(
  `x y dx dy rotate textLength lengthAdjust text-anchor dominant-baseline alignment-baseline baseline-shift font-family
  font-size font-weight font-style font-variant font-stretch letter-spacing word-spacing text-decoration writing-mode
  direction unicode-bidi white-space xml:space`.split(/\s+/),
);
const PAINT = ['fill', 'fill-opacity', 'opacity', 'stroke', 'stroke-width', 'stroke-opacity'];

function decls(style: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (style ?? '').split(';')) {
    const i = part.indexOf(':');
    if (i > 0) out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
  }
  return out;
}
const prop = (el: Element, name: string): string | undefined => decls(el.getAttribute('style'))[name] ?? el.getAttribute(name) ?? undefined;
const num = (v: string | undefined): number | undefined => {
  const m = v?.trim().match(/^[-+]?(\d*\.)?\d+(e[-+]?\d+)?/i);
  return m ? parseFloat(m[0]) : undefined;
};
/** A length as px; `em` is relative to `size`. */
function length(v: string | undefined, size: number): number | undefined {
  const n = num(v);
  if (n === undefined) return undefined;
  if (/em\s*$/i.test(v!)) return n * size;
  if (/pt\s*$/i.test(v!)) return (n * 4) / 3;
  return n;
}

function resolveStyle(el: Element, parent: Style): Style {
  const family = prop(el, 'font-family') ?? parent.family;
  const sizeRaw = prop(el, 'font-size');
  let size = parent.size;
  if (sizeRaw) {
    const n = num(sizeRaw);
    if (n !== undefined) size = /%\s*$/.test(sizeRaw) ? (n / 100) * parent.size : /em\s*$/i.test(sizeRaw) ? n * parent.size : length(sizeRaw, parent.size)!;
  }
  const w = prop(el, 'font-weight');
  const weight = w === 'bold' ? 700 : w === 'normal' ? 400 : (num(w) ?? parent.weight);
  const spacingRaw = prop(el, 'letter-spacing');
  return {
    family,
    size,
    weight,
    anchor: prop(el, 'text-anchor') ?? parent.anchor,
    spacing: spacingRaw === 'normal' ? 0 : (length(spacingRaw, size) ?? parent.spacing),
    baseline: prop(el, 'dominant-baseline') ?? parent.baseline,
  };
}

const ROOT_STYLE: Style = { family: '', size: 16, weight: 400, anchor: 'start', spacing: 0, baseline: 'auto' };

/** Font stack for a style: the first dealt family the list names, then the Noto fallbacks. */
function stackFor(style: Style, bold: boolean): Font[] {
  const families = style.family.split(',').map((f) => f.trim().replace(/^['"]|['"]$/g, '').toLowerCase());
  let primary = FONT_FILES.body as string;
  for (const f of families) {
    if (f === tokens.fonts.heading.toLowerCase()) primary = FONT_FILES.heading;
    else if (f === tokens.fonts.body.toLowerCase()) primary = bold ? FONT_FILES.bodyMedium : FONT_FILES.body;
    else if (f === tokens.fonts.mono.toLowerCase() || f === 'monospace') primary = FONT_FILES.mono;
    else if (f === 'noto sans' || f === 'sans-serif' || f === 'serif' || f === 'system-ui') primary = f === 'noto sans' ? FONT_FILES.sans : FONT_FILES.body;
    else continue;
    break;
  }
  return [primary, FONT_FILES.sans, FONT_FILES.emoji].map((p) => loadFont(p));
}

const invisible = (cp: number) =>
  cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0xe0020 && cp <= 0xe007f) || cp === 0x20e3 || /\s/u.test(String.fromCodePoint(cp));

type Piece = { d: string; width: number };
const r = (n: number) => String(Math.round(n * 100) / 100);

/** Lay `run` out from a pen at (0, 0): path data relative to the baseline origin, and the advance. */
function layout(text: string, style: Style): Piece {
  const fs = stackFor(style, style.weight >= MIN_WEIGHT_BOLD || style.weight >= 500);
  const segments: Array<{ font: Font; text: string }> = [];
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    const last = segments[segments.length - 1];
    const f = invisible(cp) && last ? last.font : (fs.find((x) => x.hasGlyphForCodePoint(cp)) ?? fs[0]);
    if (last && last.font === f) last.text += ch;
    else segments.push({ font: f, text: ch });
  }
  let pen = 0;
  let d = '';
  for (const seg of segments) {
    const k = style.size / seg.font.unitsPerEm;
    const run = seg.font.layout(seg.text);
    run.glyphs.forEach((g, i) => {
      const p = run.positions[i];
      const ox = pen + p.xOffset * k;
      const oy = -p.yOffset * k;
      const pt = (x: number, y: number) => `${r(ox + x * k)} ${r(oy - y * k)}`;
      for (const c of g.path.commands) {
        const a = c.args as number[];
        if (c.command === 'moveTo') d += `M${pt(a[0], a[1])}`;
        else if (c.command === 'lineTo') d += `L${pt(a[0], a[1])}`;
        else if (c.command === 'quadraticCurveTo') d += `Q${pt(a[0], a[1])} ${pt(a[2], a[3])}`;
        else if (c.command === 'bezierCurveTo') d += `C${pt(a[0], a[1])} ${pt(a[2], a[3])} ${pt(a[4], a[5])}`;
        else if (c.command === 'closePath') d += 'Z';
      }
      pen += p.xAdvance * k + style.spacing;
    });
  }
  return { d, width: pen };
}

/** Text runs in document order, whitespace collapsed as SVG does by default. */
function collect(el: Element, parent: Style, paint: Record<string, string>, runs: Run[], isRoot: boolean) {
  const style = resolveStyle(el, parent);
  const own = { ...paint };
  if (!isRoot) for (const p of PAINT) if (el.getAttribute(p) !== null) own[p] = el.getAttribute(p)!;
  const first1 = (v: string | null) => num(v?.trim().split(/[\s,]+/)[0]);
  for (const child of [...el.childNodes]) {
    if (child.nodeType === 3) {
      const text = (child.textContent ?? '').replace(/\s+/g, ' ');
      if (!text) continue;
      runs.push({ text, style, paint: own, dx: 0, dy: 0 });
    } else if (child.nodeType === 1) {
      const c = child as Element;
      const before = runs.length;
      collect(c, style, own, runs, false);
      if (runs.length > before) {
        const run = runs[before];
        const tag = c.localName.toLowerCase();
        if (tag === 'tspan') {
          run.x = first1(c.getAttribute('x')) ?? run.x;
          run.y = first1(c.getAttribute('y')) ?? run.y;
          run.dx += first1(c.getAttribute('dx')) ?? 0;
          run.dy += first1(c.getAttribute('dy')) ?? 0;
        }
      }
    }
  }
}

function outlineOne(doc: Document, text: Element, parentStyle: Style): Element | null {
  const runs: Run[] = [];
  collect(text, parentStyle, {}, runs, true);
  // Collapse whitespace across runs, trimming the ends of the whole text.
  let prevSpace = true;
  for (const run of runs) {
    run.text = run.text.replace(/^ /, prevSpace ? '' : ' ');
    prevSpace = run.text.endsWith(' ');
  }
  for (let i = runs.length - 1; i >= 0; i--) {
    runs[i].text = runs[i].text.replace(/ $/, '');
    if (runs[i].text) break;
  }
  const live = runs.filter((x) => x.text);

  const g = doc.createElementNS(SVG_NS, 'g');
  for (const { name, value } of [...text.attributes]) {
    if (!TEXT_ONLY.has(name.trim().toLowerCase()) && name !== 'style') g.setAttribute(name, value);
  }
  const keep = Object.entries(decls(text.getAttribute('style'))).filter(([k]) => !TEXT_ONLY.has(k));
  if (keep.length) g.setAttribute('style', keep.map(([k, v]) => `${k}:${v}`).join(';'));
  if (!live.length) return g;

  let x = first1(text.getAttribute('x')) ?? 0;
  let y = first1(text.getAttribute('y')) ?? 0;
  // Split into chunks: a new absolute x starts a new anchored chunk.
  const chunks: Run[][] = [];
  for (const run of live) {
    if (run.x !== undefined || !chunks.length) chunks.push([]);
    chunks[chunks.length - 1].push(run);
  }
  function first1(v: string | null) {
    return num(v?.trim().split(/[\s,]+/)[0]);
  }
  for (const chunk of chunks) {
    if (chunk[0].x !== undefined) x = chunk[0].x;
    if (chunk[0].y !== undefined) y = chunk[0].y;
    const pieces = chunk.map((run) => layout(run.text, run.style));
    const total = pieces.reduce((s, p, i) => s + p.width + chunk[i].dx, 0);
    const anchor = chunk[0].style.anchor;
    // resvg does not count the trailing letter-space when anchoring.
    const trail = chunk[chunk.length - 1].style.spacing;
    let pen = x - (anchor === 'middle' ? (total - trail) / 2 : anchor === 'end' ? total - trail : 0);
    chunk.forEach((run, i) => {
      pen += run.dx;
      y += run.dy;
      const base = run.style.baseline === 'middle' || run.style.baseline === 'central' ? run.style.size * 0.35 : 0;
      const path = doc.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', pieces[i].d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_m, a, b) => `${r(parseFloat(a) + pen)} ${r(parseFloat(b) + y + base)}`));
      // Paint a tspan set differently from the text itself.
      for (const [k, v] of Object.entries(run.paint)) if (text.getAttribute(k) !== v) path.setAttribute(k, v);
      g.appendChild(path);
      pen += pieces[i].width;
    });
    x = pen;
  }
  return g;
}

/** `svg` with every <text> turned into path outlines in the dealt faces. */
export function outlineText(svg: string): string {
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement as unknown as Element;
  const texts = [...root.querySelectorAll('text')].filter((t) => !t.parentElement?.closest('text'));
  if (!texts.length) return svg;
  for (const text of texts) {
    // Inherited text properties come from the ancestors, outermost first.
    const chain: Element[] = [];
    for (let p = text.parentElement; p; p = p.parentElement) chain.unshift(p);
    let inherited = ROOT_STYLE;
    for (const a of chain) inherited = resolveStyle(a, inherited);
    const g = outlineOne(doc as unknown as Document, text, inherited);
    if (g) text.replaceWith(g);
    else text.remove();
  }
  return root.toString();
}
