import { describe, expect, test } from 'vitest';
import { findIcons, icon } from '../tools/cover/assets.mjs';
import { frame } from '../tools/cover/frame.mjs';
import { checkCover } from '../tools/cover/check.mjs';

const NS = 'xmlns="http://www.w3.org/2000/svg"';
/** A clean cover with `inner` inside it. */
const cover = (inner = '', viewBox = '0 0 1600 900') =>
  `<svg ${NS} viewBox="${viewBox}" width="1600" height="900"><rect width="1600" height="900" fill="#dfdedb"/>${inner}</svg>`;

describe('icon', () => {
  test('logos:rust is an SVG group with a path', () => {
    const g = icon('logos:rust', 128);
    expect(g).toMatch(/^<g [^>]*data-asset="logos:rust"/);
    expect(g).toContain('<path');
    expect(g).toContain('width="128"');
  });
  test('fluent-emoji-flat:crab works', () => expect(icon('fluent-emoji-flat:crab', 64)).toContain('<path'));
  test('other sets are refused', () => expect(() => icon('openmoji:crab', 1)).toThrow('unknown icon'));
  test('unknown ids are refused', () => expect(() => icon('logos:not-a-logo-xyz', 1)).toThrow('unknown icon'));
  test('the same icon twice gets distinct ids', () => {
    const ids = (s: string) => [...s.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
    const a = ids(icon('logos:javascript', 64) + icon('fluent-emoji-flat:crab', 64));
    const b = ids(icon('fluent-emoji-flat:crab', 64));
    expect(b.every((id) => !a.includes(id))).toBe(true);
  });
});

test('every icon in both sets passes the security allow-list', () => {
  const problems = new Set<string>();
  for (const set of ['logos', 'fluent-emoji-flat'])
    for (const id of findIcons(set)) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900">${icon(`${set}:${id}`, 100)}</svg>`;
      for (const p of checkCover(svg)) if (!p.includes('400 KB')) problems.add(`${set}:${id}: ${p}`);
    }
  expect([...problems]).toEqual([]);
});

describe('frame', () => {
  test('wrap gives a full 1600×900 SVG', () => {
    const f = frame();
    expect(f.width).toBe(1600);
    expect(f.height).toBe(900);
    expect(f.safe).toEqual({ x: 96, y: 72, w: 1408, h: 756 });
    const svg = f.wrap('');
    expect(svg).toMatch(/^<svg /);
    expect(svg).toContain('viewBox="0 0 1600 900"');
    expect(checkCover(svg)).toEqual([]);
  });
  test('palette comes from the tokens', () => expect(frame().palette.bg).toBe('#dfdedb'));
});

describe('checkCover', () => {
  test('a clean cover passes', () => expect(checkCover(cover())).toEqual([]));
  test.each([
    ['viewBox', cover('', '0 0 1200 630'), 'viewBox'],
    ['script', cover('<script>alert(1)</script>'), '<script>'],
    ['on* handler', cover('<rect width="1" height="1" onload="x()"/>'), 'onload'],
    ['external href', cover('<image href="https://example.com/a.png" width="10" height="10"/>'), 'href'],
    ['external xlink:href', cover('<use xlink:href="http://example.com/s.svg#a" xmlns:xlink="http://www.w3.org/1999/xlink"/>'), 'href'],
    ['foreignObject', cover('<foreignObject width="10" height="10"></foreignObject>'), 'foreignObject'],
    ['over 400 KB', cover(`<!--${'x'.repeat(410 * 1024)}-->`), '400 KB'],
    ['violet shape', cover('<circle r="40" cx="100" cy="100" fill="#7c3aed"/>'), 'violet'],
    ['violet in style', cover('<rect width="9" height="9" style="fill: rgb(124, 58, 237)"/>'), 'violet'],
    ['small text', cover('<text x="100" y="100" font-size="20">tiny</text>'), 'text'],
    ['text with no size', cover('<text x="100" y="100">tiny</text>'), 'text'],
  ])('flags %s', (_n, svg, msg) => {
    const problems = checkCover(svg);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join('\n')).toContain(msg);
  });
  test.each([
    ['an SVG-namespace <s:script>', '<s:script xmlns:s="http://www.w3.org/2000/svg">alert(1)</s:script>', 's:script'],
    ['an XHTML <iframe>', '<iframe xmlns="http://www.w3.org/1999/xhtml" src="javascript:alert(1)"></iframe>', 'iframe'],
    ['an <html:script>', '<html:script xmlns:html="http://www.w3.org/1999/xhtml">alert(1)</html:script>', 'html:script'],
    ['q:href bound to xlink', '<use xmlns:q="http://www.w3.org/1999/xlink" q:href="javascript:alert(1)"/>', 'q:href'],
    ['<set attributeName=" href">', '<set attributeName=" href" to="javascript:alert(1)"/>', '<set>'],
    ['a CSS-escaped url()', '<rect width="9" height="9" style="fill: u\\72l(https://evil.example/x)"/>', 'escape'],
    ['a javascript: value', '<rect width="9" height="9" fill="javascript:alert(1)"/>', 'javascript'],
    ['an unknown attribute', '<rect width="9" height="9" formaction="x"/>', 'formaction'],
  ])('flags %s', (_n, inner, msg) => expect(checkCover(cover(inner)).join('\n')).toContain(msg));
  test('keeps # and data: refs', () =>
    expect(
      checkCover(cover('<use href="#a"/><image href="data:image/png;base64,AAAA" width="1" height="1"/>')),
    ).toEqual([]));
  test('a purple emoji inside data-asset passes', () =>
    expect(checkCover(cover('<g data-asset="fluent-emoji-flat:x"><path fill="#8b5cf6" d="M0 0h9v9z"/></g>'))).toEqual([]));
  test('the real purple emoji passes', () =>
    expect(checkCover(cover(icon('fluent-emoji-flat:purple-heart', 128)))).toEqual([]));
  test('a violet background fails', () =>
    expect(checkCover(cover('<rect width="1600" height="900" fill="#6d28d9"/>')).join('\n')).toContain('violet'));
  test('a blue and a magenta-red ground pass (hue outside 250°–300°)', () =>
    expect(checkCover(cover('<rect width="9" height="9" fill="#2456d6"/><rect width="9" height="9" fill="#d61f69"/>'))).toEqual([]));
  test('a grey with a violet cast but low saturation passes', () =>
    expect(checkCover(cover('<rect width="9" height="9" fill="#6f6a78"/>'))).toEqual([]));
  test('text of 28px passes', () =>
    expect(checkCover(cover('<text x="1" y="40" font-size="28">ok</text>'))).toEqual([]));
});
