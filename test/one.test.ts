// The likely launch state: exactly one published article. Home must still read as a finished page: the
// article as the wide card across the row, and the one topic beside a drawn index of all thirteen (no lone
// tile at the left of an empty row). Its own output folder and cache, as test/empty.test.ts.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { parseHTML } from 'linkedom';
import { beforeAll, describe, expect, test } from 'vitest';

const OUT = 'dist-one';
const CACHE = 'node_modules/.astro-one';
const page = (route: string) =>
  parseHTML(readFileSync(join(OUT, route, 'index.html'), 'utf8')).document as unknown as Document;
const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('one published article', () => {
  beforeAll(() => {
    rmSync(OUT, { recursive: true, force: true });
    rmSync(CACHE, { recursive: true, force: true });
    execSync(`npx astro build --outDir ${OUT}`, {
      stdio: 'pipe',
      env: { ...process.env, TEST_CONTENT_DIR: 'test/fixtures/one', SHOW_DRAFTS: '', ASTRO_CACHE_DIR: CACHE },
    });
  }, 240_000);

  test('home: the fact, the lead and one wide card across the row', () => {
    const d = page('');
    expect(text(d.querySelector('[data-fact]'))).toBe('1 article across 1 topic');
    expect(d.querySelector('.hero [data-lead] a[href="/articles/only-article/"]')).not.toBeNull();
    const cards = d.querySelectorAll('#latest .card');
    expect(cards.length).toBe(1);
    expect(cards[0].classList.contains('article-card--wide')).toBe(true);
    expect(d.querySelector('#latest .span-12')).not.toBeNull();
  });

  test('home: the one topic is listed beside its newest article\'s cover, not as a lone tile', () => {
    const d = page('');
    expect(d.querySelector('#topics .tile')).toBeNull();
    expect([...d.querySelectorAll('#topics a[href^="/topics/"]')].map((a) => a.getAttribute('href'))).toEqual(['/topics/networking/']);
    const covers = d.querySelectorAll('#topics .cover-win');
    expect(covers.length).toBe(1);
    expect(covers[0].getAttribute('href')).toBe('/articles/only-article/');
    expect(covers[0].querySelector('img[src="/articles/only-article/cover.svg"]')).not.toBeNull();
    // no roadmap of unwritten topics
    expect(d.querySelector('.topics-win')).toBeNull();
    expect(text(d.querySelector('#topics'))).not.toMatch(/\bNext\b|written about/);
  });

  // final review M5: this fixture's authors/akhila.json carries "id": "akhila-json-id" (the validator rejects
  // that; this build skips it). Articles reference the file name, so pages must match on the entry id, or
  // the author's articles silently vanish from About and the author page.
  test('authors are matched on the file name, not the JSON id field', () => {
    expect(existsSync(join(OUT, 'authors', 'akhila', 'index.html'))).toBe(true);
    expect(existsSync(join(OUT, 'authors', 'akhila-json-id'))).toBe(false);
    expect(page('about').querySelector('a[href="/authors/akhila/"]')).not.toBeNull();
    expect(page('articles/only-article').querySelector('.author-card a[href="/authors/akhila/"]')).not.toBeNull();
  });

  test('the topic and author pages show the wide card', () => {
    for (const route of ['topics/networking', 'authors/akhila', 'articles']) {
      expect(page(route).querySelector('.article-card--wide'), route).not.toBeNull();
    }
  });
});
