// checkCover(svg): string[] — every rule a cover.svg must meet (plan Task 4). Empty when clean.
// scripts/validate-content.mjs runs it on each article's cover.svg before every build, and the
// cover CLI prints it after a render. The security rules are the allow-list in policy.mjs, which
// src/covers/sanitize.ts also applies to every served cover.
import { DOMParser } from 'linkedom';
import { audit } from './policy.mjs';

export const VIEWBOX = '0 0 1600 900';
export const MAX_BYTES = 400 * 1024;
export const MIN_TEXT_PX = 28;

const COLOR_ATTRS = ['fill', 'stroke', 'stop-color', 'flood-color', 'lighting-color', 'color'];
const TEXT_TAGS = new Set(['text', 'tspan', 'textpath']);

// CSS named colours whose hue can fall near 250°–300°; the maths decides, the list only resolves names.
const NAMED = {
  violet: '#ee82ee', purple: '#800080', fuchsia: '#ff00ff', magenta: '#ff00ff', darkmagenta: '#8b008b',
  orchid: '#da70d6', mediumorchid: '#ba55d3', darkorchid: '#9932cc', darkviolet: '#9400d3',
  blueviolet: '#8a2be2', mediumpurple: '#9370db', rebeccapurple: '#663399', indigo: '#4b0082',
  plum: '#dda0dd', thistle: '#d8bfd8', lavender: '#e6e6fa', slateblue: '#6a5acd',
  mediumslateblue: '#7b68ee', darkslateblue: '#483d8b',
};

/** @returns {[number, number, number] | null} r, g, b in 0–255 */
function rgbOf(value) {
  const v = value.trim().toLowerCase();
  if (NAMED[v]) return rgbOf(NAMED[v]);
  let m = v.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h.slice(0, 3)].map((c) => c + c).join('');
    else if (h.length === 6 || h.length === 8) h = h.slice(0, 6);
    else return null;
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  m = v.match(/^rgba?\(([^)]*)\)$/);
  if (m) {
    const parts = m[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3);
    if (parts.length < 3) return null;
    return parts.map((p) => (p.endsWith('%') ? (parseFloat(p) * 255) / 100 : parseFloat(p)));
  }
  m = v.match(/^hsla?\(([^)]*)\)$/);
  if (m) {
    const [h, s, l] = m[1].split(/[\s,/]+/).filter(Boolean).map((p) => parseFloat(p));
    return hslToRgb(h, s / 100, l / 100);
  }
  return null;
}

function hslToRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/** HSL hue (0–360) and saturation (0–1) of an RGB colour. */
export function hueSat([r, g, b]) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const d = max - min;
  const l = (max + min) / 2;
  if (d === 0) return { h: 0, s: 0 };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === R) h = ((G - B) / d) % 6;
  else if (max === G) h = (B - R) / d + 2;
  else h = (R - G) / d + 4;
  h = (h * 60 + 360) % 360;
  return { h, s };
}

/** True when the colour is in the forbidden violet band: hue 250°–300° at saturation ≥ 25%. */
export function isViolet(value) {
  const rgb = rgbOf(value);
  if (!rgb || rgb.some((n) => !Number.isFinite(n))) return false;
  const { h, s } = hueSat(rgb);
  return h >= 250 && h <= 300 && s >= 0.25;
}

/** Every colour-looking token in a CSS or attribute string. */
function colorsIn(text) {
  return text.match(/#[0-9a-f]{3,8}\b|(?:rgba?|hsla?)\([^)]*\)|\b[a-z]+\b/gi) ?? [];
}

function styleDecls(style) {
  const out = {};
  for (const part of style.split(';')) {
    const i = part.indexOf(':');
    if (i > 0) out[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
  }
  return out;
}

function insideAsset(el) {
  for (let p = el; p && p.nodeType === 1; p = p.parentNode) if (p.hasAttribute?.('data-asset')) return true;
  return false;
}

/** Effective font size in px, following inheritance; SVG's default is 16px. */
function fontSize(el) {
  const own = el.getAttribute('font-size') ?? styleDecls(el.getAttribute('style') ?? '')['font-size'];
  const parent = el.parentNode && el.parentNode.nodeType === 1 ? fontSize(el.parentNode) : 16;
  if (!own) return parent;
  const m = String(own).trim().match(/^(-?[\d.]+)\s*(px|pt|em|rem|%)?$/i);
  if (!m) return parent;
  const n = parseFloat(m[1]);
  switch ((m[2] ?? 'px').toLowerCase()) {
    case 'pt': return (n * 4) / 3;
    case 'em': return n * parent;
    case 'rem': return n * 16;
    case '%': return (n / 100) * parent;
    default: return n;
  }
}

/**
 * @param {string} svg the cover file's contents
 * @returns {string[]} problems, empty when the cover is clean
 */
export function checkCover(svg) {
  const problems = [];
  const add = (p) => problems.includes(p) || problems.push(p);
  const bytes = Buffer.byteLength(svg, 'utf8');
  if (bytes > MAX_BYTES) add(`file is ${Math.round(bytes / 1024)} KB, over the 400 KB limit`);

  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  if (!root || root.localName?.toLowerCase() !== 'svg') return [...problems, 'not an SVG document (root is not <svg>)'];
  const vb = (root.getAttribute('viewBox') ?? '').trim().split(/[\s,]+/).join(' ');
  if (vb !== VIEWBOX) add(`viewBox must be "${VIEWBOX}" (found "${vb || 'none'}")`);

  // Security: the shared allow-list (tools/cover/policy.mjs), the same one sanitizeSvg applies.
  audit(root, { onElement: (_el, msg) => add(msg), onAttr: (_el, _name, msg) => add(msg) });

  for (const el of [root, ...root.querySelectorAll('*')]) {
    const tag = el.localName.toLowerCase();
    const asset = insideAsset(el);
    for (const { name, value } of [...el.attributes]) {
      const n = name.trim().toLowerCase();
      if (n === 'style' || COLOR_ATTRS.includes(n)) {
        if (asset) continue;
        const values = n === 'style'
          ? Object.entries(styleDecls(value)).filter(([k]) => COLOR_ATTRS.includes(k)).map(([, v]) => v)
          : [value];
        for (const c of values.flatMap(colorsIn)) if (isViolet(c)) add(`violet ${n} ${c} on <${el.localName}> (hue 250°–300°, saturation ≥ 25%)`);
      }
    }
    if (tag === 'style') {
      const css = el.textContent ?? '';
      if (!asset) for (const c of colorsIn(css)) if (isViolet(c)) add(`violet colour ${c} in <style>`);
    }
    // Only the element's own text nodes: a <text> holding sized <tspan>s is judged by the tspans.
    const ownText = TEXT_TAGS.has(tag)
      ? [...el.childNodes].filter((c) => c.nodeType === 3).map((c) => c.textContent).join('').trim()
      : '';
    if (ownText) {
      const px = fontSize(el);
      if (px < MIN_TEXT_PX) add(`text "${ownText.slice(0, 30)}" is ${Math.round(px * 10) / 10}px, under ${MIN_TEXT_PX}px`);
    }
  }
  return problems;
}
