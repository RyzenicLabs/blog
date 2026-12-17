// Task 7: Home, topic, author, RSS, sitemap and 404 on the fixture content. Expected counts come from
// the published fixtures themselves (Ledger ruling: the plan's "3 articles across 2 topics" is the intent,
// the fixture set is the data), so adding a fixture never needs a number changed here.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DOMParser } from 'linkedom';
import { describe, expect, test } from 'vitest';
import { TOPICS } from '../src/topics';
import { loadPage } from './helpers';

const SITE = 'https://blog.ryzeniclabs.com';
const FIXTURES = 'test/fixtures/content/articles';
const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

interface Fixture { slug: string; date: string; topic: string; author: string; draft: boolean }
const field = (fm: string, key: string) => new RegExp(`^${key}:\\s*"?([^"\\n]*)"?\\s*$`, 'm').exec(fm)?.[1]?.trim() ?? '';
const fixtures: Fixture[] = readdirSync(FIXTURES).map((slug) => {
  const fm = readFileSync(join(FIXTURES, slug, 'index.md'), 'utf8').split(/^---\s*$/m)[1] ?? '';
  return { slug, date: field(fm, 'date'), topic: field(fm, 'topic'), author: field(fm, 'author'), draft: field(fm, 'draft') === 'true' };
});
const published = fixtures.filter((f) => !f.draft).sort((a, b) => b.date.localeCompare(a.date));
const topicCount = new Map<string, number>();
for (const f of published) topicCount.set(f.topic, (topicCount.get(f.topic) ?? 0) + 1);
const singleTopic = [...topicCount].find(([, n]) => n === 1)?.[0];

test('the fixture set keeps the intent: several articles, one single-article topic, one author', () => {
  expect(published.length).toBeGreaterThanOrEqual(3);
  expect(topicCount.size).toBeGreaterThanOrEqual(2);
  expect(singleTopic).toBeDefined();
  expect(new Set(published.map((f) => f.author))).toEqual(new Set(['akhila']));
  expect(new Set(published.map((f) => f.date)).size, 'dates must order the articles').toBe(published.length);
});

describe('home', () => {
  const d = loadPage('');
  const cardLinks = () =>
    [...d.querySelectorAll('#latest .card a[href^="/articles/"]')].map((a) => a.getAttribute('href'));

  test('lists every published article as a card, newest first', () => {
    expect(d.querySelectorAll('#latest .card').length).toBe(published.length);
    expect([...new Set(cardLinks())]).toEqual(published.map((f) => `/articles/${f.slug}/`));
  });

  test('a card shows the cover, title, description, topic, author and reading time', () => {
    const card = d.querySelector('#latest .card');
    expect(card?.querySelector(`img[src="/articles/${published[0].slug}/cover.svg"]`)).not.toBeNull();
    expect(card?.querySelector('img')?.getAttribute('width')).toBe('1600');
    expect(card?.querySelector('img')?.getAttribute('height')).toBe('900');
    expect(text(card?.querySelector('.card__title'))).not.toBe('');
    expect(text(card?.querySelector('.card__text'))).not.toBe('');
    expect(text(card)).toMatch(/\d+ min read/);
    expect(text(card)).toContain('Akhila Abesinghe');
    expect(text(card)).toContain(TOPICS[published[0].topic as keyof typeof TOPICS]);
  });

  test('the hero leads with the newest article', () => {
    const hero = d.querySelector('.hero');
    expect(hero?.querySelector('h1')).not.toBeNull();
    const lead = hero?.querySelector('[data-lead]');
    expect(lead?.querySelector(`a[href="/articles/${published[0].slug}/"]`)).not.toBeNull();
    expect(lead?.querySelector(`img[src="/articles/${published[0].slug}/cover.svg"]`)).not.toBeNull();
    expect(text(lead)).toMatch(/\d+ min read/);
    expect(text(lead)).toContain('Akhila Abesinghe');
    expect(lead?.querySelector('time[datetime]')).not.toBeNull();
  });

  test('the fact line counts articles and topics', () => {
    expect(text(d.querySelector('.hero [data-fact]'))).toBe(`${published.length} articles across ${topicCount.size} topics`);
  });

  test('the hero note lists the lead article\'s first sections', () => {
    const note = d.querySelector('.hero [data-in-article]');
    expect(note).not.toBeNull();
    expect(note?.querySelectorAll('[data-step]').length).toBeGreaterThan(0);
    expect(text(note)).not.toMatch(/Sources/);
  });

  test('topics link to topic pages that exist', () => {
    const links = [...d.querySelectorAll('#topics a[href^="/topics/"]')].map((a) => a.getAttribute('href') ?? '');
    expect(new Set(links)).toEqual(new Set([...topicCount.keys()].map((t) => `/topics/${t}/`)));
  });

  test('no sales copy or contact call to action', () => {
    const html = d.documentElement.outerHTML;
    expect(html).not.toMatch(/mailto:|hire us|contact us|get in touch|book a call/i);
  });
});

