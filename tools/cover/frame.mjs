// frame(opts): the cover canvas. 1600×900, a safe zone that survives every crop (cards, the 1200×630
// OG card, the 360px card), the token palette for grounds and shapes, a few shared defs, a
// hand-drawn line helper, and wrap(), which outputs the complete SVG. Colours come only from
// src/design/tokens.ts (light theme): covers are one picture in both site themes.
//
// Requires Node >= 22.18 (native TypeScript type stripping) to import tokens.ts outside Vite.
import rough from 'roughjs';
import { tokens } from '../../src/design/tokens.ts';

export const WIDTH = 1600;
export const HEIGHT = 900;
export const SAFE = Object.freeze({ x: 96, y: 72, w: 1408, h: 756 });

const hex = (n) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

/** Mix two token colours: t = 0 gives `a`, t = 1 gives `b`. Tints stay inside the token hues. */
export function mix(a, b, t) {
  const A = rgb(a);
  const B = rgb(b);
  return `#${A.map((v, i) => hex(v + (B[i] - v) * t)).join('')}`;
}

const round = (d) => d.replace(/-?\d+\.\d+/g, (n) => String(Math.round(parseFloat(n) * 10) / 10));

/**
 * Hand-drawn shapes from roughjs, as SVG <path> strings (seeded, so a cover re-renders identically).
 * kind: 'line' | 'rectangle' | 'ellipse' | 'circle' | 'linearPath' | 'polygon' | 'arc' | 'curve' | 'path'
 */
export function sketch(kind, args, options = {}) {
  const gen = rough.generator();
  const drawable = gen[kind](...args, { seed: 7, roughness: 1.1, bowing: 0.8, ...options });
  return gen
    .toPaths(drawable)
    .map((p) => {
      const fill = p.fill && p.fill !== 'none' ? p.fill : 'none';
      return `<path d="${round(p.d)}" fill="${fill}" stroke="${p.stroke}" stroke-width="${p.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>`;
    })
    .join('');
}

/**
 * @param {{ theme?: 'light' }} [opts]
 */
export function frame(opts = {}) {
  if (opts.theme && opts.theme !== 'light') throw new Error('covers have one theme: light');
  const palette = { ...tokens.light };
  // Shared defs: `sticker` gives a logo or emoji a panel-coloured outline and a soft ink shadow,
  // `shadow` is the same shadow alone for shapes.
  const defs = `<defs>
<filter id="sticker" x="-20%" y="-20%" width="140%" height="140%" color-interpolation-filters="sRGB">
<feMorphology in="SourceAlpha" operator="dilate" radius="7" result="grow"/>
<feFlood flood-color="${palette.panel}"/><feComposite in2="grow" operator="in" result="edge"/>
<feGaussianBlur in="grow" stdDeviation="6" result="blur"/><feOffset in="blur" dx="0" dy="10" result="drop"/>
<feFlood flood-color="${palette.ink}" flood-opacity="0.22"/><feComposite in2="drop" operator="in" result="shade"/>
<feMerge><feMergeNode in="shade"/><feMergeNode in="edge"/><feMergeNode in="SourceGraphic"/></feMerge>
</filter>
<filter id="shadow" x="-20%" y="-20%" width="140%" height="150%" color-interpolation-filters="sRGB">
<feGaussianBlur in="SourceAlpha" stdDeviation="8"/><feOffset dx="0" dy="12" result="b"/>
<feFlood flood-color="${palette.ink}" flood-opacity="0.18"/><feComposite in2="b" operator="in"/>
<feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
</filter>
</defs>`;
  return {
    width: WIDTH,
    height: HEIGHT,
    safe: { ...SAFE },
    palette,
    defs,
    /** The complete cover: the stone ground, the shared defs, then `inner`. */
    wrap(inner) {
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">${defs}<rect width="${WIDTH}" height="${HEIGHT}" fill="${palette.bg}"/>${inner}</svg>`;
    },
  };
}
