// Security (final review I1), defence in depth: even if an article with raw HTML got past the content
// validator, the site's own Markdown processor (the one astro.config.mjs configures, which renders the
// article page and the RSS feed's content:encoded) must not emit it.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { markdownConfigDefaults } from '@astrojs/markdown-remark';
import { beforeAll, describe, expect, test } from 'vitest';
import config from '../astro.config.mjs';

type Renderer = { render: (md: string, opts: { fileURL: URL }) => Promise<{ code: string }> };
let renderer: Renderer;
const fileURL = pathToFileURL(resolve('test/fixtures/content/articles/valid/index.md'));
const render = async (md: string) => (await renderer.render(md, { fileURL })).code;

beforeAll(async () => {
  const processor = config.markdown?.processor as unknown as { createRenderer: (shared: object) => Promise<Renderer> };
  renderer = await processor.createRenderer({ ...markdownConfigDefaults, shikiConfig: config.markdown?.shikiConfig });
});

describe('the configured Markdown processor drops raw HTML', () => {
  test.each([
    ['a <script> block', '<script>alert(1)</script>', /<script/i],
    ['an inline <img onerror>', 'Text <img src=x onerror="alert(1)"> inline.', /onerror|<img/i],
    ['an inline <iframe>', 'See <iframe src="https://example.com"></iframe> here.', /<iframe/i],
    ['an <iframe> block', '<iframe src="https://example.com"></iframe>', /<iframe/i],
    ['an HTML comment', 'Before.\n\n<!-- hidden -->\n\nAfter.', /hidden/],
  ])('%s', async (_n, md, bad) => {
    const html = await render(`Before.\n\n${md}\n\nAfter.`);
    expect(html).not.toMatch(bad);
    expect(html).toContain('After.');
  });

  test('HTML in code is kept, as escaped text', async () => {
    const html = await render('Use `<script>` here.\n\n```html\n<iframe src="x"></iframe>\n```');
    expect(html).toContain('&#x3C;script>');
    expect(html).not.toMatch(/<script|<iframe/i);
    expect(html).toMatch(/<pre[^>]*data-language="html"/);
  });

  test('the rest of the pipeline still runs (diagrams, heading anchors)', async () => {
    const html = await render('## A heading\n\n![Flow](./diagrams/flow.png)');
    expect(html).toContain('<figure class="diagram">');
    expect(html).toMatch(/<h2 id="a-heading">/);
  });
});