describe('topics', () => {
  test('/topics/<t>/ exists only for topics that have articles', () => {
    for (const id of Object.keys(TOPICS)) {
      expect(existsSync(`dist/topics/${id}/index.html`), id).toBe(topicCount.has(id));
    }
  });

  test('a topic page lists its articles newest first', () => {
    for (const [id] of topicCount) {
      const d = loadPage(`topics/${id}`);
      const links = [...new Set([...d.querySelectorAll('.card a[href^="/articles/"]')].map((a) => a.getAttribute('href')))];
      expect(links).toEqual(published.filter((f) => f.topic === id).map((f) => `/articles/${f.slug}/`));
      expect(text(d.querySelector('h1'))).toBe(TOPICS[id as keyof typeof TOPICS]);
    }
  });

  test('the topic index links every topic with articles', () => {
    const d = loadPage('topics');
    const links = [...d.querySelectorAll('main a[href^="/topics/"]')].map((a) => a.getAttribute('href') ?? '');
    expect(new Set(links)).toEqual(new Set([...topicCount.keys()].map((t) => `/topics/${t}/`)));
  });

  test('the article of a single-article topic has no related section and no empty heading (Review Focus 4)', () => {
    const only = published.find((f) => f.topic === singleTopic);
    const d = loadPage(`articles/${only?.slug}`);
    expect(d.querySelector('.related')).toBeNull();
    expect(text(d.querySelector('main'))).not.toMatch(/More on /);
  });
});

describe('author', () => {
  test('/authors/akhila/ shows the author and lists every published article', () => {
    const d = loadPage('authors/akhila');
    expect(text(d.querySelector('h1'))).toBe('Akhila Abesinghe');
    const links = [...new Set([...d.querySelectorAll('.card a[href^="/articles/"]')].map((a) => a.getAttribute('href')))];
    expect(links).toEqual(published.map((f) => `/articles/${f.slug}/`));
  });
});

describe('archive', () => {
  test('/articles/ lists every published article, newest first', () => {
    const d = loadPage('articles');
    const links = [...new Set([...d.querySelectorAll('.card a[href^="/articles/"]')].map((a) => a.getAttribute('href')))];
    expect(links).toEqual(published.map((f) => `/articles/${f.slug}/`));
  });
});

describe('about', () => {
  const d = loadPage('about');
  test('says what the blog is, what it covers and how to follow it', () => {
    const body = text(d.querySelector('main'));
    expect(body).toMatch(/RyzenicLabs engineering team/);
    expect(text(d.querySelector('#covers'))).toContain('networking, security, databases');
    for (const id of topicCount.keys()) expect(d.querySelector(`#covers a[href="/topics/${id}/"]`), id).not.toBeNull();
    expect(d.querySelector('a[href="/rss.xml"]')).not.toBeNull();
  });
  test('the hero picture is the latest article', () => {
    expect(d.querySelector(`[data-about-latest] a[href="/articles/${published[0].slug}/"]`)).not.toBeNull();
  });
  test('lists authors with published articles', () => {
    expect(d.querySelector('main a[href="/authors/akhila/"]')).not.toBeNull();
  });
  test("an author's tile shows their initials, never an article cover as their picture", () => {
    const tile = d.querySelector('#authors a[href="/authors/akhila/"]');
    expect(tile?.querySelector('[data-author-initials]')?.textContent).toBe('AA');
    expect(tile?.querySelector('img')).toBeNull();
    expect(d.querySelector('#authors img[src*="cover"]')).toBeNull();
  });
  test('no contact call to action', () => {
    expect(d.documentElement.outerHTML).not.toMatch(/mailto:|hire us|contact us|get in touch/i);
  });
});

