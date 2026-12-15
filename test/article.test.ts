import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { readingTime } from '../src/lib/reading-time';
import { relatedArticles } from '../src/lib/related';
import { extractToc } from '../src/lib/toc';
import { loadPage } from './helpers';

const SITE = 'https://blog.ryzeniclabs.com';
const AI_NOTE = 'Researched and drafted with AI, then reviewed and approved by Akhila Abesinghe.';
const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('readingTime', () => {
  const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ');
  test('230 words a minute', () => {
    expect(readingTime(words(230))).toBe(1);
    expect(readingTime(words(460))).toBe(2);
    expect(readingTime(words(2300))).toBe(10);
  });
  test('at least 1 minute', () => {
    expect(readingTime('')).toBe(1);
    expect(readingTime('one two')).toBe(1);
  });
  test('code fences do not count', () => {
    const fence = '```ts\n' + `${words(2300)}\n` + '```';
    expect(readingTime(`${words(460)}\n\n${fence}\n\n~~~\n${words(1000)}\n~~~`)).toBe(2);
  });
});

describe('extractToc', () => {
  test('keeps h2 and h3 in order, drops the rest', () => {
    const toc = extractToc([
      { depth: 1, slug: 'title', text: 'Title' },
      { depth: 2, slug: 'a', text: 'A' },
      { depth: 3, slug: 'a-1', text: 'A.1' },
      { depth: 4, slug: 'a-1-x', text: 'deep' },
      { depth: 2, slug: 'sources', text: 'Sources' },
    ]);
    expect(toc).toEqual([
      { depth: 2, slug: 'a', text: 'A' },
      { depth: 3, slug: 'a-1', text: 'A.1' },
      { depth: 2, slug: 'sources', text: 'Sources' },
    ]);
  });
});

describe('relatedArticles', () => {
  const a = (id: string, topic: string, date: string, draft = false) => ({ id, data: { topic, date: new Date(date), draft } });
  const all = [
    a('cur', 'networking', '2026-12-05'),
    a('old', 'networking', '2026-01-01'),
    a('new', 'networking', '2026-12-10'),
    a('mid', 'networking', '2026-06-01'),
    a('draft', 'networking', '2026-12-12', true),
    a('other', 'security', '2026-12-11'),
  ];
  test('same topic, newest first, without the current article or drafts', () => {
    expect(relatedArticles(all, all[0]).map((e) => e.id)).toEqual(['new', 'mid']);
    expect(relatedArticles(all, all[0], 5).map((e) => e.id)).toEqual(['new', 'mid', 'old']);
  });
  test('a topic with one article has none', () => {
    expect(relatedArticles(all, all[5])).toEqual([]);
  });
});

