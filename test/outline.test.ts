import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { DOMParser } from 'linkedom';
import { describe, expect, test } from 'vitest';
import { checkCover } from '../tools/cover/check.mjs';
import { fallbackCoverSvg } from '../src/covers/fallback';
import { outlineText } from '../src/covers/outline';
import { FONT_FILES, loadFont } from '../src/covers/raster';

const wrap = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900"><rect width="1600" height="900" fill="#dfdedb"/>${inner}</svg>`;
const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;

const pixels = (svg: string) =>
  new Resvg(svg, {
    font: { fontFiles: Object.values(FONT_FILES).map((f) => resolve(process.cwd(), f)), loadSystemFonts: false, defaultFontFamily: 'Red Hat Text' },
    logLevel: 'off',
  }).render().pixels;

/** Fraction of pixels whose channels differ by more than a small anti-aliasing tolerance. */
function diffRatio(a: string, b: string): number {
  const pa = pixels(a);
  const pb = pixels(b);
  expect(pa.length).toBe(pb.length);
  let bad = 0;
  for (let i = 0; i < pa.length; i += 4) {
    if (Math.max(...[0, 1, 2, 3].map((k) => Math.abs(pa[i + k] - pb[i + k]))) > 48) bad++;
  }
  return bad / (pa.length / 4);
}

/** x extent of every outline point inside the text groups (absolute coordinates only). */
function xRange(svg: string): [number, number] {
  const xs: number[] = [];
  for (const p of parse(svg).querySelectorAll('g path')) {
    for (const seg of (p.getAttribute('d') ?? '').match(/[MLQCZ][^MLQCZ]*/g) ?? []) {
      const v = seg.slice(1).trim().split(/[\s,]+/).filter(Boolean).map(Number).filter((n: number) => !Number.isNaN(n));
      for (let i = 0; i < v.length; i += 2) xs.push(v[i]);
    }
  }
  return [Math.min(...xs), Math.max(...xs)];
}

describe('outlineText', () => {
  const mixed = wrap(`
    <text x="100" y="200" font-family="IBM Plex Mono" font-size="40" fill="#26251e">let b = a;</text>
    <text x="100" y="300" font-family="Red Hat Display" font-weight="500" font-size="64" fill="#2456d6">Lifetime 2m</text>
    <g transform="translate(10 10)" font-family="Red Hat Text" font-size="32"><text x="100" y="400" fill="#5a5850">shop.example.com <tspan fill="#2456d6">lock 60s</tspan> \u{1F980}</text></g>`);

  test('leaves no text, still passes checkCover, and draws paths', () => {
    const out = outlineText(mixed);
    expect(out).not.toMatch(/<text|<tspan/);
    expect(checkCover(out)).toEqual([]);
    expect(parse(out).querySelectorAll('path').length).toBeGreaterThan(0);
    expect(out).toContain('translate(10 10)');
  });

  test('text-anchor middle and end align the outlines on x', () => {
    const size = 40;
    const str = 'move it';
    const font = loadFont(FONT_FILES.mono);
    const w = (font.layout(str).advanceWidth / font.unitsPerEm) * size;
    const at = (anchor: string) =>
      xRange(outlineText(wrap(`<text x="800" y="400" ${anchor} font-family="IBM Plex Mono" font-size="${size}">${str}</text>`)));
    const start = at('');
    const mid = at('text-anchor="middle"');
    const end = at('text-anchor="end"');
    expect(Math.abs(mid[0] - start[0] + w / 2)).toBeLessThan(2);
    expect(Math.abs(end[0] - start[0] + w)).toBeLessThan(2);
    // The ink sits inside the advance box, so it is centred / right-aligned on x within a side bearing.
    expect(Math.abs((mid[0] + mid[1]) / 2 - 800)).toBeLessThan(2);
    expect(Math.abs(end[1] - 800)).toBeLessThan(3);
  });

  test('renders the same as the live text (demo cover)', () => {
    const svg = readFileSync('tools/cover/examples/rust-ownership.svg', 'utf8');
    const out = outlineText(svg);
    expect(out).not.toMatch(/<text/);
    expect(diffRatio(svg, out)).toBeLessThan(0.01);
  });

  test('renders the same as the live text (fallback cover with a title)', () => {
    const svg = fallbackCoverSvg({ slug: 'tcp-handshakes', title: 'How TCP handshakes work', topic: 'networking' });
    const titled = svg.replace('</svg>', '<text x="800" y="450" text-anchor="middle" font-family="Red Hat Display" font-weight="500" font-size="72" letter-spacing="1" fill="#26251e">How TCP handshakes work</text></svg>');
    const out = outlineText(titled);
    expect(out).not.toMatch(/<text/);
    expect(diffRatio(titled, out)).toBeLessThan(0.01);
    expect(outlineText(svg)).toContain('<title>');
  });
});

describe('built covers', () => {
  test('the served cover.svg of the fixture with a cover has no text', () => {
    const svg = readFileSync('dist/articles/with-cover/cover.svg', 'utf8');
    expect(svg).not.toMatch(/<text|<tspan/);
    expect(checkCover(svg)).toEqual([]);
  });
});
