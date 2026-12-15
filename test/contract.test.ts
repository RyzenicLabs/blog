import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { rawHtmlIn, validateContent } from '../scripts/validate-content.mjs';
import { z } from 'astro/zod';
import { articleSchema, authorSchema } from '../src/schema';

const C = (name: string) => `test/fixtures/contract/${name}`;
const base = {
  title: 'A title',
  description: 'd'.repeat(60),
  date: '2026-12-13',
  author: 'akhila',
  topic: 'networking',
  tags: ['tcp'],
  coverAlt: 'alt',
};
const authorIds = readdirSync('src/content/authors').map((f) => f.replace(/\.json$/, ''));
const authorRef = z.string().refine((id) => authorIds.includes(id), 'unknown author');
const parse = (over: object) => articleSchema(authorRef).safeParse({ ...base, ...over }).success;

describe('validateContent', () => {
  test('valid article passes', () => expect(validateContent('test/fixtures/content').errors).toEqual([]));
  test('empty content is valid', () => expect(validateContent(C('empty')).errors).toEqual([]));
  test.each([
    ['no-diagram', 'must reference at least one ./diagrams/*.png'],
    ['missing-diagram-file', 'diagram not found: ./diagrams/missing.png'],
    ['no-sources', 'must end with a "## Sources" section'],
    ['sources-no-link', 'must end with a "## Sources" section'],
    ['has-h1', 'body must not contain an h1'],
    ['Bad_Slug', 'slug must be kebab-case'],
  ])('%s is rejected', (dir, msg) =>
    expect(validateContent(C(dir)).errors.join('\n')).toContain(msg));
});

// Security (final review I1): an agent writes the body, so raw HTML must fail the build, not reach the page.
describe('raw HTML in the body', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'blog-contract-'));
  afterAll(() => rmSync(tmp, { recursive: true, force: true }));
  const valid = readFileSync('test/fixtures/content/articles/valid/index.md', 'utf8');
  let n = 0;
  /** A copy of the `valid` fixture with `extra` added before its Sources section; returns the errors. */
  const withBody = (extra: string, authors?: Record<string, object>) => {
    const root = join(tmp, String(n++));
    cpSync('test/fixtures/content/articles/valid', join(root, 'articles', 'valid'), { recursive: true });
    writeFileSync(join(root, 'articles', 'valid', 'index.md'), valid.replace('## Sources', `${extra}\n\n## Sources`));
    if (authors) {
      mkdirSync(join(root, 'authors'));
      for (const [f, json] of Object.entries(authors)) writeFileSync(join(root, 'authors', f), JSON.stringify(json));
    }
    return validateContent(root).errors.join('\n');
  };

  test.each([
    ['a <script> block', '<script>alert(1)</script>'],
    ['an inline <img onerror>', 'Text with <img src=x onerror="alert(1)"> inline.'],
    ['an inline <iframe>', 'See <iframe src="https://example.com"></iframe> here.'],
    ['an <iframe> block', '<iframe src="https://example.com"></iframe>'],
    ['an HTML comment', '<!-- hidden -->'],
    ['raw HTML inside a list item', '- one <b onclick="x()">two</b>'],
  ])('%s is rejected', (_n, extra) => expect(withBody(extra)).toContain('raw HTML is not allowed in the body'));

  test.each([
    ['in a code fence', '```html\n<script>alert(1)</script>\n```'],
    ['in a tilde fence', '~~~\n<iframe src="x"></iframe>\n~~~'],
    ['in inline code', 'Use `<img onerror=...>` carefully.'],
    ['an autolink', 'See <https://example.com/a>.'],
    ['an escaped tag', 'Write \\<script> in prose.'],
  ])('HTML %s is allowed', (_n, extra) => expect(withBody(extra)).not.toContain('raw HTML'));

  test('rawHtmlIn reports the body line of each node', () => {
    expect(rawHtmlIn('One.\n\n<script>x</script>\n\nTwo <i>three</i>.')).toEqual([
      { line: 3, html: '<script>x</script>' },
      { line: 5, html: '<i>' },
      { line: 5, html: '</i>' },
    ]);
  });

  test('a body reference to a diagram .svg is rejected (diagram SVGs are never served)', () => {
    expect(withBody('![Hostile](./diagrams/hostile.svg)')).toContain('unsupported diagram: ./diagrams/hostile.svg');
  });

  // final review M5: the pages match an article to its author by the file name (the entry id)
  test('an author JSON whose id differs from its file name is rejected', () => {
    const author = { name: 'A', role: 'r', bio: 'b' };
    expect(withBody('', { 'akhila.json': { ...author, id: 'akhila' } })).toBe('');
    expect(withBody('', { 'akhila.json': { ...author, id: 'someone-else' } })).toContain(
      'authors/akhila.json: "id" must equal the file name "akhila"',
    );
  });
});

describe('schema', () => {
  test('base passes', () => expect(parse({})).toBe(true));
  test('defaults', () => {
    const r = articleSchema(authorRef).parse(base);
    expect(r.aiDrafted).toBe(true);
    expect(r.draft).toBe(false);
  });
  test.each([
    ['unknown topic', { topic: 'cooking' }],
    ['91-char title', { title: 'x'.repeat(91) }],
    ['49-char description', { description: 'd'.repeat(49) }],
    ['7 tags', { tags: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }],
    ['uppercase tag', { tags: ['Tcp'] }],
    ['unknown author', { author: 'nobody' }],
    ['empty title', { title: '' }],
    ['empty coverAlt', { coverAlt: '' }],
    ['null date', { date: null }],
    ['invalid date', { date: 'not-a-date' }],
    ['bad motif', { coverMotif: 'blob' }],
    ['missing coverAlt', { coverAlt: undefined }],
  ])('rejects %s', (_n, over) => expect(parse(over)).toBe(false));
  test('author schema', () => {
    expect(authorSchema.safeParse({ id: 'a', name: 'A', role: 'r', bio: 'b'.repeat(201) }).success).toBe(false);
    expect(authorSchema.safeParse({ id: 'a', name: 'A', role: 'r', bio: 'ok', links: { github: 'nope' } }).success).toBe(false);
  });
});
