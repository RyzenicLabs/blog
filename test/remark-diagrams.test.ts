import { resolve } from 'node:path';
import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { VFile } from 'vfile';
import { describe, expect, test } from 'vitest';
import { remarkDiagrams } from '../src/lib/remark-diagrams.mjs';
import { absoluteSiteUrls } from '../src/lib/site-urls.mjs';

const SITE = 'https://blog.ryzeniclabs.com';
// the `valid` fixture's diagrams/flow.png is a 1600×800 PNG (2×)
const FILE = resolve('test/fixtures/content/articles/valid/index.md');

async function render(md: string, absolute: boolean): Promise<string> {
  const file = new VFile({ value: md, path: FILE });
  const out = await unified()
    .use(remarkParse)
    .use(remarkDiagrams, { site: SITE, absolute })
    .use(remarkRehype)
    .use(rehypeStringify)
    .process(file);
  return String(out);
}

describe('remarkDiagrams', () => {
  test('absolute: rewrites to the site URL under the article', async () => {
    const html = await render('![Flow](./diagrams/flow.png)', true);
    expect(html).toContain(`src="${SITE}/articles/valid/diagrams/flow.png"`);
  });

  test('relative: rewrites to a root path under the article', async () => {
    const html = await render('![Flow](./diagrams/flow.png)', false);
    expect(html).toContain('src="/articles/valid/diagrams/flow.png"');
  });

  test('halves the 2× PNG size into width and height, lazy and async', async () => {
    const html = await render('![Flow](./diagrams/flow.png)', true);
    expect(html).toMatch(/<img[^>]* width="800"/);
    expect(html).toMatch(/<img[^>]* height="400"/);
    expect(html).toMatch(/<img[^>]* loading="lazy"/);
    expect(html).toMatch(/<img[^>]* decoding="async"/);
    expect(html).toMatch(/<img[^>]* alt="Flow"/);
  });

  test('wraps each diagram in figure.diagram, not in a paragraph', async () => {
    const html = await render('Before.\n\n![Flow](./diagrams/flow.png)\n\nAfter.', true);
    expect(html).toMatch(/<figure class="diagram"><img [^>]+><\/figure>/);
    expect(html).not.toMatch(/<p><figure/);
  });

  test('a diagram inside a run of text splits the paragraph around its figure', async () => {
    const html = await render('Before ![Flow](./diagrams/flow.png) after.', true);
    expect(html).toMatch(/<p>Before <\/p>\s*<figure class="diagram">/);
    expect(html).toMatch(/<\/figure>\s*<p> after\.<\/p>/);
  });

  test('a missing diagram throws "diagram not found"', async () => {
    await expect(render('![Gone](./diagrams/missing.png)', true)).rejects.toThrow(/diagram not found: \.\/diagrams\/missing\.png/);
  });

  test('a type the endpoint does not serve throws "unsupported diagram"', async () => {
    await expect(render('![Photo](./diagrams/photo.jpg)', true)).rejects.toThrow(/unsupported diagram: \.\/diagrams\/photo\.jpg/);
  });

  test('an .svg diagram is refused: diagram SVGs are never served (final review I1)', async () => {
    await expect(render('![Svg](./diagrams/hostile.svg)', true)).rejects.toThrow(/unsupported diagram: \.\/diagrams\/hostile\.svg/);
  });

  test('a path-like name under ./diagrams/ throws "diagram not found"', async () => {
    await expect(render('![Up](./diagrams/../index.md)', true)).rejects.toThrow(/diagram not found: \.\/diagrams\/\.\.\/index\.md/);
    await expect(render('![Dot](./diagrams/..)', true)).rejects.toThrow(/diagram not found/);
    await expect(render('![Enc](./diagrams/..%2Fflow.png)', true)).rejects.toThrow(/diagram not found/);
  });

  test('a non-diagram image is left untouched', async () => {
    const html = await render('![Logo](https://example.com/logo.png)\n\n![Local](./images/x.png)', true);
    expect(html).toContain('src="https://example.com/logo.png"');
    expect(html).toContain('src="./images/x.png"');
    expect(html).not.toContain('figure');
    expect(html).not.toContain('width=');
  });
});

describe('absoluteSiteUrls (the build switch for diagram URLs)', () => {
  test('production (no switch) is absolute', () => {
    expect(absoluteSiteUrls({})).toBe(true);
    expect(absoluteSiteUrls({ SHOW_DRAFTS: '' })).toBe(true);
  });
  test('a SHOW_DRAFTS=1 preview is root paths, SITE_URLS overrides either way', () => {
    expect(absoluteSiteUrls({ SHOW_DRAFTS: '1' })).toBe(false);
    expect(absoluteSiteUrls({ SITE_URLS: 'root' })).toBe(false);
    expect(absoluteSiteUrls({ SHOW_DRAFTS: '1', SITE_URLS: 'absolute' })).toBe(true);
  });
  test('an unknown value throws', () => {
    expect(() => absoluteSiteUrls({ SITE_URLS: 'relative' })).toThrow(/SITE_URLS/);
  });
});
