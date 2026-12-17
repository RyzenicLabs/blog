import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { loadPage } from './helpers';

const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

test('head carries share tags, theme colour, icon and the RSS alternate', () => {
  const d = loadPage('');
  const meta = (sel: string) => d.querySelector(sel)?.getAttribute('content');
  expect(meta('meta[property="og:title"]')).toBeTruthy();
  expect(meta('meta[property="og:description"]')).toBeTruthy();
  expect(meta('meta[property="og:type"]')).toBe('website');
  expect(meta('meta[property="og:image"]')).toMatch(/^https:\/\/blog\.ryzeniclabs\.com\//);
  expect(meta('meta[property="og:url"]')).toBe('https://blog.ryzeniclabs.com/');
  expect(meta('meta[name="twitter:card"]')).toBe('summary_large_image');
  expect(meta('meta[name="description"]')).toBeTruthy();
  expect(meta('meta[name="theme-color"]')).toMatch(/^#[0-9a-f]{6}$/);
  expect(d.querySelector('link[rel="icon"]')?.getAttribute('href')).toBeTruthy();
  const rss = d.querySelector('link[rel="alternate"][type="application/rss+xml"]');
  expect(rss?.getAttribute('href')).toBe('https://blog.ryzeniclabs.com/rss.xml');
});

test('the header and the footer show the official RyzenicLabs mark, not the dealt placeholder', () => {
  for (const route of ['', 'about', 'articles']) {
    const d = loadPage(route);
    for (const sel of ['header.nav .nav__logo', 'footer .nav__logo']) {
      const img = d.querySelector(`${sel} img.brand-mark`);
      expect(img?.getAttribute('src'), `${route} ${sel}`).toBe('/brand/ryzeniclabs-mark-96.png');
      expect(img?.getAttribute('alt')).toBe('RyzenicLabs');
      expect(existsSync(join('dist', img!.getAttribute('src')!))).toBe(true);
    }
    expect(d.querySelector('.mark, [data-mark]'), route).toBeNull();
  }
});

test('the favicon and the apple-touch-icon are the official brand files', () => {
  const d = loadPage('');
  const icon = d.querySelector('link[rel="icon"]');
  expect(icon?.getAttribute('href')).toBe('/brand/favicon-32x32.png');
  expect(icon?.getAttribute('type')).toBe('image/png');
  expect(d.querySelector('link[rel="apple-touch-icon"]')?.getAttribute('href')).toBe('/brand/apple-touch-icon.png');
  for (const f of ['brand/favicon-32x32.png', 'brand/apple-touch-icon.png']) expect(existsSync(join('dist', f)), f).toBe(true);
  expect(existsSync('dist/favicon.svg')).toBe(false);
});

test('the skip link is the first focusable element and lands on main', () => {
  const d = loadPage('');
  const first = d.body.querySelector(FOCUSABLE);
  expect(first?.classList.contains('skip-link')).toBe(true);
  const target = first?.getAttribute('href') ?? '';
  expect(target.startsWith('#')).toBe(true);
  expect(d.querySelector(`main${target}`)).not.toBeNull();
});

test('the theme toggle is a button with aria-pressed', () => {
  const d = loadPage('');
  const toggle = d.querySelector('[data-theme-toggle]');
  expect(toggle?.tagName.toLowerCase()).toBe('button');
  expect(toggle?.getAttribute('type')).toBe('button');
  expect(['true', 'false']).toContain(toggle?.getAttribute('aria-pressed'));
  expect(toggle?.getAttribute('aria-label')).toBeTruthy();
});

test('an inline head script sets data-theme from storage inside try/catch', () => {
  const d = loadPage('');
  const inline = [...d.head.querySelectorAll('script:not([src])')].map((s) => s.textContent ?? '');
  const theme = inline.find((t) => t.includes('localStorage') && t.includes('data-theme'));
  expect(theme).toBeDefined();
  expect(theme).toMatch(/try\s*\{[^}]*localStorage[\s\S]*\}\s*catch/);
});

test('nav and footer link exactly Articles, Topics, About and RSS, and nothing to contact', () => {
  const d = loadPage('');
  const words = [...d.querySelectorAll('.nav__links > .nav__item > .nav__link')].map((a) => [
    a.textContent?.trim(),
    a.getAttribute('href'),
  ]);
  expect(words).toEqual([
    ['Articles', '/articles/'],
    ['Topics', '/topics/'],
    ['About', '/about/'],
    ['RSS', '/rss.xml'],
  ]);
  const html = d.documentElement.outerHTML.toLowerCase();
  expect(html).not.toMatch(/mailto:|href="[^"]*contact|>\s*contact\s*</);
  const footerHrefs = [...d.querySelectorAll('footer a[href]')].map((a) => a.getAttribute('href'));
  for (const href of ['/articles/', '/topics/', '/about/', '/rss.xml']) expect(footerHrefs).toContain(href);
});

test('fonts are self-hosted, with no font CDN', () => {
  const d = loadPage('');
  const html = d.documentElement.outerHTML;
  expect(html).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
  const preload = d.querySelector('link[rel="preload"][as="font"]');
  expect(preload?.getAttribute('href')).toMatch(/^\/fonts\/.+\.woff2$/);
});
