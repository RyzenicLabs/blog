// Owner request (2026-12-17): the blog reads as a plain company engineering blog. No reader-facing page may
// describe how articles are produced (topics harvested, AI drafting, the reviewer, approval, "N steps",
// "in review", editorial rules) or show the internal topic roadmap ("N of 13 written about so far", "Next").
// The whole built HTML is checked, so <title>, meta and OG descriptions, alt text and aria labels count too.
// Owner decision (2026-12-17): the per-article AI note is removed too, so article pages are checked as well.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { loadPage } from './helpers';

const PROCESS = [
  /in review/i,
  /harvest/i,
  /reviewer/i,
  /reviewed/i,
  /approved by/i,
  /approv(?:al|es|e)\b/i,
  /\b\d+ steps\b/i,
  /written about so far/i,
  /before it ship/i,
  /sources? checked/i,
  /drawn for it/i,
  /how (?:an article is|articles are) made/i,
  /written with AI|drafted with AI|an AI writes/i,
  // the author's role ("Co-founder, RyzenicLabs") is subject content and stays; the process wording does not
  /\ba founder\b|\bfounders\b|founder's/i,
  /no pitch|client work|no client/i,
];
const html = (route: string) => readFileSync(`dist/${route ? `${route}/` : ''}index.html`, 'utf8');

describe('no production process on reader-facing pages', () => {
  for (const route of ['', 'about', 'articles', 'topics', 'topics/networking', 'authors/akhila', 'articles/valid', 'articles/with-cover']) {
    test(`/${route} names no step of how articles are made`, () => {
      const page = html(route);
      for (const re of PROCESS) expect(page, `${route} ${re}`).not.toMatch(re);
    });
  }

  test('404 and the RSS channel description name no process', () => {
    for (const re of PROCESS) expect(readFileSync('dist/404.html', 'utf8'), String(re)).not.toMatch(re);
    const channel = readFileSync('dist/rss.xml', 'utf8').split('<item>')[0];
    for (const re of PROCESS) expect(channel, String(re)).not.toMatch(re);
  });

  test('the Home topics section shows no roadmap of unwritten topics', () => {
    const d = loadPage('');
    const topics = (d.querySelector('#topics')?.textContent ?? '').replace(/\s+/g, ' ');
    expect(topics).not.toMatch(/\bNext\b/);
    expect(topics).not.toMatch(/\bof 13\b|All 13 topics/);
    expect(d.querySelector('.topics-win')).toBeNull();
  });

  test('the design-deal notes do not ship as an HTML comment', () => {
    for (const route of ['', 'about', 'articles']) expect(html(route), route).not.toMatch(/<!--[\s\S]*?deal:/);
  });

  test('About has no process sections', () => {
    const d = loadPage('about');
    for (const sel of ['#how', '#rules', '[data-moment="pinned-chapters"]']) expect(d.querySelector(sel), sel).toBeNull();
  });
});
