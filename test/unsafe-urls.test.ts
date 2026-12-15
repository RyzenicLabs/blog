// Security: link, definition and image URLs in an (untrusted, AI-written) article body are scheme-filtered
// twice, from one allow-list (src/lib/url-policy.mjs): the content validator fails the build, and the
// render-time guard (rehypeSafeUrls, in the processor astro.config.mjs configures) strips the attribute.
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { markdownConfigDefaults } from '@astrojs/markdown-remark';
import { beforeAll, describe, expect, test } from 'vitest';
import config from '../astro.config.mjs';
import { unsafeUrlsIn } from '../scripts/validate-content.mjs';
import { isSafeLinkUrl, isSafeRenderedImageUrl } from '../src/lib/url-policy.mjs';

const bad = (md: string) => unsafeUrlsIn(md).map((f) => f.url);

describe('validator rejects', () => {
  test.each([
    ['an inline javascript: link', '[x](javascript:alert(1))'],
    ['a reference-style javascript: definition', '[x][r]\n\n[r]: javascript:alert(1)'],
    ['a mixed-case scheme', '[x](JaVaScRiPt:alert(1))'],
    ['a tab inside the scheme', '[x](<java\tscript:alert(1)>)'],
    ['an entity-encoded newline inside the scheme', '[x](java&#10;script:alert(1))'],
    ['an entity-encoded tab inside the scheme', '[x](java&#9;script:alert(1))'],
    ['a leading space', '[x](< javascript:alert(1)>)'],
    ['a data: link', '[x](data:text/html;base64,PHNjcmlwdD4=)'],
    ['a vbscript: link', '[x](vbscript:msgbox(1))'],
    ['a file: link', '[x](file:///etc/passwd)'],
    ['a javascript: image', '![x](javascript:alert(1))'],
    ['a javascript: image via reference', '![x][r]\n\n[r]: javascript:alert(1)'],
    ['an absolute image', '![x](https://evil.example/p.png)'],
    ['a mailto: image', '![x](mailto:a@b.example)'],
    ['a protocol-relative link', '[x](//evil.example)'],
    ['a protocol-relative image', '![x](//evil.example/a.png)'],
    ['a backslash protocol-relative link', '[x](/\\evil.example)'],
    ['an unknown scheme', '[x](ftp://example.com/a)'],
  ])('%s', (_n, md) => expect(bad(md).length).toBeGreaterThan(0));

  test('reports the body line and the reason', () => {
    const [f] = unsafeUrlsIn('Text.\n\n[x](javascript:alert(1))');
    expect(f).toMatchObject({ line: 3, kind: 'link' });
    expect(f.problem).toContain('javascript:');
  });
});

describe('validator accepts', () => {
  test.each([
    ['https', '[x](https://example.com/a?b=c#d)'],
    ['http', '[x](http://example.com)'],
    ['mailto', '[x](mailto:a@example.com)'],
    ['a relative URL', '[x](../other/)'],
    ['a root-relative URL', '[x](/articles/)'],
    ['a fragment', '[x](#section)'],
    ['a relative path with a colon later on', '[x](a/b:c)'],
    ['a diagram image', '![x](./diagrams/x.png)'],
    ['an https reference definition', '[x][r]\n\n[r]: https://example.com'],
    ['an autolink', '<https://example.com>'],
    ['javascript: in a code fence', '```\n[x](javascript:alert(1))\n```'],
    ['javascript: in inline code', 'Use `[x](javascript:alert(1))` here.'],
  ])('%s', (_n, md) => expect(bad(md)).toEqual([]));
});

describe('the allow-list functions', () => {
  test.each(['javascript:1', ' JAVASCRIPT:1', 'java\tscript:1', '\u0001javascript:1', 'data:text/html,x', '//h', 'java\u0000script:1', 'x y:z'])(
    'refuse link %j',
    (u) => expect(isSafeLinkUrl(u)).toBe(false),
  );
  test.each(['https://a.example/', 'mailto:a@b.example', '#x', '../a/', '/a/b', 'a?b:c'])('allow link %j', (u) =>
    expect(isSafeLinkUrl(u)).toBe(true),
  );
  test('rendered images: http(s) and relative only', () => {
    for (const u of ['https://blog.ryzeniclabs.com/a.png', '/articles/x/diagrams/a.png', './a.png']) expect(isSafeRenderedImageUrl(u)).toBe(true);
    for (const u of ['javascript:1', 'data:image/png;base64,AA', 'mailto:a@b.example', '//h/a.png']) expect(isSafeRenderedImageUrl(u)).toBe(false);
  });
});

describe('the configured Markdown processor strips unsafe URLs (page and RSS content)', () => {
  type Renderer = { render: (md: string, opts: { fileURL: URL }) => Promise<{ code: string }> };
  let renderer: Renderer;
  const fileURL = pathToFileURL(resolve('test/fixtures/content/articles/valid/index.md'));
  const render = async (md: string) => (await renderer.render(md, { fileURL })).code;
  beforeAll(async () => {
    const processor = config.markdown?.processor as unknown as { createRenderer: (shared: object) => Promise<Renderer> };
    renderer = await processor.createRenderer({ ...markdownConfigDefaults, shikiConfig: config.markdown?.shikiConfig });
  });

  test('javascript: and data: hrefs are removed, the link text stays', async () => {
    const html = await render('[js](javascript:alert(1)) and [mixed](JaVaScRiPt:alert(1)) and [d](data:text/html,x) and [ref][r]\n\n[r]: javascript:alert(2)');
    expect(html).not.toMatch(/javascript:|data:text/i);
    for (const t of ['js', 'mixed', 'd', 'ref']) expect(html).toMatch(new RegExp(`<a>${t}</a>`));
  });

  test('a javascript: or data: image loses its src', async () => {
    const html = await render('![a](javascript:alert(1)) ![b](data:image/png;base64,AA)');
    expect(html).not.toMatch(/javascript:|data:image/i);
  });

  test('https, mailto, relative and # links remain; heading anchors and diagrams still work', async () => {
    const html = await render('## A heading\n\n[a](https://example.com/) [b](mailto:a@example.com) [c](../other/) [d](#a-heading)\n\n![Flow](./diagrams/flow.png)');
    for (const h of ['https://example.com/', 'mailto:a@example.com', '../other/', '#a-heading']) expect(html).toContain(`href="${h}"`);
    expect(html).toMatch(/<h2 id="a-heading"><a [^>]*href="#a-heading"/);
    expect(html).toContain('<figure class="diagram">');
    expect(html).toMatch(/<img src="[^"]*\/articles\/valid\/diagrams\/flow\.png"/);
  });
});
