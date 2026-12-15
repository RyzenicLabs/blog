import { existsSync, readFileSync } from 'node:fs';
import { imageSize } from 'image-size';
import { DOMParser } from 'linkedom';
import { describe, expect, test } from 'vitest';
import { checkCover } from '../tools/cover/check.mjs';
import { fallbackCoverSvg, TOPIC_MOTIF } from '../src/covers/fallback';
import { ogSvg, OG_TEXT } from '../src/covers/og';
import { fnv1a, mulberry32 } from '../src/covers/prng';
import { measureText, missingGlyphs, toPng } from '../src/covers/raster';
import { sanitizeSvg } from '../src/covers/sanitize';
import { MOTIFS } from '../src/motifs';
import { TOPICS, type TopicId } from '../src/topics';

const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
const base = { slug: 'tcp-handshakes', title: 'How TCP handshakes work', topic: 'networking' as TopicId };

describe('prng', () => {
  test('fnv1a is the 32-bit FNV-1a hash', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
    expect(fnv1a('a')).toBe(0xe40c292c);
  });
  test('mulberry32 is deterministic and in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 100; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v >= 0 && v < 1).toBe(true);
    }
  });
});

describe('sanitizeSvg', () => {
  const dirty = `<?xml version="1.0"?><!DOCTYPE svg><svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1600 900">
    <script>alert(1)</script><SCRIPT>alert(2)</SCRIPT>
    <rect id="a" width="10" height="10" onload="alert(3)" onClick="x()"/>
    <image href="https://evil.example/x.png" width="1" height="1"/>
    <use xlink:href="http://evil.example/s.svg#a"/>
    <foreignObject><div>hi</div></foreignObject>
    <use href="#a"/><image href="data:image/png;base64,AAAA" width="1" height="1"/>
    <rect style="fill: url(https://evil.example/p.svg#g)" width="1" height="1"/>
  </svg>`;
  const out = sanitizeSvg(dirty);
  test('strips scripts, handlers, external refs and foreignObject', () => {
    expect(out).not.toMatch(/<script/i);
    expect(out).not.toMatch(/\son\w+=/i);
    expect(out).not.toContain('evil.example');
    expect(out).not.toContain('foreignObject');
  });
  test('keeps # and data: refs', () => {
    expect(out).toContain('href="#a"');
    expect(out).toContain('href="data:image/png;base64,AAAA"');
  });
  test('the result passes the security checks', () => {
    const problems = checkCover(out).filter((p) => !p.includes('text'));
    expect(problems).toEqual([]);
  });
  test('forces the 1600×900 viewBox', () => {
    const r = parse(sanitizeSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>'));
    expect(r.getAttribute('viewBox')).toBe('0 0 1600 900');
  });
});

const XHTML = 'http://www.w3.org/1999/xhtml';
/** Namespace and name tricks from the Task 4 review: each must be removed and each must be flagged. */
const BYPASSES: Array<[string, string, string]> = [
  ['an SVG-namespace <s:script>', '<s:script xmlns:s="http://www.w3.org/2000/svg">alert(1)</s:script>', 'alert'],
  ['an XHTML <iframe src=javascript:>', `<iframe xmlns="${XHTML}" src="javascript:alert(1)"></iframe>`, 'javascript'],
  ['an <html:script>', `<html:script xmlns:html="${XHTML}">alert(1)</html:script>`, 'alert'],
  ['q:href bound to xlink', '<use xmlns:q="http://www.w3.org/1999/xlink" q:href="javascript:alert(1)"/>', 'javascript'],
  ['<set attributeName=" href">', '<set attributeName=" href" to="javascript:alert(1)"/>', 'javascript'],
  ['a CSS-escaped external url()', '<rect width="9" height="9" style="fill: u\\72l(https://evil.example/x)"/>', 'evil.example'],
];
const coverWith = (inner: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900"><rect width="1600" height="900" fill="#dfdedb"/>${inner}</svg>`;

describe('sanitizeSvg: namespace and escape bypasses', () => {
  test.each(BYPASSES)('removes %s', (_n, payload, marker) => {
    const out = sanitizeSvg(coverWith(payload));
    expect(out).not.toContain(marker);
    expect(out).not.toMatch(/script|iframe|<set/i);
    expect(checkCover(out)).toEqual([]);
  });
});

describe('sanitizeSvg keeps real covers intact', () => {
  const demo = readFileSync('tools/cover/examples/rust-ownership.svg', 'utf8');
  const covers: Array<[string, string]> = [
    ['the demo cover', demo],
    ...MOTIFS.map((m): [string, string] => [`fallback ${m}`, fallbackCoverSvg({ ...base, motif: m })]),
  ];
  test.each(covers)('%s renders the same after sanitizing and still passes checkCover', (_n, svg) => {
    const clean = sanitizeSvg(svg);
    expect(checkCover(clean)).toEqual([]);
    expect(toPng(clean, 400).equals(toPng(svg, 400))).toBe(true);
  });
});

describe('fallbackCoverSvg', () => {
  test('is deterministic', () => expect(fallbackCoverSvg(base)).toBe(fallbackCoverSvg(base)));
  test('different slugs differ', () =>
    expect(fallbackCoverSvg(base)).not.toBe(fallbackCoverSvg({ ...base, slug: 'udp-is-not-tcp' })));
  test('every topic has a default motif', () => {
    for (const t of Object.keys(TOPICS)) expect(MOTIFS).toContain(TOPIC_MOTIF[t as TopicId]);
    expect(fallbackCoverSvg(base)).toContain(`data-motif="${TOPIC_MOTIF.networking}"`);
  });
  test.each(MOTIFS.map((m) => [m]))('motif %s renders valid, finite SVG that passes checkCover', (motif) => {
    for (const slug of ['a', 'tcp-handshakes', 'the-longest-slug-you-could-imagine-for-a-cover']) {
      const svg = fallbackCoverSvg({ ...base, slug, motif });
      expect(svg).not.toMatch(/NaN|Infinity|undefined|null/);
      expect(svg).toContain(`data-motif="${motif}"`);
      const root = parse(svg);
      expect(root.localName).toBe('svg');
      expect(checkCover(svg)).toEqual([]);
    }
  });
});

describe('built endpoints', () => {
  // `valid` has no cover.svg (fallback); `with-cover` has one.
  test.each([['valid'], ['with-cover']])('%s: cover.svg, cover.png 1600×900 and og 1200×630', (slug) => {
    const svg = readFileSync(`dist/articles/${slug}/cover.svg`, 'utf8');
    expect(checkCover(svg)).toEqual([]);
    expect(imageSize(readFileSync(`dist/articles/${slug}/cover.png`))).toMatchObject({ width: 1600, height: 900, type: 'png' });
    expect(imageSize(readFileSync(`dist/og/${slug}.png`))).toMatchObject({ width: 1200, height: 630, type: 'png' });
  });
  test('the fixture cover is served sanitized, not replaced by the fallback', () => {
    const svg = readFileSync('dist/articles/with-cover/cover.svg', 'utf8');
    expect(svg).toContain('data-fixture="with-cover"');
    expect(svg).not.toContain('data-motif');
    expect(readFileSync('dist/articles/valid/cover.svg', 'utf8')).toContain('data-motif');
  });
  test('drafts get no cover or OG card', () => {
    expect(existsSync('dist/articles/draft-fixture/cover.png')).toBe(false);
    expect(existsSync('dist/og/draft-fixture.png')).toBe(false);
  });
});

/** The title lines of an OG SVG, as rendered text. */
function titleLines(svg: string): string[] {
  const root = parse(svg);
  return [...root.querySelectorAll('[data-og="title"] tspan')].map((t) => t.textContent ?? '');
}

describe('ogSvg', () => {
  const cover = fallbackCoverSvg(base);
  // Measured as resvg draws it: the heading face at the OG size with the display tracking.
  const maxW = 1200 - 2 * OG_TEXT.x;

  test('is 1200×630 with the cover and a scrim', () => {
    const svg = ogSvg({ title: 'Short title', topicLabel: 'Networking', coverSvg: cover });
    const root = parse(svg);
    expect(root.getAttribute('viewBox')).toBe('0 0 1200 630');
    expect(svg).toContain('data-og="scrim"');
    expect(svg).toContain('data-motif');
  });

  test('Review Focus 2: a 90-char title wraps within 1200px in at most 3 lines', () => {
    const title = 'Why every distributed cache eventually lies to you, and how to make the lies small enough!';
    expect(title.length).toBe(90);
    const lines = titleLines(ogSvg({ title, topicLabel: 'Distributed systems', coverSvg: cover }));
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.length).toBeLessThanOrEqual(3);
    for (const l of lines) expect(measureText(l, OG_TEXT.size, 'heading', OG_TEXT.tracking)).toBeLessThanOrEqual(maxW);
  });

  test('Review Focus 2: a 40-char unbroken token is broken inside the width', () => {
    const token = 'AbstractSingletonProxyFactoryBeanFactory';
    expect(token.length).toBe(40);
    const lines = titleLines(ogSvg({ title: `Reading ${token} ${token} without fear`, topicLabel: 'Software design', coverSvg: cover }));
    expect(lines.length).toBeLessThanOrEqual(3);
    for (const l of lines) expect(measureText(l, OG_TEXT.size, 'heading', OG_TEXT.tracking)).toBeLessThanOrEqual(maxW);
  });

  test('a title too long for 3 lines ends with an ellipsis', () => {
    const lines = titleLines(ogSvg({ title: 'word '.repeat(60).trim(), topicLabel: 'Testing', coverSvg: cover }));
    expect(lines.length).toBe(3);
    expect(lines[2].endsWith('…')).toBe(true);
    for (const l of lines) expect(measureText(l, OG_TEXT.size, 'heading', OG_TEXT.tracking)).toBeLessThanOrEqual(maxW);
  });

  test('Review Focus 5: "Naïve retries – and why 🔁 fails" has no missing glyph', () => {
    const title = 'Naïve retries – and why 🔁 fails';
    expect(missingGlyphs(title)).toEqual([]);
    const svg = ogSvg({ title, topicLabel: 'Distributed systems', coverSvg: cover });
    expect(titleLines(svg).join(' ')).toBe(title);
    expect(imageSize(toPng(svg, 1200))).toMatchObject({ width: 1200, height: 630 });
  });

  test('a character no font has is replaced, never drawn as a box', () => {
    expect(missingGlyphs('Egypt \u{13000}')).toEqual(['\u{13000}']);
    const svg = ogSvg({ title: 'Egypt \u{13000}', topicLabel: 'Testing', coverSvg: cover });
    expect(svg).not.toContain('\u{13000}');
    expect(missingGlyphs(titleLines(svg).join(' '))).toEqual([]);
  });

  test('titles are XML-escaped', () => {
    const svg = ogSvg({ title: 'Vec<T> & friends', topicLabel: 'Software design', coverSvg: cover });
    expect(titleLines(svg).join(' ')).toBe('Vec<T> & friends');
  });
});