describe('rss', () => {
  const xml = readFileSync('dist/rss.xml', 'utf8');
  const doc = new DOMParser().parseFromString(xml, 'text/xml') as unknown as Document;
  const items = [...doc.querySelectorAll('item')];

  test('parses as XML with one item per published article', () => {
    expect(doc.querySelector('rss > channel')).not.toBeNull();
    expect(items.length).toBe(published.length);
  });

  test('the channel links to itself (atom:link rel=self), as the W3C feed validator asks', () => {
    expect(xml).toContain('xmlns:atom="http://www.w3.org/2005/Atom"');
    expect(xml).toMatch(/<atom:link href="https:\/\/blog\.ryzeniclabs\.com\/rss\.xml" rel="self" type="application\/rss\+xml"\s*\/>/);
  });

  test('item content carries no style attributes (feed readers strip them; the validator warns)', () => {
    expect(xml).toMatch(/<content:encoded>/);
    expect(xml).not.toMatch(/\sstyle=(?:&quot;|")/);
  });

  test('every link is absolute and the items are newest first', () => {
    const links = items.map((i) => text(i.querySelector('link')));
    expect(links).toEqual(published.map((f) => `${SITE}/articles/${f.slug}/`));
  });

  test('items carry the author as dc:creator (no bare-name <author>) and the topic label as category', () => {
    expect(xml).not.toContain('<author>');
    items.forEach((item, k) => {
      expect(text(item.querySelector('dc\\:creator, creator'))).toBe('Akhila Abesinghe');
      expect(text(item.querySelector('category'))).toBe(TOPICS[published[k].topic as keyof typeof TOPICS]);
    });
  });

  test('no script-bearing URL in the feed (the guard in rehypeSafeUrls covers content:encoded)', () => {
    expect(xml).not.toMatch(/(?:href|src)=["']?\s*(?:javascript|vbscript|data):/i);
  });

  test('full content with absolute image URLs', () => {
    for (const item of items) {
      const content = item.querySelector('content\\:encoded, encoded')?.textContent ?? '';
      expect(content).toContain(`<img src="${SITE}/articles/`);
      expect(content).not.toMatch(/(src|href)="\/(?!\/)/);
      expect(content).not.toContain('<button');
    }
  });
});

describe('sitemap and 404', () => {
  test('sitemap-index.xml exists and the sitemap leaves out /404/', () => {
    expect(existsSync('dist/sitemap-index.xml')).toBe(true);
    const all = readdirSync('dist').filter((f) => /^sitemap-\d+\.xml$/.test(f)).map((f) => readFileSync(join('dist', f), 'utf8')).join('\n');
    expect(all).toContain(`${SITE}/`);
    expect(all).not.toContain('/404');
    expect(all).toContain(`${SITE}/articles/${published[0].slug}/`);
  });

  test('404.html exists', () => {
    expect(existsSync('dist/404.html')).toBe(true);
    const d = (new DOMParser().parseFromString(readFileSync('dist/404.html', 'utf8'), 'text/html') as unknown as Document);
    expect(d.querySelector('h1')).not.toBeNull();
    expect(d.querySelector('main a[href="/"]')).not.toBeNull();
    // final review M4: /404/ is not a real URL, so no canonical or og:url points at it
    expect(d.querySelector('link[rel="canonical"]')).toBeNull();
    expect(d.querySelector('meta[property="og:url"]')).toBeNull();
    expect(d.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex');
  });
});

// Controller ruling: the kit's landing modules (layout.js, backgrounds.js, the fx effects, the moments) load on
// Home and About only; a reading page runs system.js, motion.js and the bundled theme toggle and copy button.
describe('reading pages carry no landing modules', () => {
  const reading = ['articles', `articles/${published[0].slug}`, `topics/${published[0].topic}`, 'authors/akhila', 'topics'];
  test.each(reading)('%s', (route) => {
    const d = loadPage(route);
    const srcs = [...d.querySelectorAll('script[src]')].map((s) => s.getAttribute('src'));
    expect(srcs.sort()).toEqual(['/assets/motion/motion.js', '/assets/system.js']);
    expect(d.querySelector('link[rel="modulepreload"]')).toBeNull();
    expect(d.querySelector('[data-moment], [data-fx], [data-ly-steps]')).toBeNull();
  });
  test('home and about do load them', () => {
    for (const route of ['', 'about']) {
      const srcs = [...loadPage(route).querySelectorAll('script[src]')].map((s) => s.getAttribute('src'));
      expect(srcs, route).toContain('/assets/layout/layout.js');
      expect(srcs, route).toContain('/assets/backgrounds/backgrounds.js');
    }
  });
});