describe('article page (fixture valid)', () => {
  const d = loadPage('articles/valid');
  const meta = (sel: string) => d.querySelector(sel)?.getAttribute('content');

  test('exactly one h1, the title', () => {
    const h1s = d.querySelectorAll('h1');
    expect(h1s.length).toBe(1);
    expect(text(h1s[0])).toBe('A valid fixture article');
  });

  test('canonical, og:image, og:type and published time', () => {
    expect(d.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${SITE}/articles/valid/`);
    expect(meta('meta[property="og:image"]')).toBe(`${SITE}/og/valid.png`);
    expect(meta('meta[property="og:type"]')).toBe('article');
    expect(meta('meta[property="article:published_time"]')).toMatch(/^2026-12-13T/);
  });

  test('the header shows description, author, date, reading time, topic link and the cover', () => {
    const header = d.querySelector('.article-header');
    expect(header).not.toBeNull();
    expect(text(header)).toContain('A fixture article whose description is long enough');
    expect(text(header)).toContain('Akhila Abesinghe');
    expect(header?.querySelector('time')?.getAttribute('datetime')).toBe('2026-12-13');
    expect(text(header)).toMatch(/\d+ min read/);
    expect(header?.querySelector('a[href="/topics/networking/"]')).not.toBeNull();
    const cover = header?.querySelector('img.article-cover');
    expect(cover?.getAttribute('src')).toBe('/articles/valid/cover.svg');
    expect(cover?.getAttribute('width')).toBe('1600');
    expect(cover?.getAttribute('height')).toBe('900');
    expect(cover?.getAttribute('alt')).toBe('A diagram of a flow');
  });

  test('the AI note is the exact copy with the author name', () => {
    expect(text(d.querySelector('.ai-note'))).toBe(AI_NOTE);
  });

  test('diagrams: numeric size, absolute src under the article, served byte-identical', () => {
    const imgs = [...d.querySelectorAll('figure.diagram img')];
    expect(imgs.length).toBeGreaterThan(0);
    for (const img of imgs) {
      expect(img.getAttribute('width')).toMatch(/^\d+$/);
      expect(img.getAttribute('height')).toMatch(/^\d+$/);
      expect(img.getAttribute('src')).toMatch(new RegExp(`^${SITE}/articles/valid/diagrams/`));
    }
    expect(imgs[0].getAttribute('width')).toBe('800');
    expect(imgs[0].getAttribute('height')).toBe('400');
    const built = 'dist/articles/valid/diagrams/flow.png';
    expect(existsSync(built)).toBe(true);
    expect(readFileSync(built).equals(readFileSync('test/fixtures/content/articles/valid/diagrams/flow.png'))).toBe(true);
  });

  // Security (final review I1): the fixture's diagrams/ also holds hostile.svg (a <script> and an onload).
  // Diagram SVGs are never served, so no SVG from diagrams/ can run script on the blog's origin.
  test('a diagram .svg is never served, even one beside a served PNG', () => {
    expect(existsSync('test/fixtures/content/articles/valid/diagrams/hostile.svg')).toBe(true);
    expect(existsSync('dist/articles/valid/diagrams/hostile.svg')).toBe(false);
    expect(existsSync('dist/articles/valid/diagrams/flow.svg')).toBe(false);
  });

  test('code blocks carry data-language and a copy button with an accessible name', () => {
    const pres = [...d.querySelectorAll('.prose pre')];
    expect(pres.length).toBe(2);
    for (const pre of pres) {
      expect(pre.getAttribute('data-language')).toBeTruthy();
      const button = pre.closest('.code')?.querySelector('button');
      expect(button?.getAttribute('type')).toBe('button');
      expect(button?.getAttribute('aria-label') || text(button)).toMatch(/copy/i);
    }
  });

  test('the TOC lists every h2 of the body, in order', () => {
    const h2s = [...d.querySelectorAll('.prose h2')].map((h) => `#${h.getAttribute('id')}`);
    expect(h2s.length).toBe(3);
    for (const toc of d.querySelectorAll('nav.toc')) {
      const links = [...toc.querySelectorAll('a')].map((a) => a.getAttribute('href'));
      expect(links.filter((h) => h2s.includes(h ?? ''))).toEqual(h2s);
    }
    expect(d.querySelector('details.toc-details nav.toc')).not.toBeNull();
    expect(d.querySelector('aside.toc-rail nav.toc')).not.toBeNull();
  });

  test('headings carry anchors', () => {
    for (const h of d.querySelectorAll('.prose :is(h2, h3)')) {
      expect(h.getAttribute('id')).toBeTruthy();
      expect(h.querySelector(`a[href="#${h.getAttribute('id')}"]`)).not.toBeNull();
    }
  });

  test('sources, author card and two related articles of the same topic', () => {
    expect(d.querySelector('.prose h2#sources')).not.toBeNull();
    expect(text(d.querySelector('.author-card'))).toContain('Akhila Abesinghe');
    expect(d.querySelector('.author-card a[href="/authors/akhila/"]')).not.toBeNull();
    const related = [...d.querySelectorAll('.related a[href^="/articles/"]')].map((a) => a.getAttribute('href'));
    expect([...new Set(related)]).toEqual(['/articles/tall-diagram/', '/articles/wide-diagram/']);
  });

  test('the reading column is marked motion-free', () => {
    const column = d.querySelector('.article-body');
    expect(column?.getAttribute('data-motion')).toBe('off');
    expect(column?.querySelector('.prose')).not.toBeNull();
  });
});

describe('other fixtures', () => {
  test('aiDrafted: false shows no AI note', () => {
    const d = loadPage('articles/wide-diagram');
    expect(d.querySelector('.ai-note')).toBeNull();
    expect(d.documentElement.outerHTML).not.toContain('Researched and drafted with AI');
  });

  test('a topic with one article shows no related heading', () => {
    const d = loadPage('articles/long-tokens');
    expect(d.querySelector('.related')).toBeNull();
  });

  test('drafts build no article page', () => {
    expect(existsSync('dist/articles/draft-fixture/index.html')).toBe(false);
  });
});

// Review Focus 2 and 3: the taste-skill kit's layout check in headless Chrome (Ledger Ruling B: local only).
const SKILL = process.env.TASTE_SKILL_DIR;
describe.skipIf(!SKILL)('layout check (taste-skill check.mjs)', () => {
  const check = (slug: string, sizes: string) => {
    const args = [
      join(SKILL ?? '', 'assets/layout/check.mjs'),
      '--url', `dist/articles/${slug}/index.html`,
      '--root', 'dist',
      '--sizes', sizes,
      '--profile', '.taste-skill/chrome-layout-check',
    ];
    try {
      return { code: 0, out: execFileSync(process.execPath, args, { encoding: 'utf8', stdio: 'pipe' }) };
    } catch (e) {
      const err = e as { status: number; stdout: string; stderr: string };
      return { code: err.status, out: `${err.stdout}\n${err.stderr}` };
    }
  };
  test.each([
    ['long-tokens', '320x640,390x844'],
    ['tall-diagram', '390x844,1440x900'],
    ['wide-diagram', '390x844,1440x900'],
  ])('%s at %s has no findings', (slug, sizes) => {
    const { code, out } = check(slug, sizes);
    expect(out, out).not.toMatch(/off-viewport|spill/i);
    expect(code, out).toBe(0);
  }, 300_000);
});
