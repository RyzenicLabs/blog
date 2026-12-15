import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { codePalettes } from '../src/design/shiki';
import { tokens } from '../src/design/tokens';

const css = readFileSync('src/styles/system.css', 'utf8');

// Each Palette key and the custom property it mirrors.
const PROPS = {
  bg: '--p-bg',
  surface: '--p-surface',
  ink: '--p-ink',
  muted: '--p-muted',
  accent: '--p-accent',
  accentInk: '--p-accent-ink',
  line: '--p-line',
  panel: '--p-panel',
} as const;

function decls(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

/** Body of the first `selector {` block found at or after `from`. */
function block(selector: string, from = 0): string {
  const at = css.indexOf(selector + ' {', from);
  if (at < 0) throw new Error(`no block for ${selector}`);
  const open = css.indexOf('{', at);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

// The dealt block and the blog's additions come after this marker; the kit's own defaults before it.
const DEALT = css.indexOf('dealt: node');
function lightDecls(): Record<string, string> {
  if (DEALT < 0) throw new Error('no dealt marker in system.css');
  const out: Record<string, string> = {};
  for (const m of css.slice(DEALT).matchAll(/(?:^|\n):root \{([^}]*)\}/g)) Object.assign(out, decls(m[1]));
  return out;
}
function darkDecls(): Record<string, string> {
  return decls(block(':root[data-theme="dark"]', DEALT));
}
function darkMediaDecls(): Record<string, string> {
  const at = css.indexOf('@media (prefers-color-scheme: dark)', DEALT);
  if (at < 0) throw new Error('no prefers-color-scheme block');
  return decls(block(':root:not([data-theme="light"])', at));
}

const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
function hsl(s: string): { h: number; s: number } {
  const [r, g, b] = hex(s).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0 };
  const sat = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s: sat * 100 };
}
function luminance(s: string): number {
  const [r, g, b] = hex(s).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe.each([
  ['light', () => tokens.light, lightDecls],
  ['dark', () => tokens.dark, darkDecls],
] as const)('%s palette', (_name, palette, read) => {
  test('every token equals its CSS custom property', () => {
    const d = read();
    for (const [key, prop] of Object.entries(PROPS)) {
      const value = palette()[key as keyof typeof PROPS];
      expect(value, key).toMatch(/^#[0-9a-f]{6}$/);
      expect(d[prop]?.toLowerCase(), `${prop}`).toBe(value);
    }
  });

  test('no token is violet or lavender', () => {
    for (const [key, value] of Object.entries(palette())) {
      const { h, s } = hsl(value);
      expect(h >= 250 && h <= 300 && s >= 25, `${key} ${value} h=${h.toFixed(0)} s=${s.toFixed(0)}`).toBe(false);
    }
  });

  test('ink and muted reach 4.5:1 on bg', () => {
    const p = palette();
    expect(contrast(p.ink, p.bg)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(p.muted, p.bg)).toBeGreaterThanOrEqual(4.5);
  });
});

test('the prefers-color-scheme block matches the data-theme=dark block', () => {
  expect(darkMediaDecls()).toEqual(darkDecls());
});

test('no colour in the dealt and theme blocks is violet or lavender', () => {
  for (const m of css.slice(DEALT).matchAll(/#[0-9a-fA-F]{6}\b/g)) {
    const { h, s } = hsl(m[0].toLowerCase());
    expect(h >= 250 && h <= 300 && s >= 25, m[0]).toBe(false);
  }
});

test('fonts name the dealt pairing', () => {
  const d = lightDecls();
  expect(d['--font-display']).toContain(`"${tokens.fonts.heading}"`);
  expect(d['--font-text']).toContain(`"${tokens.fonts.body}"`);
  expect(d['--font-mono']).toContain(`"${tokens.fonts.mono}"`);
  expect(() => readFileSync(tokens.fonts.headingFile)).not.toThrow();
  expect(() => readFileSync(tokens.fonts.bodyFile)).not.toThrow();
});

describe('code themes (src/design/shiki.ts)', () => {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lum = (h: string) => {
    const [r, g, b] = rgb(h).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const hueSat = (h: string) => {
    const [r, g, b] = rgb(h);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (d === 0) return [0, 0];
    const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    let hue = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [hue * 60, s];
  };
  test.each(['light', 'dark'] as const)('%s: every token colour reaches 4.5:1 on the block and none is violet', (mode) => {
    const { bg, ...colours } = codePalettes[mode];
    for (const [name, c] of Object.entries(colours)) {
      expect(contrast(c, bg), `${mode} ${name}`).toBeGreaterThanOrEqual(4.5);
      const [h, s] = hueSat(c);
      expect(h >= 250 && h <= 300 && s >= 0.25, `${mode} ${name} is violet`).toBe(false);
    }
  });
});
