// Review Focus 1: every article a draft (the launch state until Plan 3 ships). The site builds into its own
// folder (dist-empty, Ledger ruling C) from test/fixtures/empty, and shows an honest empty state.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DOMParser, parseHTML } from 'linkedom';
import { beforeAll, describe, expect, test } from 'vitest';

const OUT = 'dist-empty';
const CACHE = 'node_modules/.astro-empty';
const page = (route: string) =>
  parseHTML(readFileSync(join(OUT, route, 'index.html'), 'utf8')).document as unknown as Document;
const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('no published articles', () => {
  beforeAll(() => {
    rmSync(OUT, { recursive: true, force: true });
    rmSync(CACHE, { recursive: true, force: true });
    // its own output folder and its own cache (the content data store), so it never shares either with the
    // globalSetup build of test/fixtures/content or a build run beside the suite
    execSync(`npx astro build --outDir ${OUT}`, {
      stdio: 'pipe',
      env: { ...process.env, ASTRO_TEST: '1', TEST_CONTENT_DIR: 'test/fixtures/empty', SHOW_DRAFTS: '', ASTRO_CACHE_DIR: CACHE },
    });
  }, 240_000);

  test('the build keeps its own content cache', () => {
    expect(existsSync(join(CACHE, 'data-store.json'))).toBe(true);
  });

  test('the build succeeds and builds no article', () => {
    expect(existsSync(join(OUT, 'index.html'))).toBe(true);
    expect(existsSync(join(OUT, 'articles/only-draft/index.html'))).toBe(false);
  });

  test('home shows the empty state, no card and no "0 articles" fact', () => {
    const d = page('');
    expect(text(d.querySelector('[data-empty-state]'))).toMatch(/first articles/i);
    expect(d.querySelector('.card')).toBeNull();
    expect(d.querySelector('[data-fact]')).toBeNull();
    expect(text(d.body)).not.toMatch(/\b0 articles\b/);
  });

  test('the empty states name no process (owner request)', () => {
    for (const route of ['', 'about', 'articles', 'topics']) {
      const html = readFileSync(join(OUT, route, 'index.html'), 'utf8');
      expect(html, route).not.toMatch(/in review|harvest|reviewer|approved by|approval|4 steps|written about so far|a draft|a founder|founders/i);
    }
  });

  test('the topic index and the archive say so too', () => {
    for (const route of ['topics', 'articles']) {
      const d = page(route);
      expect(d.querySelector('[data-empty-state]'), route).not.toBeNull();
      expect(d.querySelector('.card'), route).toBeNull();
    }
    expect(existsSync(join(OUT, 'topics/networking/index.html'))).toBe(false);
  });

  test('RSS is valid with 0 items', () => {
    const xml = readFileSync(join(OUT, 'rss.xml'), 'utf8');
    const doc = new DOMParser().parseFromString(xml, 'text/xml') as unknown as Document;
    expect(doc.querySelector('rss > channel > title')).not.toBeNull();
    expect(doc.querySelectorAll('item').length).toBe(0);
  });

  test('the sitemap builds', () => {
    expect(existsSync(join(OUT, 'sitemap-index.xml'))).toBe(true);
  });
});
